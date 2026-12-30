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

export function novosSetoresDentroDoEscopo(setoresExecutor, novosSetores) {
  if (!Array.isArray(novosSetores) || novosSetores.length === 0 || possuiRepeticao(novosSetores)) {
    return false
  }

  const doExecutor = new Set(setoresValidos(setoresExecutor))

  return novosSetores.every((id) => doExecutor.has(id))
}
