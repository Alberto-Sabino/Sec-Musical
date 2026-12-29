export function sessaoObsoleta({ authTime, sessaoValidaDesde } = {}) {
  if (!Number.isFinite(authTime) || !Number.isFinite(sessaoValidaDesde)) {
    return false
  }
  return authTime <= sessaoValidaDesde
}

export function decidirEncerramentoPorSnapshot({ authTime, dados, erro } = {}) {
  if (erro) {
    return erro.code === 'permission-denied'
  }
  if (!dados) {
    return false
  }
  return sessaoObsoleta({ authTime, sessaoValidaDesde: dados.sessao_valida_desde })
}
