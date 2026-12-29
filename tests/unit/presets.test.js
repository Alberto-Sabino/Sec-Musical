// Testes de unidade dos presets de capabilities (Spec 26 §4 e §8.1).
// node:test puro. Rodar: npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PRESET,
  PRESETS,
  ErroPreset,
  listarIdsPreset,
  listarPresets,
  presetValido,
  capabilitiesDoPreset,
  capabilitiesPersonalizadas,
} from '../../src/enums/presets.js'
import { CAP, TODAS_CAPABILITIES, capabilitiesParaLista } from '../../src/enums/capabilities.js'
import * as claimsFunctions from '../../functions/claims.js'

// Matriz aprovada (Spec 26 §3), escrita por extenso e independente do enum:
// o teste falha se o enum divergir dela.
const S = true
const N = false
const MATRIZ = {
  biblioteca_ler_publicos: { master: S, admin: S, subadmin: S, user: S, readonly: S },
  biblioteca_ler_privados: { master: S, admin: S, subadmin: S, user: N, readonly: N },
  biblioteca_gerenciar_setor: { master: S, admin: S, subadmin: S, user: N, readonly: N },
  biblioteca_gerenciar_global: { master: S, admin: S, subadmin: N, user: N, readonly: N },
  solicitacoes_criar: { master: N, admin: N, subadmin: N, user: S, readonly: N },
  solicitacoes_ver_proprias: { master: S, admin: S, subadmin: S, user: S, readonly: N },
  solicitacoes_ver_setor: { master: S, admin: S, subadmin: S, user: N, readonly: S },
  solicitacoes_agir_setor: { master: S, admin: S, subadmin: S, user: N, readonly: N },
  usuarios_ver: { master: S, admin: N, subadmin: N, user: N, readonly: N },
  usuarios_gerenciar: { master: S, admin: N, subadmin: N, user: N, readonly: N },
}

test('identificadores estáveis e rótulos legíveis', () => {
  assert.deepEqual(listarIdsPreset(), ['master', 'admin', 'subadmin', 'user', 'readonly'])
  assert.deepEqual(
    PRESETS.map((p) => p.rotulo),
    ['Master', 'Admin', 'Subadmin', 'Usuário', 'Visualizador'],
  )
  assert.ok(Object.isFrozen(PRESETS))
})

test('a matriz cobre exatamente as capabilities oficiais do enum', () => {
  assert.deepEqual(Object.keys(MATRIZ).sort(), [...TODAS_CAPABILITIES].sort())
})

for (const preset of Object.values(PRESET)) {
  test(`preset ${preset} corresponde exatamente à matriz aprovada`, () => {
    const mapa = capabilitiesDoPreset(preset)
    assert.deepEqual(Object.keys(mapa).sort(), [...TODAS_CAPABILITIES].sort())
    for (const cap of TODAS_CAPABILITIES) {
      assert.equal(mapa[cap], MATRIZ[cap][preset], `${preset} x ${cap}`)
    }
  })
}

test('admin tem gestão global da Biblioteca e subadmin não', () => {
  assert.equal(capabilitiesDoPreset('admin')[CAP.BIBLIOTECA_GERENCIAR_GLOBAL], true)
  assert.equal(capabilitiesDoPreset('subadmin')[CAP.BIBLIOTECA_GERENCIAR_GLOBAL], false)
})

test('master não cria solicitação e readonly não vê próprias', () => {
  assert.equal(capabilitiesDoPreset('master')[CAP.SOLICITACOES_CRIAR], false)
  assert.equal(capabilitiesDoPreset('readonly')[CAP.SOLICITACOES_VER_PROPRIAS], false)
})

test('preset desconhecido é rejeitado e nunca vira permissão', () => {
  for (const invalido of [
    'superadmin',
    '',
    null,
    undefined,
    1,
    '__proto__',
    'constructor',
    'toString',
  ]) {
    assert.throws(() => capabilitiesDoPreset(invalido), ErroPreset)
    assert.equal(presetValido(invalido), false)
  }
})

test('cada chamada devolve cópia independente (sem referência compartilhada)', () => {
  const a = capabilitiesDoPreset('user')
  const b = capabilitiesDoPreset('user')
  assert.notEqual(a, b)
  a[CAP.USUARIOS_GERENCIAR] = true
  a[CAP.BIBLIOTECA_LER_PUBLICOS] = false
  assert.equal(capabilitiesDoPreset('user')[CAP.USUARIOS_GERENCIAR], false)
  assert.equal(capabilitiesDoPreset('user')[CAP.BIBLIOTECA_LER_PUBLICOS], true)
  assert.equal(b[CAP.USUARIOS_GERENCIAR], false)
})

