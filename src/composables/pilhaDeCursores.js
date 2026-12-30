export function criarPilhaInicial() {
  return [null]
}

export function cursorAtual(pilha) {
  return pilha[pilha.length - 1]
}

export function podeVoltar(pilha) {
  return pilha.length > 1
}

export function avancar(pilha, proximoCursor) {
  if (!proximoCursor) {
    return pilha
  }

  return [...pilha, proximoCursor]
}

export function voltar(pilha) {
  if (!podeVoltar(pilha)) {
    return pilha
  }

  return pilha.slice(0, -1)
}
