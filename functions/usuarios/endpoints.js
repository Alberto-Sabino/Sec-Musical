import { getAuth } from 'firebase-admin/auth'
import { getFirestore } from 'firebase-admin/firestore'
import { logger } from 'firebase-functions'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { CAP } from '../claims.js'
import { criarUsuario } from './criar.js'
import { detalharUsuario, listarSetoresElegiveis, listarUsuarios } from './consultas.js'
import { alterarStatusDoUsuario, editarUsuario } from './editar.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { carregarExecutor } from './executor.js'
import { consultarOperacao, retomarOperacao } from './operacao.js'

const OPCOES_DOS_ENDPOINTS = { region: 'southamerica-east1', maxInstances: 5 }

const CODIGO_HTTPS_POR_CODIGO_DE_ERRO = {
  [CODIGO.SESSAO_INVALIDA]: 'unauthenticated',
  [CODIGO.SEM_PERMISSAO]: 'permission-denied',
  [CODIGO.ESCOPO_NEGADO]: 'permission-denied',
  [CODIGO.AUTO_PROTECAO]: 'permission-denied',
  [CODIGO.VALIDACAO]: 'invalid-argument',
  [CODIGO.EMAIL_EM_USO]: 'already-exists',
  [CODIGO.RESULTADO_INCERTO]: 'unavailable',
}

function extrairToken(requisicao) {
  const cabecalho = requisicao.rawRequest?.headers?.authorization ?? ''

  return cabecalho.startsWith('Bearer ') ? cabecalho.slice('Bearer '.length) : ''
}

function traduzirErro(erro) {
  if (erro instanceof ErroUsuarios) {
    const codigoHttps = CODIGO_HTTPS_POR_CODIGO_DE_ERRO[erro.codigo] ?? 'failed-precondition'

    return new HttpsError(codigoHttps, erro.message, { codigo: erro.codigo })
  }

  logger.error('usuarios', { codigo_erro: erro?.code ?? erro?.name })

  return new HttpsError('internal', 'erro interno', { codigo: 'erro-interno' })
}

export function criarHandler({ capabilitiesAceitas, caso }) {
  return async (requisicao) => {
    try {
      const db = getFirestore()
      const auth = getAuth()
      const executor = await carregarExecutor({
        db,
        auth,
        token: extrairToken(requisicao),
        capabilitiesAceitas,
      })

      return await caso({ db, auth, agora: Date.now, executor }, requisicao.data ?? {})
    } catch (erro) {
      throw traduzirErro(erro)
    }
  }
}

const CAPABILITIES_DE_LEITURA = [CAP.USUARIOS_VER, CAP.USUARIOS_GERENCIAR]
const CAPABILITIES_DE_GESTAO = [CAP.USUARIOS_GERENCIAR]

export const usuariosListar = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({ capabilitiesAceitas: CAPABILITIES_DE_LEITURA, caso: listarUsuarios }),
)

export const usuariosSetoresElegiveis = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({ capabilitiesAceitas: CAPABILITIES_DE_GESTAO, caso: listarSetoresElegiveis }),
)

export const usuariosDetalhar = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({ capabilitiesAceitas: CAPABILITIES_DE_GESTAO, caso: detalharUsuario }),
)

export const usuariosCriar = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({ capabilitiesAceitas: CAPABILITIES_DE_GESTAO, caso: criarUsuario }),
)

export const usuariosEditar = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({ capabilitiesAceitas: CAPABILITIES_DE_GESTAO, caso: editarUsuario }),
)

export const usuariosAlterarStatus = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({ capabilitiesAceitas: CAPABILITIES_DE_GESTAO, caso: alterarStatusDoUsuario }),
)

export const usuariosOperacao = onCall(
  OPCOES_DOS_ENDPOINTS,
  criarHandler({
    capabilitiesAceitas: CAPABILITIES_DE_GESTAO,
    caso: (contexto, entrada) =>
      entrada.retomar === true
        ? retomarOperacao(contexto, entrada)
        : consultarOperacao(contexto, entrada),
  }),
)
