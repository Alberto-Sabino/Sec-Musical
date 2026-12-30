import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAP, TODAS_CAPABILITIES } from '../../src/enums/capabilities.js'
import { PRESETS, capabilitiesDoPreset } from '../../src/enums/presets.js'
import {
  COLUNAS_ORDENAVEIS,
  ORDENACAO_PADRAO,
  GRUPOS_CAPABILITIES,
  OPCOES_CHIP_PRESET,
  alternarOrdenacao,
  aplicarPreset,
  capabilitiesVazias,
  formularioVazio,
  formularioDoDetalhe,
  validarFormulario,
  formatarCelular,
  calcularAlteracoes,
  descreverEfeitosDasAlteracoes,
  resumirCapabilitiesAtivas,
  montarPayloadCriacao,
  montarPayloadEdicao,
  montarPayloadStatus,
  gerarIdOperacao,
  interpretarErro,
  ehProprioUsuario,
} from '../../src/servicos/casos_de_uso/usuarios.js'

function detalheBase() {
  return {
    id_usuario: 'u1',
    versao: '10.5',
    nome_completo: 'Maria Silva',
    email: 'maria@exemplo.com',
    celular: '11999998888',
    comum_congregacao: 'Central',
    cargo: 'Organista',
    setores: [
      { id_setor: 'a', nome: 'Setor A' },
      { id_setor: 'b', nome: 'Setor B' },
    ],
    capabilities: capabilitiesDoPreset('user'),
  }
}

function formularioValido() {
  return {
    ...formularioVazio(),
    nome_completo: 'Maria Silva',
    email: 'maria@exemplo.com',
    celular: '(11) 99999-8888',
    comum_congregacao: 'Central',
    cargo: 'Organista',
    ids_setor: ['a'],
  }
}

test('ordenação: padrão, colunas e alternância', () => {
  assert.deepEqual(ORDENACAO_PADRAO, { campo: 'nome_completo', direcao: 'asc' })
  assert.deepEqual(
    COLUNAS_ORDENAVEIS.map((coluna) => coluna.campo),
    ['nome_completo', 'cargo', 'ativo'],
  )
  assert.deepEqual(alternarOrdenacao(ORDENACAO_PADRAO, 'nome_completo'), {
    campo: 'nome_completo',
    direcao: 'desc',
  })
  assert.deepEqual(
    alternarOrdenacao({ campo: 'nome_completo', direcao: 'desc' }, 'nome_completo'),
    {
      campo: 'nome_completo',
      direcao: 'asc',
    },
  )
  assert.deepEqual(alternarOrdenacao({ campo: 'nome_completo', direcao: 'desc' }, 'cargo'), {
    campo: 'cargo',
    direcao: 'asc',
  })
})

test('grupos de capabilities cobrem as dez oficiais uma única vez', () => {
  assert.equal(GRUPOS_CAPABILITIES.length, 3)
  const chaves = GRUPOS_CAPABILITIES.flatMap((grupo) => grupo.capabilities.map((c) => c.chave))
  assert.deepEqual([...chaves].sort(), [...TODAS_CAPABILITIES].sort())
  const administrativas = GRUPOS_CAPABILITIES.flatMap((grupo) => grupo.capabilities)
    .filter((c) => c.impactoAdministrativo)
    .map((c) => c.chave)
    .sort()
  assert.deepEqual(
    administrativas,
    [CAP.BIBLIOTECA_GERENCIAR_GLOBAL, CAP.USUARIOS_GERENCIAR].sort(),
  )
})

test('presets: opções, cópias independentes e enum intacto', () => {
  assert.deepEqual(OPCOES_CHIP_PRESET[0], { valor: 'personalizado', rotulo: 'Personalizado' })
  assert.equal(OPCOES_CHIP_PRESET.length, PRESETS.length + 1)
  const copiaA = aplicarPreset('master')
  copiaA[CAP.USUARIOS_GERENCIAR] = false
  assert.equal(aplicarPreset('master')[CAP.USUARIOS_GERENCIAR], true)
  assert.equal(capabilitiesDoPreset('master')[CAP.USUARIOS_GERENCIAR], true)
  assert.throws(() => aplicarPreset('personalizado'))
})

