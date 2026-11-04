// Cloud Functions do Secretaria Musical:
//  - syncClaimsFromUsuario (callable): sincroniza Custom Claims a partir de usuarios/{uid}
//    (Specs 17 e 23; docs/guias/claims-e-sincronizacao.md);
//  - notificarSolicitacaoCriada e notificarSolicitacaoAtualizada (triggers de solicitacoes):
//    enviam push FCM por FID (Spec 25).
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onDocumentCreated, onDocumentUpdated } from 'firebase-functions/v2/firestore'
import { logger } from 'firebase-functions'
import { CAP, ErroClaims, extrairClaims } from './claims.js'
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

// Capabilities que caracterizam um administrador (setor ou global). Enquanto não
// existe UI de gestão de usuários (capability usuarios_gerenciar), a callable é
// autorizada por estas capabilities, presentes nos perfis admin atuais.
const CAPS_ADMIN = [CAP.BIBLIOTECA_GERENCIAR_SETOR, CAP.BIBLIOTECA_GERENCIAR_GLOBAL]

function ehAdminPorCaps(token) {
  const caps = Array.isArray(token?.caps) ? token.caps : []
  return token?.ativo === true && CAPS_ADMIN.some((cap) => caps.includes(cap))
}

// Autorização: admin ativo (por capability) sincroniza qualquer uid.
export const syncClaimsFromUsuario = onCall(async (request) => {
  const auth = request.auth
  if (!auth) {
    throw new HttpsError('unauthenticated', 'É necessário estar autenticado.')
  }
  if (!ehAdminPorCaps(auth.token)) {
    throw new HttpsError(
      'permission-denied',
      'Apenas administradores ativos podem sincronizar claims.',
    )
  }

  const uid = request.data?.uid
  if (typeof uid !== 'string' || uid.length === 0) {
    throw new HttpsError('invalid-argument', 'Parâmetro "uid" é obrigatório.')
  }

  const snap = await getFirestore().collection('usuarios').doc(uid).get()
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Documento de usuário não encontrado.')
  }

  // ErroClaims (puro) → HttpsError, preservando code e mensagem.
  let claims
  try {
    claims = extrairClaims(snap.data())
  } catch (e) {
    if (e instanceof ErroClaims) {
      throw new HttpsError(e.code, e.message)
    }
    throw e
  }

  await getAuth().setCustomUserClaims(uid, claims)

  // Observabilidade (Spec 17 §7.5): sem e-mails/senhas/tokens.
  logger.info('syncClaimsFromUsuario', {
    uid_alvo: uid,
    uid_executor: auth.uid,
    ativo: claims.ativo,
    qtd_setores: claims.ids_setor.length,
    qtd_caps: claims.caps.length,
  })

  return { ok: true }
})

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
