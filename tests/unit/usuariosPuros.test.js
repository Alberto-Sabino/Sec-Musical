import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAP, TODAS_CAPABILITIES } from '../../functions/claims.js'
import { calcularBarreira, sessaoValida } from '../../functions/usuarios/barreira.js'
import { codificarCursor, decodificarCursor } from '../../functions/usuarios/cursor.js'
import { ACAO_GOVERNANCA, planejarBootstrap } from '../../functions/usuarios/bootstrap.js'
import { calcularDiferenca } from '../../functions/usuarios/diferenca.js'
import { CODIGO, ErroUsuarios } from '../../functions/usuarios/erros.js'
import { compartilhaSetor, novosSetoresDentroDoEscopo } from '../../functions/usuarios/escopo.js'
import {
  calcularNovoTotalDeGestores,
  ehGestorAtivo,
  variacaoDeGestores,
  violaAutoProtecao,
} from '../../functions/usuarios/gestores.js'
import { validarOrdenacao } from '../../functions/usuarios/ordenacao.js'
import { calcularHashDoPayload, idOperacaoValido } from '../../functions/usuarios/operacoes.js'
import {
  possuiAlteracaoSensivel,
  validarAlteracoes,
  validarCadastroNovo,
  validarCapabilities,
  validarIdOperacao,
  validarIdUsuario,
  validarVersao,
} from '../../functions/usuarios/validacao.js'
import { versaoDoDocumento } from '../../functions/usuarios/versao.js'
import { presetsParaTeste } from './auxiliaresUsuarios.js'

const capabilitiesCompletas = (ativas = []) =>
  Object.fromEntries(
    TODAS_CAPABILITIES.map((capability) => [capability, ativas.includes(capability)]),
  )

const cadastroValido = () => ({
  nome_completo: 'Maria da Silva',
  email: 'Maria@Exemplo.com',
  celular: '(12) 99999-0000',
  comum_congregacao: 'Sede',
  cargo: 'Cargo livre',
  ids_setor: ['a', 'b'],
  capabilities: capabilitiesCompletas(),
})

function codigoDoErro(funcao) {
  try {
    funcao()
  } catch (erro) {
    assert.ok(erro instanceof ErroUsuarios)
    return erro.codigo
  }

  return null
}

test('barreira arredonda para cima e compara de forma estrita', () => {
  assert.equal(calcularBarreira(1000), 1)
  assert.equal(calcularBarreira(1001), 2)
  assert.equal(sessaoValida({ authTime: 11, sessaoValidaDesde: 10 }), true)
  assert.equal(sessaoValida({ authTime: 10, sessaoValidaDesde: 10 }), false)
  assert.equal(sessaoValida({ authTime: 9, sessaoValidaDesde: 10 }), false)
})

test('barreira nega valores ausentes ou inválidos', () => {
  assert.equal(sessaoValida({ authTime: undefined, sessaoValidaDesde: 0 }), false)
  assert.equal(sessaoValida({ authTime: 5, sessaoValidaDesde: undefined }), false)
  assert.equal(sessaoValida({ authTime: '5', sessaoValidaDesde: 0 }), false)
  assert.equal(sessaoValida({ authTime: NaN, sessaoValidaDesde: 0 }), false)
})

test('o escopo exige ao menos um setor em comum, mesmo que o alvo tenha outros', () => {
  assert.equal(compartilhaSetor(['a'], ['a', 'b']), true)
  assert.equal(compartilhaSetor(['a', 'b'], ['a']), true)
  assert.equal(compartilhaSetor(['a', 'b'], ['b', 'c', 'd']), true)
  assert.equal(compartilhaSetor(['a'], ['b', 'c']), false)
})

test('escopo nega arrays vazios, ausentes e malformados', () => {
  for (const alvo of [[], null, undefined, 'a', {}, [''], [1]]) {
    assert.equal(compartilhaSetor(['a'], alvo), false)
  }

  assert.equal(compartilhaSetor([], ['a']), false)
  assert.equal(compartilhaSetor(undefined, ['a']), false)
  assert.equal(compartilhaSetor(null, ['a']), false)
})

test('novos setores precisam ser não vazios, sem repetição e dentro do escopo', () => {
  assert.equal(novosSetoresDentroDoEscopo(['a', 'b'], ['a']), true)
  assert.equal(novosSetoresDentroDoEscopo(['a', 'b'], []), false)
  assert.equal(novosSetoresDentroDoEscopo(['a', 'b'], ['a', 'a']), false)
  assert.equal(novosSetoresDentroDoEscopo(['a'], ['a', 'c']), false)
})

test('gestor ativo exige ativo e usuarios_gerenciar', () => {
  const gestor = { ativo: true, capabilities: { [CAP.USUARIOS_GERENCIAR]: true } }

  assert.equal(ehGestorAtivo(gestor), true)
  assert.equal(ehGestorAtivo({ ...gestor, ativo: false }), false)
  assert.equal(ehGestorAtivo({ ativo: true, capabilities: { [CAP.USUARIOS_VER]: true } }), false)
  assert.equal(ehGestorAtivo(undefined), false)
})