test('capabilitiesVazias: dez chaves false e cópia independente', () => {
  const vazias = capabilitiesVazias()
  assert.equal(Object.keys(vazias).length, 10)
  assert.ok(Object.values(vazias).every((valor) => valor === false))
  vazias[CAP.USUARIOS_VER] = true
  assert.equal(capabilitiesVazias()[CAP.USUARIOS_VER], false)
})

test('formulários: vazio e a partir do detalhe (cópia profunda, sem preset)', () => {
  const vazio = formularioVazio()
  assert.equal(vazio.presetSelecionado, 'personalizado')
  assert.deepEqual(vazio.ids_setor, [])
  const detalhe = detalheBase()
  const formulario = formularioDoDetalhe(detalhe)
  assert.equal('presetSelecionado' in formulario, false)
  assert.equal('ids_setor' in formulario, false)
  formulario.capabilities[CAP.USUARIOS_VER] = true
  assert.equal(detalhe.capabilities[CAP.USUARIOS_VER], false)
})

test('validarFormulario aceita dados válidos', () => {
  assert.deepEqual(validarFormulario(formularioValido()), { ok: true, erros: {} })
})

test('validarFormulario rejeita cada regra', () => {
  const { ok, erros } = validarFormulario(formularioVazio())
  assert.equal(ok, false)
  assert.deepEqual(Object.keys(erros).sort(), [
    'cargo',
    'celular',
    'comum_congregacao',
    'email',
    'ids_setor',
    'nome_completo',
  ])
  assert.ok(validarFormulario({ ...formularioValido(), nome_completo: 'A' }).erros.nome_completo)
  assert.ok(
    validarFormulario({ ...formularioValido(), nome_completo: 'a'.repeat(121) }).erros
      .nome_completo,
  )
  assert.ok(validarFormulario({ ...formularioValido(), email: 'sem-arroba' }).erros.email)
  assert.ok(validarFormulario({ ...formularioValido(), celular: '1234567' }).erros.celular)
  assert.ok(validarFormulario({ ...formularioValido(), celular: '1'.repeat(16) }).erros.celular)
  assert.ok(
    validarFormulario({ ...formularioValido(), comum_congregacao: 'c'.repeat(121) }).erros
      .comum_congregacao,
  )
  assert.ok(validarFormulario({ ...formularioValido(), cargo: 'c'.repeat(81) }).erros.cargo)
  assert.ok(validarFormulario({ ...formularioValido(), cargo: '   ' }).erros.cargo)
})

test('calcularAlteracoes: nada alterado devolve objeto vazio', () => {
  const detalhe = detalheBase()
  assert.deepEqual(calcularAlteracoes(detalhe, formularioDoDetalhe(detalhe)), {})
})

test('calcularAlteracoes: setores não fazem parte da edição', () => {
  const detalhe = detalheBase()
  const formulario = { ...formularioDoDetalhe(detalhe), ids_setor: ['z'] }
  assert.deepEqual(calcularAlteracoes(detalhe, formulario), {})
})

test('calcularAlteracoes: e-mail normalizado e só campos alterados', () => {
  const detalhe = detalheBase()
  const formulario = formularioDoDetalhe(detalhe)
  formulario.email = ' MARIA@Exemplo.com '
  assert.deepEqual(calcularAlteracoes(detalhe, formulario), {})
  formulario.email = 'Nova@Exemplo.com'
  formulario.cargo = 'Instrutora'
  assert.deepEqual(calcularAlteracoes(detalhe, formulario), {
    email: 'nova@exemplo.com',
    cargo: 'Instrutora',
  })
})

test('calcularAlteracoes: capabilities comparadas por conteúdo; inválidas viram false', () => {
  const detalhe = detalheBase()
  const formulario = formularioDoDetalhe(detalhe)
  formulario.capabilities = { ...formulario.capabilities, inexistente: true }
  assert.deepEqual(calcularAlteracoes(detalhe, formulario), {})
  formulario.capabilities[CAP.USUARIOS_VER] = 'sim'
  assert.deepEqual(calcularAlteracoes(detalhe, formulario), {})
  formulario.capabilities[CAP.USUARIOS_VER] = true
  const { capabilities } = calcularAlteracoes(detalhe, formulario)
  assert.equal(Object.keys(capabilities).length, 10)
  assert.equal(capabilities[CAP.USUARIOS_VER], true)
  assert.equal('inexistente' in capabilities, false)
})