test('listarPresets devolve cópias; alterar não muda as definições', () => {
  const lista = listarPresets()
  assert.equal(lista.length, 5)
  lista[0].capabilities[CAP.USUARIOS_GERENCIAR] = false
  lista[0].rotulo = 'x'
  assert.equal(capabilitiesDoPreset('master')[CAP.USUARIOS_GERENCIAR], true)
  assert.equal(PRESETS[0].rotulo, 'Master')
})

test('capability futura não é concedida a nenhum preset sem atualização aprovada', () => {
  const futura = 'capability_futura_hipotetica'
  for (const preset of Object.values(PRESET)) {
    const mapa = capabilitiesDoPreset(preset)
    assert.equal(futura in mapa, false)
    assert.equal(mapa[futura] === true, false)
  }
})

test('mapas de preset gerados são aceitos pela validação de mapa personalizado', () => {
  for (const preset of Object.values(PRESET)) {
    const base = capabilitiesDoPreset(preset)
    assert.deepEqual(capabilitiesPersonalizadas(base), base)
  }
})

test('personalizado: combinação fora dos presets, sem vínculo a cargo/preset e sem mutar a entrada', () => {
  const entrada = { [CAP.BIBLIOTECA_LER_PRIVADOS]: true, [CAP.SOLICITACOES_VER_SETOR]: true }
  const copia = { ...entrada }
  const mapa = capabilitiesPersonalizadas(entrada)
  assert.deepEqual(entrada, copia)
  assert.notEqual(mapa, entrada)
  assert.equal(mapa[CAP.BIBLIOTECA_LER_PUBLICOS], false) // ausente = false
  assert.equal(mapa[CAP.BIBLIOTECA_LER_PRIVADOS], true)
  for (const preset of Object.values(PRESET)) {
    assert.notDeepEqual(mapa, capabilitiesDoPreset(preset))
  }
  assert.deepEqual(Object.keys(mapa).sort(), [...TODAS_CAPABILITIES].sort())
})

test('personalizado: mapa totalmente desligado é válido', () => {
  const mapa = capabilitiesPersonalizadas({})
  assert.ok(TODAS_CAPABILITIES.every((c) => mapa[c] === false))
})

test('personalizado: chave desconhecida, tipo inválido e entrada malformada são rejeitados', () => {
  assert.throws(() => capabilitiesPersonalizadas({ inexistente: true }), /desconhecida/)
  assert.throws(() => capabilitiesPersonalizadas({ preset: 'master' }), ErroPreset)
  assert.throws(() => capabilitiesPersonalizadas({ [CAP.USUARIOS_VER]: 'true' }), ErroPreset)
  assert.throws(() => capabilitiesPersonalizadas({ [CAP.USUARIOS_VER]: 1 }), ErroPreset)
  for (const ruim of [null, undefined, 'x', 3, [], [CAP.USUARIOS_VER]]) {
    assert.throws(() => capabilitiesPersonalizadas(ruim), ErroPreset)
  }
})

test('nenhum campo de preset/origem aparece no mapa efetivo nem na lista de claims', () => {
  for (const preset of Object.values(PRESET)) {
    const mapa = capabilitiesDoPreset(preset)
    assert.ok(Object.keys(mapa).every((k) => TODAS_CAPABILITIES.includes(k)))
    const caps = capabilitiesParaLista(mapa)
    assert.ok(caps.every((c) => TODAS_CAPABILITIES.includes(c)))
    assert.ok(!caps.includes(preset))
  }
})

test('claims derivam do mapa efetivo, não do cargo nem do preset', () => {
  const mapa = capabilitiesDoPreset('readonly')
  const claims = claimsFunctions.extrairClaims({
    ativo: true,
    ids_setor: ['a', 'b'],
    capabilities: mapa,
    cargo: 'Ancião',
    preset: 'master',
  })
  assert.deepEqual(claims.caps.sort(), ['biblioteca_ler_publicos', 'solicitacoes_ver_setor'])
  assert.deepEqual(Object.keys(claims).sort(), ['ativo', 'caps', 'ids_setor'])
})

test('claims: capability desconhecida no mapa não gera acesso', () => {
  const claims = claimsFunctions.extrairClaims({
    ativo: true,
    ids_setor: ['a'],
    capabilities: { ...capabilitiesDoPreset('user'), inventada: true },
  })
  assert.ok(!claims.caps.includes('inventada'))
})

test('paridade: functions/claims.js espelha o enum de capabilities do frontend', () => {
  assert.deepEqual(claimsFunctions.CAP, CAP)
})
