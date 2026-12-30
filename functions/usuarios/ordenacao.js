import { CODIGO, ErroUsuarios } from './erros.js'

export const CAMPOS_ORDENAVEIS = Object.freeze(['nome_completo', 'cargo', 'ativo'])
export const DIRECOES = Object.freeze(['asc', 'desc'])

export const ORDENACAO_PADRAO = Object.freeze({ campo: 'nome_completo', direcao: 'asc' })

export function validarOrdenacao({ ordenarPor, direcao }) {
  const campo = ordenarPor ?? ORDENACAO_PADRAO.campo
  const direcaoEscolhida = direcao ?? ORDENACAO_PADRAO.direcao

  if (!CAMPOS_ORDENAVEIS.includes(campo) || !DIRECOES.includes(direcaoEscolhida)) {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'ordenacao inválida')
  }

  return { campo, direcao: direcaoEscolhida }
}

export function valorCompativelComCampo(campo, valor) {
  return campo === 'ativo' ? typeof valor === 'boolean' : typeof valor === 'string'
}