test('efeitos: apenas cadastro não exige novo login', () => {
  const efeitos = descreverEfeitosDasAlteracoes(detalheBase(), { cargo: 'X', nome_completo: 'Y' })
  assert.equal(efeitos.apenasCadastro, true)
  assert.equal(efeitos.exigeNovoLogin, false)
  assert.equal(descreverEfeitosDasAlteracoes(detalheBase(), {}).apenasCadastro, true)
})

test('efeitos: e-mail e capabilities exigem novo login', () => {
  const detalhe = detalheBase()
  const email = descreverEfeitosDasAlteracoes(detalhe, { email: 'a@b.co' })
  assert.deepEqual(
    [email.exigeNovoLogin, email.alteraEmail, email.apenasCadastro],
    [true, true, false],
  )
  const caps = descreverEfeitosDasAlteracoes(detalhe, { capabilities: capabilitiesVazias() })
  assert.deepEqual([caps.exigeNovoLogin, caps.alteraCapabilities], [true, true])
})

test('efeitos: concessões globais só de false para true', () => {
  const detalhe = detalheBase()
  const concedendo = {
    ...detalhe.capabilities,
    [CAP.USUARIOS_GERENCIAR]: true,
    [CAP.BIBLIOTECA_GERENCIAR_GLOBAL]: true,
  }
  const efeitos = descreverEfeitosDasAlteracoes(detalhe, { capabilities: concedendo })
  assert.equal(efeitos.concedeGestaoDeUsuarios, true)
  assert.equal(efeitos.concedeBibliotecaGlobal, true)

  const detalheMaster = { ...detalhe, capabilities: capabilitiesDoPreset('master') }
  const mantendo = descreverEfeitosDasAlteracoes(detalheMaster, {
    capabilities: capabilitiesDoPreset('master'),
  })
  assert.equal(mantendo.concedeGestaoDeUsuarios, false)
  assert.equal(mantendo.concedeBibliotecaGlobal, false)
  const removendo = descreverEfeitosDasAlteracoes(detalheMaster, {
    capabilities: capabilitiesVazias(),
  })
  assert.equal(removendo.concedeGestaoDeUsuarios, false)
})

test('resumirCapabilitiesAtivas lista rótulos das ligadas', () => {
  assert.deepEqual(resumirCapabilitiesAtivas(capabilitiesVazias()), [])
  assert.deepEqual(resumirCapabilitiesAtivas(undefined), [])
  const rotulos = resumirCapabilitiesAtivas({ ...capabilitiesVazias(), [CAP.USUARIOS_VER]: true })
  assert.equal(rotulos.length, 1)
  assert.equal(typeof rotulos[0], 'string')
  assert.equal(resumirCapabilitiesAtivas(capabilitiesDoPreset('master')).length, 9)
})

test('payload de criação: campos exatos, sem preset e sem senha', () => {
  const formulario = {
    ...formularioValido(),
    email: ' Maria@Exemplo.com ',
    senha: 'x',
    presetSelecionado: 'master',
  }
  const payload = montarPayloadCriacao('op-1', formulario)
  assert.deepEqual(Object.keys(payload).sort(), [
    'capabilities',
    'cargo',
    'celular',
    'comum_congregacao',
    'email',
    'id_operacao',
    'ids_setor',
    'nome_completo',
  ])
  assert.equal(payload.email, 'maria@exemplo.com')
  payload.ids_setor.push('x')
  assert.deepEqual(formulario.ids_setor, ['a'])
})

test('payloads de edição e status', () => {
  const alteracoes = { cargo: 'X' }
  assert.deepEqual(
    montarPayloadEdicao({ idOperacao: 'op', idUsuario: 'u1', versao: '1.2', alteracoes }),
    { id_operacao: 'op', id_usuario: 'u1', versao: '1.2', alteracoes },
  )
  assert.deepEqual(
    montarPayloadStatus({ idOperacao: 'op', idUsuario: 'u1', versao: '1.2', ativo: false }),
    {
      id_operacao: 'op',
      id_usuario: 'u1',
      versao: '1.2',
      ativo: false,
    },
  )
})

test('gerarIdOperacao gera UUID v4 distintos', () => {
  const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
  const primeiro = gerarIdOperacao()
  assert.match(primeiro, regex)
  assert.notEqual(primeiro, gerarIdOperacao())
})

