const pilha = []
let proximoToken = 0

export function registrarModal() {
  proximoToken += 1
  pilha.push(proximoToken)

  return proximoToken
}

export function removerModal(token) {
  const posicao = pilha.indexOf(token)

  if (posicao !== -1) {
    pilha.splice(posicao, 1)
  }
}

export function ehModalDoTopo(token) {
  return pilha.length > 0 && pilha[pilha.length - 1] === token
}
