import { CAP, TODAS_CAPABILITIES } from '../../enums/capabilities.js'
import { GRUPOS_CAPABILITIES, capabilitiesVazias } from './usuarios.js'

export const MENSAGENS_DE_SUCESSO = {
  criar: 'Usuário criado. Ele deverá trocar a senha no primeiro acesso.',
  editar: 'Alterações salvas.',
  desativar: 'Usuário desativado.',
  reativar: 'Usuário reativado.',
}

const ROTULOS_DOS_CAMPOS = {
  nome_completo: 'Nome completo',
  email: 'E-mail',
  celular: 'Celular',
  comum_congregacao: 'Comum congregação',
  cargo: 'Cargo',
  capabilities: 'Permissões',
}

const ROTULOS_DAS_CAPABILITIES = Object.fromEntries(
  GRUPOS_CAPABILITIES.flatMap((grupo) => grupo.capabilities).map(({ chave, rotulo }) => [
    chave,
    rotulo,
  ]),
)

export function capabilitiesIguais(capabilitiesA, capabilitiesB) {
  return TODAS_CAPABILITIES.every(
    (chave) => (capabilitiesA?.[chave] === true) === (capabilitiesB?.[chave] === true),
  )
}

export function haAlteracaoManualDePermissoes(capabilitiesAtuais, ultimoMapaAplicado) {
  const referencia = ultimoMapaAplicado ?? capabilitiesVazias()
  return !capabilitiesIguais(capabilitiesAtuais, referencia)
}

export function listarCamposAlterados(alteracoes) {
  return Object.keys(ROTULOS_DOS_CAMPOS)
    .filter((campo) => campo in alteracoes)
    .map((campo) => ROTULOS_DOS_CAMPOS[campo])
}

export function diferencaDePermissoes(capabilitiesAntes, capabilitiesDepois) {
  const ligadas = []
  const desligadas = []

  for (const chave of TODAS_CAPABILITIES) {
    const antes = capabilitiesAntes?.[chave] === true
    const depois = capabilitiesDepois?.[chave] === true

    if (!antes && depois) {
      ligadas.push(ROTULOS_DAS_CAPABILITIES[chave])
    }
    if (antes && !depois) {
      desligadas.push(ROTULOS_DAS_CAPABILITIES[chave])
    }
  }

  return { ligadas, desligadas }
}

export function nomesDosSetores(idsSetor, opcoesSetor) {
  return idsSetor.map(
    (idSetor) => opcoesSetor.find((opcao) => opcao.valor === idSetor)?.rotulo ?? 'Setor',
  )
}

export function criarOpcoesDeSetor(setoresElegiveis) {
  return (setoresElegiveis ?? []).map(({ id_setor: valor, nome: rotulo }) => ({ valor, rotulo }))
}

const AVISO_NOVO_LOGIN = 'O usuário precisará entrar novamente em todos os dispositivos.'

const AVISO_NOVO_EMAIL =
  'O acesso passará a usar o novo e-mail, que ficará sem verificação. Nenhum e-mail será enviado.'

const AVISO_GESTAO_DE_USUARIOS =
  'Atenção: esta permissão permite criar, editar e desativar outros usuários e conceder permissões.'

const AVISO_BIBLIOTECA_GLOBAL =
  'Atenção: esta permissão permite alterar itens da biblioteca global, visíveis a todos os setores.'

const AVISO_SEM_PERMISSOES = 'Nenhuma permissão foi ativada. O usuário não terá acesso a recursos.'

export function montarAvisosDaEdicao(efeitos) {
  const avisos = []
  const reforcados = []

  if (efeitos.exigeNovoLogin) {
    avisos.push(AVISO_NOVO_LOGIN)
  }
  if (efeitos.alteraEmail) {
    avisos.push(AVISO_NOVO_EMAIL)
  }
  if (efeitos.concedeGestaoDeUsuarios) {
    reforcados.push(AVISO_GESTAO_DE_USUARIOS)
  }
  if (efeitos.concedeBibliotecaGlobal) {
    reforcados.push(AVISO_BIBLIOTECA_GLOBAL)
  }

  return { avisos, reforcados }
}

export function montarAvisosDaCriacao(capabilities) {
  const avisos = []
  const reforcados = []

  if (capabilities?.[CAP.USUARIOS_GERENCIAR] === true) {
    reforcados.push(AVISO_GESTAO_DE_USUARIOS)
  }
  if (capabilities?.[CAP.BIBLIOTECA_GERENCIAR_GLOBAL] === true) {
    reforcados.push(AVISO_BIBLIOTECA_GLOBAL)
  }
  if (!TODAS_CAPABILITIES.some((chave) => capabilities?.[chave] === true)) {
    avisos.push(AVISO_SEM_PERMISSOES)
  }

  return { avisos, reforcados }
}

export function criacaoTemAlteracoes(formulario) {
  const camposPreenchidos = [
    'nome_completo',
    'email',
    'celular',
    'comum_congregacao',
    'cargo',
  ].some((campo) => String(formulario[campo] ?? '').trim() !== '')

  return (
    camposPreenchidos ||
    formulario.ids_setor.length > 0 ||
    TODAS_CAPABILITIES.some((chave) => formulario.capabilities[chave] === true)
  )
}

export function reutilizarTentativa(tentativaAnterior, conteudo, gerarId) {
  const assinatura = JSON.stringify(conteudo)

  if (tentativaAnterior?.assinatura === assinatura) {
    return tentativaAnterior
  }

  return { assinatura, idOperacao: gerarId() }
}

export function classificarEstadoDaOperacao(estado) {
  if (estado === 'concluida') {
    return 'concluida'
  }
  if (estado === 'falhou') {
    return 'falhou'
  }
  return 'pendente'
}
