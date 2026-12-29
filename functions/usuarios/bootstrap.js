import { ehGestorAtivo } from './gestores.js'

export const ACAO_GOVERNANCA = Object.freeze({
  CRIAR: 'criar',
  CONFERE: 'confere',
  DIVERGENTE: 'divergente',
})

function camposAusentes(dados) {
  const campos = {}

  if (!Number.isFinite(dados.sessao_valida_desde)) {
    campos.sessao_valida_desde = 0
  }

  if (!('operacao_pendente' in dados)) {
    campos.operacao_pendente = null
  }

  return campos
}

function decidirAcaoDaGovernanca({ totalDeGestores, governanca }) {
  if (!governanca) {
    return ACAO_GOVERNANCA.CRIAR
  }

  return governanca.total_gestores_ativos === totalDeGestores
    ? ACAO_GOVERNANCA.CONFERE
    : ACAO_GOVERNANCA.DIVERGENTE
}

export function planejarBootstrap({ usuarios, governanca }) {
  const atualizacoes = usuarios
    .map(({ id, dados }) => ({ id, campos: camposAusentes(dados) }))
    .filter(({ campos }) => Object.keys(campos).length > 0)

  const totalDeGestores = usuarios.filter(({ dados }) => ehGestorAtivo(dados)).length

  return {
    atualizacoes,
    totalDeGestores,
    acaoDaGovernanca: decidirAcaoDaGovernanca({ totalDeGestores, governanca }),
    totalRegistrado: governanca?.total_gestores_ativos ?? null,
  }
}
