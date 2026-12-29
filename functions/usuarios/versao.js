export function versaoDoDocumento(documento) {
  const { seconds, nanoseconds } = documento.data_atualizacao

  return `${seconds}.${nanoseconds}`
}