test('variação de gestores considera desativação e remoção da capability', () => {
  const gestor = { ativo: true, capabilities: { [CAP.USUARIOS_GERENCIAR]: true } }
  const semCapability = { ativo: true, capabilities: {} }

  assert.equal(variacaoDeGestores(gestor, { ...gestor, ativo: false }), -1)
  assert.equal(variacaoDeGestores(gestor, semCapability), -1)
  assert.equal(variacaoDeGestores(semCapability, gestor), 1)
  assert.equal(variacaoDeGestores({}, gestor), 1)
  assert.equal(variacaoDeGestores(gestor, gestor), 0)
})

test('o total de gestores nunca fica abaixo de 1 em uma redução', () => {
  const gestor = { ativo: true, capabilities: { [CAP.USUARIOS_GERENCIAR]: true } }
  const desativado = { ...gestor, ativo: false }

  assert.equal(calcularNovoTotalDeGestores({ totalAtual: 2, antes: gestor, depois: desativado }), 1)
  assert.equal(
    codigoDoErro(() =>
      calcularNovoTotalDeGestores({ totalAtual: 1, antes: gestor, depois: desativado }),
    ),
    CODIGO.ULTIMO_GESTOR,
  )
  assert.equal(calcularNovoTotalDeGestores({ totalAtual: 1, antes: gestor, depois: gestor }), 1)
})

test('auto-proteção bloqueia desativar a si mesmo e remover a própria gestão', () => {
  const gestor = { ativo: true, capabilities: { [CAP.USUARIOS_GERENCIAR]: true } }

  assert.equal(
    violaAutoProtecao({
      idExecutor: 'a',
      idAlvo: 'a',
      antes: gestor,
      depois: { ...gestor, ativo: false },
    }),
    true,
  )
  assert.equal(
    violaAutoProtecao({
      idExecutor: 'a',
      idAlvo: 'a',
      antes: gestor,
      depois: { ...gestor, capabilities: {} },
    }),
    true,
  )
  assert.equal(
    violaAutoProtecao({
      idExecutor: 'a',
      idAlvo: 'b',
      antes: gestor,
      depois: { ...gestor, ativo: false },
    }),
    false,
  )
})

test('cadastro novo é normalizado e exige as dez capabilities booleanas', () => {
  const cadastro = validarCadastroNovo(cadastroValido())

  assert.equal(cadastro.email, 'maria@exemplo.com')
  assert.deepEqual(Object.keys(cadastro.capabilities), TODAS_CAPABILITIES)
})

test('cadastro novo recusa campos inválidos', () => {
  const invalidos = [
    { nome_completo: ' ' },
    { email: 'sem-arroba' },
    { celular: 'abc' },
    { comum_congregacao: '' },
    { cargo: '' },
    { ids_setor: [] },
    { ids_setor: ['a', 'a'] },
    { ids_setor: ['../x'] },
    { capabilities: {} },
    { capabilities: { ...capabilitiesCompletas(), inventada: true } },
    { capabilities: { ...capabilitiesCompletas(), [CAP.USUARIOS_VER]: 'true' } },
    { capabilities: [] },
  ]

  for (const alteracao of invalidos) {
    assert.equal(
      codigoDoErro(() => validarCadastroNovo({ ...cadastroValido(), ...alteracao })),
      CODIGO.VALIDACAO,
    )
  }
})

test('capabilities todas desligadas são válidas e a entrada não é alterada', () => {
  const entrada = capabilitiesCompletas()
  const validada = validarCapabilities(entrada)

  assert.notEqual(validada, entrada)
  assert.deepEqual(validada, entrada)
})

test('alterações rejeitam campos extras, vazias, campos protegidos e setores', () => {
  for (const alteracoes of [
    {},
    { ativo: false },
    { uid: 'x' },
    { senha: 'x' },
    { primeiro_acesso: false },
    { ids_setor: ['a'] },
    null,
    [],
  ]) {
    assert.equal(
      codigoDoErro(() => validarAlteracoes(alteracoes)),
      CODIGO.VALIDACAO,
    )
  }

  assert.deepEqual(validarAlteracoes({ cargo: ' Novo ' }), { cargo: 'Novo' })
})

test('alteração sensível é e-mail ou capabilities', () => {
  assert.equal(possuiAlteracaoSensivel({ cargo: 'x' }), false)
  assert.equal(possuiAlteracaoSensivel({ email: 'a@b.co' }), true)
  assert.equal(possuiAlteracaoSensivel({ capabilities: capabilitiesCompletas() }), true)
})

test('identificadores e versão são validados', () => {
  assert.equal(idOperacaoValido('0b9c3e0e-6a47-4c7e-9b2d-1f6d2d4c8a11'), true)
  assert.equal(idOperacaoValido('qualquer-coisa'), false)
  assert.equal(
    codigoDoErro(() => validarIdOperacao('x')),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => validarIdUsuario('../x')),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => validarVersao('abc')),
    CODIGO.VALIDACAO,
  )
  assert.equal(validarVersao('10.5'), '10.5')
})

