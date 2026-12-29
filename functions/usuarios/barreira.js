export function calcularBarreira(agoraEmMilissegundos) {
  return Math.ceil(agoraEmMilissegundos / 1000)
}

export function sessaoValida({ authTime, sessaoValidaDesde }) {
  return (
    Number.isFinite(authTime) && Number.isFinite(sessaoValidaDesde) && authTime > sessaoValidaDesde
  )
}
