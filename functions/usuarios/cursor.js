import { CODIGO, ErroUsuarios } from './erros.js'
import { CAMPOS_ORDENAVEIS, DIRECOES, valorCompativelComCampo } from './ordenacao.js'

export function codificarCursor({ campo, direcao, valor, idUsuario }) {
  return Buffer.from(JSON.stringify([campo, direcao, valor, idUsuario])).toString('base64url')
}

export function decodificarCursor(cursor) {
  try {
    const [campo, direcao, valor, idUsuario] = JSON.parse(
      Buffer.from(cursor, 'base64url').toString('utf8'),
    )

    const cursorValido =
      CAMPOS_ORDENAVEIS.includes(campo) &&
      DIRECOES.includes(direcao) &&
      valorCompativelComCampo(campo, valor) &&
      typeof idUsuario === 'string'

    if (!cursorValido) {
      throw new Error('cursor-invalido')
    }

    return { campo, direcao, valor, idUsuario }
  } catch {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'cursor inválido')
  }
}
