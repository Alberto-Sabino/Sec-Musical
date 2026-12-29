function mesmoValor(a, b) {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function calcularDiferenca(antes, depois, campos) {
  const diferenca = { antes: {}, depois: {} }

  for (const campo of campos) {
    if (!mesmoValor(antes[campo], depois[campo])) {
      diferenca.antes[campo] = antes[campo] ?? null
      diferenca.depois[campo] = depois[campo] ?? null
    }
  }

  return diferenca
}
