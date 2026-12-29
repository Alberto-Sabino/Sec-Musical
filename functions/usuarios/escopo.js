function setoresValidos(ids) {
  if (!Array.isArray(ids)) {
    return []
  }

  return ids.filter((id) => typeof id === 'string' && id.length > 0)
}

function possuiRepeticao(ids) {
  return new Set(ids).size !== ids.length
}

export function compartilhaSetor(setoresExecutor, setoresAlvo) {
  const doExecutor = new Set(setoresValidos(setoresExecutor))

  return setoresValidos(setoresAlvo).some((id) => doExecutor.has(id))
}

export function alvoDentroDoEscopo(setoresExecutor, setoresAlvo) {
  const doAlvo = setoresValidos(setoresAlvo)
  const doExecutor = new Set(setoresValidos(setoresExecutor))

  return doAlvo.length > 0 && doAlvo.every((id) => doExecutor.has(id))
}

export function novosSetoresDentroDoEscopo(setoresExecutor, novosSetores) {
  if (!Array.isArray(novosSetores) || possuiRepeticao(novosSetores)) {
    return false
  }

  return alvoDentroDoEscopo(setoresExecutor, novosSetores)
}
