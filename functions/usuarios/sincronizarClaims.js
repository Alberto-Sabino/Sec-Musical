import { extrairClaims } from '../claims.js'
import { ACAO_AUDITORIA_USUARIO, registrarEvento } from './auditoria.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { alvoDentroDoEscopo } from './escopo.js'
import { referenciaUsuario } from './referencias.js'
import { validarIdUsuario } from './validacao.js'

export async function sincronizarClaimsDoUsuario({ db, auth, executor }, entrada) {
  const idUsuario = validarIdUsuario(entrada?.uid)
  const snapshot = await referenciaUsuario(db, idUsuario).get()

  if (!snapshot.exists || !alvoDentroDoEscopo(executor.setores, snapshot.data().ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  const alvo = snapshot.data()

  if (alvo.operacao_pendente) {
    throw new ErroUsuarios(CODIGO.OPERACAO_PENDENTE)
  }

  await auth.setCustomUserClaims(idUsuario, extrairClaims(alvo))
  await registrarEvento({
    db,
    evento: {
      id_operacao: null,
      acao: ACAO_AUDITORIA_USUARIO.CLAIMS_SINCRONIZADOS,
      executor_uid: executor.idExecutor,
      alvo_uid: idUsuario,
    },
  })

  return { ok: true }
}
