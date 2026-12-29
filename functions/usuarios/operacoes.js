import { createHash } from 'node:crypto'

export const TIPO_OPERACAO = Object.freeze({
  CRIAR: 'criar',
  EDITAR: 'editar',
  STATUS: 'status',
})

export const ESTADO_OPERACAO = Object.freeze({
  INTENCAO: 'intencao',
  AUTH_CRIADA: 'auth_criada',
  DOCUMENTO_OK: 'documento_ok',
  CONCLUIDA: 'concluida',
  FALHOU: 'falhou',
  INCERTA: 'incerta',
})

export const LIMITE_TENTATIVAS = 3

const PADRAO_ID_OPERACAO =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function idOperacaoValido(idOperacao) {
  return typeof idOperacao === 'string' && PADRAO_ID_OPERACAO.test(idOperacao)
}

function ordenarChaves(valor) {
  if (Array.isArray(valor)) {
    return valor.map(ordenarChaves)
  }

  if (valor && typeof valor === 'object') {
    return Object.fromEntries(
      Object.keys(valor)
        .sort()
        .map((chave) => [chave, ordenarChaves(valor[chave])]),
    )
  }

  return valor
}

export function calcularHashDoPayload(payload) {
  return createHash('sha256')
    .update(JSON.stringify(ordenarChaves(payload)))
    .digest('hex')
}
