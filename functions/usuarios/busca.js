import { CODIGO, ErroUsuarios } from './erros.js'

export const CAMPOS_DE_BUSCA = Object.freeze(['nome_completo', 'cargo'])
export const TAMANHO_MAXIMO_DO_TEXTO = 80
export const TETO_DE_DOCUMENTOS_NA_BUSCA = 1000

export function normalizarTexto(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

/** Retorna null quando não há filtro; caso contrário { campo, texto } já normalizado. */
export function validarBusca(entrada) {
  const campo = entrada?.busca_campo
  const texto = entrada?.busca_texto

  if (campo === undefined && texto === undefined) {
    return null
  }

  if (!CAMPOS_DE_BUSCA.includes(campo) || typeof texto !== 'string') {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'busca inválida')
  }

  if (texto.length > TAMANHO_MAXIMO_DO_TEXTO) {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'texto de busca muito longo')
  }

  const normalizado = normalizarTexto(texto.trim())

  return normalizado ? { campo, texto: normalizado } : null
}

export function atendeBusca(snapshot, busca) {
  return normalizarTexto(snapshot.data()[busca.campo]).includes(busca.texto)
}
