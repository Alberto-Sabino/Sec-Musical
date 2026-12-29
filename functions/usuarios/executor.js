import { sessaoValida } from './barreira.js'
import { CODIGO, ErroUsuarios } from './erros.js'

export const COLECAO_USUARIOS = 'usuarios'

export function validarExecutor({ documento, authTime, capabilitiesAceitas }) {
  if (!documento || documento.ativo !== true) {
    throw new ErroUsuarios(CODIGO.SESSAO_INVALIDA)
  }

  if (!sessaoValida({ authTime, sessaoValidaDesde: documento.sessao_valida_desde })) {
    throw new ErroUsuarios(CODIGO.SESSAO_INVALIDA)
  }

  const possuiCapability = capabilitiesAceitas.some(
    (capability) => documento.capabilities?.[capability] === true,
  )

  if (!possuiCapability) {
    throw new ErroUsuarios(CODIGO.SEM_PERMISSAO)
  }

  return {
    idExecutor: documento.id_usuario,
    setores: documento.ids_setor,
    capabilities: documento.capabilities,
    authTime,
  }
}

export async function verificarToken(auth, token) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new ErroUsuarios(CODIGO.SESSAO_INVALIDA)
  }

  try {
    return await auth.verifyIdToken(token, true)
  } catch {
    throw new ErroUsuarios(CODIGO.SESSAO_INVALIDA)
  }
}

export async function carregarExecutor({ db, auth, token, capabilitiesAceitas }) {
  const tokenVerificado = await verificarToken(auth, token)
  const snapshot = await db.collection(COLECAO_USUARIOS).doc(tokenVerificado.uid).get()
  const documento = snapshot.exists ? { ...snapshot.data(), id_usuario: snapshot.id } : null

  return validarExecutor({
    documento,
    authTime: tokenVerificado.auth_time,
    capabilitiesAceitas,
  })
}

export function lerExecutorNaTransacao({ idExecutor, authTime, capabilitiesAceitas, snapshot }) {
  const documento = snapshot.exists ? { ...snapshot.data(), id_usuario: idExecutor } : null

  return validarExecutor({ documento, authTime, capabilitiesAceitas })
}
