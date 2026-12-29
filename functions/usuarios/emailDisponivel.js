import { CODIGO, ErroUsuarios } from './erros.js'

export async function exigirEmailDisponivel({ auth, email, idUsuarioPermitido = null }) {
  try {
    const conta = await auth.getUserByEmail(email)

    if (conta.uid !== idUsuarioPermitido) {
      throw new ErroUsuarios(CODIGO.EMAIL_EM_USO)
    }
  } catch (erro) {
    if (erro instanceof ErroUsuarios) {
      throw erro
    }

    if (erro.code !== 'auth/user-not-found') {
      throw new ErroUsuarios(CODIGO.RESULTADO_INCERTO)
    }
  }
}
