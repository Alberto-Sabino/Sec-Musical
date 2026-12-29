// Cloud Functions do Secretaria Musical:
//  - syncClaimsFromUsuario (callable): sincroniza Custom Claims a partir de usuarios/{uid}
//    (Specs 17 e 23; docs/guias/claims-e-sincronizacao.md);
//  - notificarSolicitacaoCriada e notificarSolicitacaoAtualizada (triggers de solicitacoes):
//    enviam push FCM por FID (Spec 25).
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { onCall } from 'firebase-functions/v2/https'
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore'
import { logger } from 'firebase-functions'
import { CAP } from './claims.js'
import { criarHandler } from './usuarios/endpoints.js'
import { sincronizarClaimsDoUsuario } from './usuarios/sincronizarClaims.js'
import {
  calcularIdadeEventoMs,
  classificarEvento,
  descreverTransicao,
  eventoExpirado,
  processarEvento,
  sanitizarCodigoErro,
} from './notificacoes.js'
import { criarAdaptadores } from './notificacoesAdaptadores.js'

initializeApp()

export const syncClaimsFromUsuario = onCall(
  criarHandler({
    capabilitiesAceitas: [CAP.USUARIOS_GERENCIAR],
    caso: sincronizarClaimsDoUsuario,
  }),
)

export {
  usuariosAlterarStatus,
  usuariosCriar,
  usuariosDetalhar,
  usuariosEditar,
  usuariosListar,
  usuariosOperacao,
  usuariosSetoresElegiveis,
} from './usuarios/endpoints.js'

// ---------------------------------------------------------------------------
// Notificações FCM (Spec 25): triggers de `solicitacoes` que enviam push aos FIDs de
// usuarios/{uid}/fcm_ids. Contexto, retry e janelas de falha: Spec 25 §5.3.
// ---------------------------------------------------------------------------

// O Firestore está em southamerica-east1; o trigger precisa ficar na mesma região.
// A callable acima segue em us-central1.
const OPCOES_TRIGGER_SOLICITACAO = {
  document: 'solicitacoes/{idSolicitacao}',
  region: 'southamerica-east1',
  retry: true,
  timeoutSeconds: 120,
  maxInstances: 10,
}

function registrarLog(nivel, mensagem, campos) {
  logger[nivel](mensagem, campos)
}

function esperarMs(ms) {
  return new Promise((resolver) => setTimeout(resolver, ms))
}

function registrarEventoIgnorado(event, motivo, transicao) {
  logger.info('notificacaoSolicitacao', {
    resultado: 'ignorado',
    motivo,
    transicao,
    id_evento_function: event.id,
    id_solicitacao: event.params.idSolicitacao,
  })
}

function montarPortasDoProcessamento() {
  const adaptadores = criarAdaptadores({ db: getFirestore(), messaging: getMessaging() })
  return { ...adaptadores, esperar: esperarMs, agora: Date.now, log: registrarLog }
}

async function notificarTransicaoDaSolicitacao({ tipo, event, antes, depois }) {
  const transicao = descreverTransicao(antes, depois)
  const evento = classificarEvento({ tipo, antes, depois })
  if (!evento) {
    logger.debug('notificacaoSolicitacao ignorada', {
      motivo: 'sem_transicao_aprovada',
      transicao,
      id_evento_function: event.id,
    })
    return
  }

  // Esta checagem vem antes de qualquer outra operação: uma exceção inesperada nas
  // etapas seguintes só é reentregue enquanto o evento for recente.
  const idadeMs = calcularIdadeEventoMs(event.time, Date.now())
  if (eventoExpirado(idadeMs)) {
    registrarEventoIgnorado(event, 'evento_antigo', transicao)
    return
  }

  let resumo
  try {
    resumo = await processarEvento(
      {
        evento,
        idSolicitacao: event.params.idSolicitacao,
        solicitacao: depois,
        transicao,
        idEventoFunction: event.id,
        idadeMs,
      },
      montarPortasDoProcessamento(),
    )
  } catch (erro) {
    logger.error('notificacaoSolicitacao', {
      resultado: 'falha',
      motivo: 'erro_inesperado',
      codigo_erro: sanitizarCodigoErro(erro?.code),
      transicao,
      id_evento_function: event.id,
      id_solicitacao: event.params.idSolicitacao,
    })
    throw erro
  }

  // Lançar erro faz o runtime reentregar o evento. Só acontece em falha transitória.
  if (resumo.repetir) {
    throw new Error(`Falha transitória ao notificar (${resumo.motivo}).`)
  }
}

export const notificarSolicitacaoCriada = onDocumentCreated(OPCOES_TRIGGER_SOLICITACAO, (event) => {
  const solicitacaoCriada = event.data
  if (!solicitacaoCriada) {
    return
  }
  return notificarTransicaoDaSolicitacao({
    tipo: 'criacao',
    event,
    antes: null,
    depois: solicitacaoCriada.data(),
  })
})

export const notificarSolicitacaoAtualizada = onDocumentUpdated(
  OPCOES_TRIGGER_SOLICITACAO,
  (event) => {
    const mudanca = event.data
    if (!mudanca) {
      return
    }
    return notificarTransicaoDaSolicitacao({
      tipo: 'atualizacao',
      event,
      antes: mudanca.before.data(),
      depois: mudanca.after.data(),
    })
  },
)