test('interpretarErro: todas as categorias por código', () => {
  const esperado = {
    validacao: 'sem_efeito',
    'email-em-uso': 'sem_efeito',
    'escopo-negado': 'sem_efeito',
    'sem-permissao': 'sem_efeito',
    'auto-protecao': 'sem_efeito',
    'ultimo-gestor': 'sem_efeito',
    'conflito-versao': 'conflito',
    'conflito-idempotencia': 'conflito',
    'operacao-pendente': 'conflito',
    'resultado-incerto': 'incerto',
    'requer-intervencao-manual': 'incerto',
    'sessao-invalida': 'sessao',
    'governanca-nao-inicializada': 'governanca',
  }
  for (const [codigo, categoria] of Object.entries(esperado)) {
    const resultado = interpretarErro({
      code: 'functions/failed-precondition',
      details: { codigo },
    })
    assert.equal(resultado.categoria, categoria, codigo)
    assert.equal(resultado.codigo, codigo)
    assert.ok(resultado.mensagem.length > 0)
  }
})

test('interpretarErro: unauthenticated sem código vira sessão', () => {
  assert.equal(interpretarErro({ code: 'functions/unauthenticated' }).categoria, 'sessao')
})

test('interpretarErro: falhas de rede e desconhecidas são incertas', () => {
  const erros = [
    { code: 'functions/unavailable', message: 'stack interno' },
    { code: 'functions/deadline-exceeded' },
    { code: 'functions/internal' },
    { code: 'functions/failed-precondition', details: { codigo: 'inventado' } },
    new Error('Failed to fetch'),
    null,
    undefined,
  ]
  for (const erro of erros) {
    const resultado = interpretarErro(erro)
    assert.equal(resultado.categoria, 'incerto')
    assert.match(resultado.mensagem, /desconhecido|confirmar|Confira|Confira/i)
    assert.doesNotMatch(resultado.mensagem, /stack|fetch|functions\//i)
  }
})

test('interpretarErro: mensagem de incerto orienta conferir antes de repetir', () => {
  const { mensagem } = interpretarErro({ details: { codigo: 'resultado-incerto' } })
  assert.match(mensagem, /Confira/)
  assert.match(mensagem, /antes de tentar novamente/)
})

test('ehProprioUsuario', () => {
  assert.equal(ehProprioUsuario('u1', 'u1'), true)
  assert.equal(ehProprioUsuario('u1', 'u2'), false)
  assert.equal(ehProprioUsuario(null, null), false)
  assert.equal(ehProprioUsuario(undefined, undefined), false)
})

test('validarCamposAlterados ignora campos legados vazios que não foram alterados', async () => {
  const { validarCamposAlterados, formularioDoDetalhe } = await import(
    '../../src/servicos/casos_de_uso/usuarios.js'
  )
  const detalhe = {
    nome_completo: 'Ana',
    email: 'ana@exemplo.test',
    celular: '',
    comum_congregacao: 'Sede',
    cargo: 'Cargo',
    ids_setor: ['a'],
    capabilities: {},
  }
  const formulario = { ...formularioDoDetalhe(detalhe), cargo: 'Novo cargo' }

  assert.equal(validarCamposAlterados(detalhe, formulario).ok, true)
  assert.equal(validarCamposAlterados(detalhe, { ...formulario, celular: '12' }).ok, false)
  assert.equal(
    validarCamposAlterados(detalhe, { ...formulario, cargo: '' }).erros.cargo !== undefined,
    true,
  )
})

test('formatarCelular aplica a máscara e limita a 11 dígitos', () => {
  assert.equal(formatarCelular(''), '')
  assert.equal(formatarCelular('1'), '(1')
  assert.equal(formatarCelular('119'), '(11) 9')
  assert.equal(formatarCelular('1112345678'), '(11) 1234-5678')
  assert.equal(formatarCelular('11912345678999'), '(11) 91234-5678')
})

test('celular exige 10 ou 11 dígitos e a máscara não conta como alteração', () => {
  const base = { ...formularioValido(), celular: '(11) 1234-567' }
  assert.ok(validarFormulario(base).erros.celular)
  assert.equal(validarFormulario({ ...base, celular: '(11) 91234-5678' }).erros.celular, undefined)

  const detalhe = { ...formularioValido(), celular: '11999998888' }
  const mascarado = { ...formularioValido(), celular: '(11) 99999-8888' }
  assert.equal('celular' in calcularAlteracoes(detalhe, mascarado), false)
})
