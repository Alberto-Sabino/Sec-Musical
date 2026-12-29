import { CODIGO, ErroUsuarios } from './erros.js'

export function codificarCursor({ nomeCompleto, idUsuario }) {
  return Buffer.from(JSON.stringify([nomeCompleto, idUsuario])).toString('base64url')
}

export function decodificarCursor(cursor) {
  try {
    const [nomeCompleto, idUsuario] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'))

    if (typeof nomeCompleto !== 'string' || typeof idUsuario !== 'string') {
      throw new Error('cursor-invalido')
    }

    return { nomeCompleto, idUsuario }
  } catch {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'cursor inválido')
  }
}
