export const CODIGO = Object.freeze({
  SESSAO_INVALIDA: 'sessao-invalida',
  SEM_PERMISSAO: 'sem-permissao',
  ESCOPO_NEGADO: 'escopo-negado',
  VALIDACAO: 'validacao',
  EMAIL_EM_USO: 'email-em-uso',
  CONFLITO_VERSAO: 'conflito-versao',
  CONFLITO_IDEMPOTENCIA: 'conflito-idempotencia',
  ULTIMO_GESTOR: 'ultimo-gestor',
  AUTO_PROTECAO: 'auto-protecao',
  OPERACAO_PENDENTE: 'operacao-pendente',
  RESULTADO_INCERTO: 'resultado-incerto',
  INTERVENCAO_MANUAL: 'requer-intervencao-manual',
  GOVERNANCA_NAO_INICIALIZADA: 'governanca-nao-inicializada',
  NAO_ENCONTRADO: 'nao-encontrado',
})

export class ErroUsuarios extends Error {
  constructor(codigo, mensagem = codigo) {
    super(mensagem)
    this.name = 'ErroUsuarios'
    this.codigo = codigo
  }
}
