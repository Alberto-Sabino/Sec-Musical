import { CAP, TODAS_CAPABILITIES } from '../../enums/capabilities.js'
import { PRESETS, capabilitiesDoPreset } from '../../enums/presets.js'

export const COLUNAS_ORDENAVEIS = [
  { campo: 'nome_completo', rotulo: 'Nome' },
  { campo: 'cargo', rotulo: 'Cargo' },
  { campo: 'ativo', rotulo: 'Situação' },
]

export const ORDENACAO_PADRAO = { campo: 'nome_completo', direcao: 'asc' }

export function alternarOrdenacao(ordenacaoAtual, campo) {
  if (ordenacaoAtual?.campo !== campo) {
    return { campo, direcao: 'asc' }
  }

  const direcao = ordenacaoAtual.direcao === 'asc' ? 'desc' : 'asc'
  return { campo, direcao }
}

export const GRUPOS_CAPABILITIES = [
  {
    titulo: 'Biblioteca',
    capabilities: [
      { chave: CAP.BIBLIOTECA_LER_PUBLICOS, rotulo: 'Ver itens públicos' },
      { chave: CAP.BIBLIOTECA_LER_PRIVADOS, rotulo: 'Ver itens privados' },
      {
        chave: CAP.BIBLIOTECA_GERENCIAR_SETOR,
        rotulo: 'Gerenciar itens do setor',
        descricao: 'Cadastra e edita itens dos setores do usuário.',
      },
      {
        chave: CAP.BIBLIOTECA_GERENCIAR_GLOBAL,
        rotulo: 'Gerenciar biblioteca global',
        descricao: 'Permite alterar itens globais, visíveis a todos os setores.',
        impactoAdministrativo: true,
      },
    ],
  },
  {
    titulo: 'Solicitações',
    capabilities: [
      { chave: CAP.SOLICITACOES_CRIAR, rotulo: 'Criar solicitações' },
      { chave: CAP.SOLICITACOES_VER_PROPRIAS, rotulo: 'Ver as próprias solicitações' },
      { chave: CAP.SOLICITACOES_VER_SETOR, rotulo: 'Ver solicitações do setor' },
      {
        chave: CAP.SOLICITACOES_AGIR_SETOR,
        rotulo: 'Responder solicitações do setor',
        descricao: 'Aprova, recusa e atende solicitações dos setores do usuário.',
      },
    ],
  },
  {
    titulo: 'Usuários',
    capabilities: [
      {
        chave: CAP.USUARIOS_VER,
        rotulo: 'Ver lista de usuários',
        descricao: 'Mostra apenas a lista resumida, sem detalhes nem edição.',
      },
      {
        chave: CAP.USUARIOS_GERENCIAR,
        rotulo: 'Gerenciar usuários',
        descricao: 'Cria, edita, ativa e desativa usuários, inclusive as permissões deles.',
        impactoAdministrativo: true,
      },
    ],
  },
]

export const OPCOES_CHIP_PRESET = [
  { valor: 'personalizado', rotulo: 'Personalizado' },
  ...PRESETS.map(({ id, rotulo }) => ({ valor: id, rotulo })),
]

export function aplicarPreset(idPreset) {
  return capabilitiesDoPreset(idPreset)
}

export function capabilitiesVazias() {
  return Object.fromEntries(TODAS_CAPABILITIES.map((chave) => [chave, false]))
}

function normalizarCapabilities(capabilities) {
  return Object.fromEntries(
    TODAS_CAPABILITIES.map((chave) => [chave, capabilities?.[chave] === true]),
  )
}

