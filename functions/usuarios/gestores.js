import { CAP } from '../claims.js'
import { CODIGO, ErroUsuarios } from './erros.js'

export function ehGestorAtivo(usuario) {
  return usuario?.ativo === true && usuario?.capabilities?.[CAP.USUARIOS_GERENCIAR] === true
}

export function variacaoDeGestores(antes, depois) {
  return Number(ehGestorAtivo(depois)) - Number(ehGestorAtivo(antes))
}

export function violaAutoProtecao({ idExecutor, idAlvo, antes, depois }) {
  if (idExecutor !== idAlvo) {
    return false
  }

  return ehGestorAtivo(antes) && !ehGestorAtivo(depois)
}

export function garantirAutoProtecao(dados) {
  if (violaAutoProtecao(dados)) {
    throw new ErroUsuarios(CODIGO.AUTO_PROTECAO)
  }
}

export function calcularNovoTotalDeGestores({ totalAtual, antes, depois }) {
  const variacao = variacaoDeGestores(antes, depois)
  const novoTotal = totalAtual + variacao

  if (variacao < 0 && novoTotal < 1) {
    throw new ErroUsuarios(CODIGO.ULTIMO_GESTOR)
  }

  return novoTotal
}