test('hash do payload independe da ordem das chaves', () => {
  assert.equal(
    calcularHashDoPayload({ a: 1, b: { c: 2, d: 3 } }),
    calcularHashDoPayload({ b: { d: 3, c: 2 }, a: 1 }),
  )
  assert.notEqual(calcularHashDoPayload({ a: 1 }), calcularHashDoPayload({ a: 2 }))
})

test('diferença traz apenas os campos alterados', () => {
  const diferenca = calcularDiferenca({ a: 1, b: 2 }, { a: 1, b: 3 }, ['a', 'b'])

  assert.deepEqual(diferenca, { antes: { b: 2 }, depois: { b: 3 } })
})

test('versão deriva de data_atualizacao', () => {
  assert.equal(versaoDoDocumento({ data_atualizacao: { seconds: 10, nanoseconds: 5 } }), '10.5')
})

test('cursor é opaco, reversível e recusa lixo', () => {
  const cursor = codificarCursor({
    campo: 'cargo',
    direcao: 'desc',
    valor: 'Ancião',
    idUsuario: 'u1',
  })

  assert.deepEqual(decodificarCursor(cursor), {
    campo: 'cargo',
    direcao: 'desc',
    valor: 'Ancião',
    idUsuario: 'u1',
  })
  assert.equal(
    codigoDoErro(() => decodificarCursor('%%%')),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => decodificarCursor(Buffer.from('[1,2]').toString('base64url'))),
    CODIGO.VALIDACAO,
  )
})

test('cursor valida o tipo do valor conforme a coluna', () => {
  const codificar = (itens) => Buffer.from(JSON.stringify(itens)).toString('base64url')

  assert.ok(decodificarCursor(codificar(['ativo', 'asc', true, 'u1'])))
  assert.equal(
    codigoDoErro(() => decodificarCursor(codificar(['ativo', 'asc', 'x', 'u1']))),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => decodificarCursor(codificar(['cargo', 'asc', true, 'u1']))),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => decodificarCursor(codificar(['senha', 'asc', 'x', 'u1']))),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => decodificarCursor(codificar(['cargo', 'lado', 'x', 'u1']))),
    CODIGO.VALIDACAO,
  )
})

test('ordenação aceita só colunas e direções conhecidas e tem padrão', () => {
  assert.deepEqual(validarOrdenacao({}), { campo: 'nome_completo', direcao: 'asc' })
  assert.deepEqual(validarOrdenacao({ ordenarPor: 'ativo', direcao: 'desc' }), {
    campo: 'ativo',
    direcao: 'desc',
  })

  for (const entrada of [
    { ordenarPor: 'email' },
    { ordenarPor: 'capabilities' },
    { direcao: 'x' },
  ]) {
    assert.equal(
      codigoDoErro(() => validarOrdenacao(entrada)),
      CODIGO.VALIDACAO,
    )
  }
})

test('o espelho de capabilities das Functions cobre todos os presets do frontend', () => {
  for (const mapa of presetsParaTeste()) {
    assert.doesNotThrow(() => validarCapabilities(mapa))
  }
})

test('bootstrap completa só o que falta e conta os gestores ativos', () => {
  const gestor = { ativo: true, capabilities: { [CAP.USUARIOS_GERENCIAR]: true } }
  const usuarios = [
    { id: 'a', dados: { ...gestor } },
    {
      id: 'b',
      dados: { ativo: true, capabilities: {}, sessao_valida_desde: 0, operacao_pendente: null },
    },
    { id: 'c', dados: { ...gestor, ativo: false } },
  ]

  const plano = planejarBootstrap({ usuarios, governanca: null })

  assert.deepEqual(plano.atualizacoes, [
    { id: 'a', campos: { sessao_valida_desde: 0, operacao_pendente: null } },
    { id: 'c', campos: { sessao_valida_desde: 0, operacao_pendente: null } },
  ])
  assert.equal(plano.totalDeGestores, 1)
  assert.equal(plano.acaoDaGovernanca, ACAO_GOVERNANCA.CRIAR)
})

test('bootstrap é idempotente e relata divergência de governança sem corrigir', () => {
  const gestor = {
    ativo: true,
    capabilities: { [CAP.USUARIOS_GERENCIAR]: true },
    sessao_valida_desde: 0,
    operacao_pendente: null,
  }
  const usuarios = [{ id: 'a', dados: gestor }]

  assert.equal(
    planejarBootstrap({ usuarios, governanca: { total_gestores_ativos: 1 } }).acaoDaGovernanca,
    ACAO_GOVERNANCA.CONFERE,
  )
  assert.equal(
    planejarBootstrap({ usuarios, governanca: { total_gestores_ativos: 3 } }).acaoDaGovernanca,
    ACAO_GOVERNANCA.DIVERGENTE,
  )
  assert.deepEqual(
    planejarBootstrap({ usuarios, governanca: { total_gestores_ativos: 1 } }).atualizacoes,
    [],
  )
})