// Máscara de celular brasileiro: (11) 91234-5678 ou (11) 1234-5678. Limita a 11 dígitos.
export function formatarCelular(valor) {
  const d = String(valor ?? '')
    .replace(/\D/g, '')
    .slice(0, 11)

  if (!d) {
    return ''
  }
  if (d.length <= 2) {
    return `(${d}`
  }
  if (d.length <= 6) {
    return `(${d.slice(0, 2)}) ${d.slice(2)}`
  }
  if (d.length <= 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  }
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function celularParaExibicao(valor) {
  const texto = String(valor ?? '')
  return texto.replace(/\D/g, '').length <= 11 ? formatarCelular(texto) : texto
}

export function formularioVazio() {
  return {
    nome_completo: '',
    email: '',
    celular: '',
    comum_congregacao: '',
    cargo: '',
    ids_setor: [],
    capabilities: capabilitiesVazias(),
    presetSelecionado: 'personalizado',
  }
}

export function formularioDoDetalhe(detalhe) {
  return {
    nome_completo: detalhe.nome_completo ?? '',
    email: detalhe.email ?? '',
    celular: celularParaExibicao(detalhe.celular),
    comum_congregacao: detalhe.comum_congregacao ?? '',
    cargo: detalhe.cargo ?? '',
    capabilities: normalizarCapabilities(detalhe.capabilities),
  }
}

const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function textoEntre(valor, minimo, maximo) {
  const tamanho = String(valor ?? '').trim().length
  return tamanho >= minimo && tamanho <= maximo
}

function quantidadeDeDigitos(valor) {
  return String(valor ?? '').replace(/\D/g, '').length
}

export function validarFormulario(formulario) {
  const erros = {}

  if (!textoEntre(formulario.nome_completo, 2, 120)) {
    erros.nome_completo = 'Informe o nome completo (2 a 120 caracteres).'
  }

  if (!REGEX_EMAIL.test(String(formulario.email ?? '').trim())) {
    erros.email = 'Informe um e-mail válido.'
  }

  const digitos = quantidadeDeDigitos(formulario.celular)
  if (digitos < 10 || digitos > 11) {
    erros.celular = 'Informe o celular com DDD (10 ou 11 dígitos).'
  }

  if (!textoEntre(formulario.comum_congregacao, 1, 120)) {
    erros.comum_congregacao = 'Informe a comum congregação (até 120 caracteres).'
  }

  if (!textoEntre(formulario.cargo, 1, 80)) {
    erros.cargo = 'Informe o cargo (até 80 caracteres).'
  }

  if (!Array.isArray(formulario.ids_setor) || formulario.ids_setor.length === 0) {
    erros.ids_setor = 'Selecione pelo menos um setor.'
  }

  return { ok: Object.keys(erros).length === 0, erros }
}

function mesmasCapabilities(capabilitiesA, capabilitiesB) {
  return TODAS_CAPABILITIES.every(
    (chave) => (capabilitiesA?.[chave] === true) === (capabilitiesB?.[chave] === true),
  )
}

export function validarCamposAlterados(detalhe, formulario) {
  const camposAlterados = Object.keys(calcularAlteracoes(detalhe, formulario))
  const { erros } = validarFormulario(formulario)
  const errosDosAlterados = Object.fromEntries(
    Object.entries(erros).filter(([campo]) => camposAlterados.includes(campo)),
  )

  return { ok: Object.keys(errosDosAlterados).length === 0, erros: errosDosAlterados }
}

export function calcularAlteracoes(detalhe, formulario) {
  const alteracoes = {}

  // Compara só os dígitos: a máscara não conta como alteração.
  const soDigitos = (valor) => String(valor ?? '').replace(/\D/g, '')
  if (soDigitos(formulario.celular) !== soDigitos(detalhe.celular)) {
    alteracoes.celular = String(formulario.celular ?? '').trim()
  }

  for (const campo of ['nome_completo', 'comum_congregacao', 'cargo']) {
    const novoValor = String(formulario[campo] ?? '').trim()
    if (novoValor !== String(detalhe[campo] ?? '').trim()) {
      alteracoes[campo] = novoValor
    }
  }

  const novoEmail = String(formulario.email ?? '')
    .trim()
    .toLowerCase()
  if (
    novoEmail !==
    String(detalhe.email ?? '')
      .trim()
      .toLowerCase()
  ) {
    alteracoes.email = novoEmail
  }

  if (!mesmasCapabilities(detalhe.capabilities, formulario.capabilities)) {
    alteracoes.capabilities = normalizarCapabilities(formulario.capabilities)
  }

  return alteracoes
}

function concedeCapability(detalhe, alteracoes, chave) {
  return alteracoes.capabilities?.[chave] === true && detalhe.capabilities?.[chave] !== true
}

export function descreverEfeitosDasAlteracoes(detalhe, alteracoes) {
  const alteraEmail = 'email' in alteracoes
  const alteraCapabilities = 'capabilities' in alteracoes
  const exigeNovoLogin = alteraEmail || alteraCapabilities

  return {
    apenasCadastro: !exigeNovoLogin,
    exigeNovoLogin,
    alteraEmail,
    alteraCapabilities,
    concedeGestaoDeUsuarios: concedeCapability(detalhe, alteracoes, CAP.USUARIOS_GERENCIAR),
    concedeBibliotecaGlobal: concedeCapability(
      detalhe,
      alteracoes,
      CAP.BIBLIOTECA_GERENCIAR_GLOBAL,
    ),
  }
}

export function resumirCapabilitiesAtivas(capabilities) {
  return GRUPOS_CAPABILITIES.flatMap((grupo) => grupo.capabilities)
    .filter(({ chave }) => capabilities?.[chave] === true)
    .map(({ rotulo }) => rotulo)
}

export function montarPayloadCriacao(idOperacao, formulario) {
  return {
    id_operacao: idOperacao,
    nome_completo: String(formulario.nome_completo).trim(),
    email: String(formulario.email).trim().toLowerCase(),
    celular: String(formulario.celular).trim(),
    comum_congregacao: String(formulario.comum_congregacao).trim(),
    cargo: String(formulario.cargo).trim(),
    ids_setor: [...formulario.ids_setor],
    capabilities: normalizarCapabilities(formulario.capabilities),
  }
}

export function montarPayloadEdicao({ idOperacao, idUsuario, versao, alteracoes }) {
  return {
    id_operacao: idOperacao,
    id_usuario: idUsuario,
    versao,
    alteracoes,
  }
}

export function montarPayloadStatus({ idOperacao, idUsuario, versao, ativo }) {
  return {
    id_operacao: idOperacao,
    id_usuario: idUsuario,
    versao,
    ativo,
  }
}

export function gerarIdOperacao() {
  return crypto.randomUUID()
}

export function ehProprioUsuario(idUsuarioLogado, idUsuarioAlvo) {
  return Boolean(idUsuarioLogado) && idUsuarioLogado === idUsuarioAlvo
}

const MENSAGEM_INCERTA =
  'Não foi possível confirmar o resultado da operação. Ela pode ou não ter sido aplicada. Confira o cadastro do usuário antes de tentar novamente.'

const ERROS_CONHECIDOS = {
  validacao: ['sem_efeito', 'Os dados informados são inválidos. Revise o formulário.'],
  'email-em-uso': ['sem_efeito', 'Este e-mail já está em uso por outro usuário.'],
  'escopo-negado': ['sem_efeito', 'Você não tem acesso a este usuário nem aos setores informados.'],
  'sem-permissao': ['sem_efeito', 'Você não tem permissão para realizar esta ação.'],
  'auto-protecao': [
    'sem_efeito',
    'Você não pode remover a própria gestão nem desativar a própria conta.',
  ],
  'ultimo-gestor': ['sem_efeito', 'Esta ação deixaria o sistema sem gestores de usuários ativos.'],
  'conflito-versao': [
    'conflito',
    'Este cadastro foi alterado por outra pessoa. Recarregue os dados e refaça a alteração.',
  ],
  'conflito-idempotencia': [
    'conflito',
    'Esta operação já foi registrada com dados diferentes. Recarregue a tela e tente de novo.',
  ],
  'operacao-pendente': [
    'conflito',
    'Há uma operação em andamento para este usuário. Aguarde a conclusão ou retome-a.',
  ],
  'resultado-incerto': ['incerto', MENSAGEM_INCERTA],
  'requer-intervencao-manual': [
    'incerto',
    'A operação não foi concluída e exige intervenção manual. O resultado é desconhecido: confira o cadastro e acione o suporte antes de repetir.',
  ],
  'sessao-invalida': ['sessao', 'Sua sessão expirou ou foi encerrada. Entre novamente.'],
  'governanca-nao-inicializada': [
    'governanca',
    'A gestão de usuários ainda não foi inicializada neste ambiente.',
  ],
}

export function interpretarErro(erro) {
  const codigo = erro?.details?.codigo ?? null

  if (codigo && Object.hasOwn(ERROS_CONHECIDOS, codigo)) {
    const [categoria, mensagem] = ERROS_CONHECIDOS[codigo]
    return { codigo, mensagem, categoria }
  }

  if (erro?.code === 'functions/unauthenticated') {
    const [categoria, mensagem] = ERROS_CONHECIDOS['sessao-invalida']
    return { codigo, mensagem, categoria }
  }

  return { codigo, mensagem: MENSAGEM_INCERTA, categoria: 'incerto' }
}
