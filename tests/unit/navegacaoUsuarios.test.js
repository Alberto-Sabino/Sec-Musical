import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rotaPermitida } from '../../src/router/autorizacaoDeRota.js'
import {
  MODULO,
  moduloDaRota,
  ehRotaInicialDeModulo,
  destinoDoModulo,
  modulosDaBarra,
} from '../../src/composables/usarNavegacaoModulos.js'

const metaUsuarios = { requerAlgumaCapability: ['usuarios_ver', 'usuarios_gerenciar'] }

test('rotaPermitida libera com apenas usuarios_ver', () => {
  assert.equal(rotaPermitida({ usuarios_ver: true }, metaUsuarios), true)
})

test('rotaPermitida libera com apenas usuarios_gerenciar', () => {
  assert.equal(rotaPermitida({ usuarios_gerenciar: true }, metaUsuarios), true)
})

test('rotaPermitida libera com ambas', () => {
  const capabilities = { usuarios_ver: true, usuarios_gerenciar: true }
  assert.equal(rotaPermitida(capabilities, metaUsuarios), true)
})

test('rotaPermitida bloqueia sem nenhuma das capabilities', () => {
  assert.equal(
    rotaPermitida({ usuarios_ver: false, usuarios_gerenciar: false }, metaUsuarios),
    false,
  )
  assert.equal(rotaPermitida({ solicitacoes_criar: true }, metaUsuarios), false)
})

test('rotaPermitida trata mapa ausente e valores não booleanos como false', () => {
  assert.equal(rotaPermitida(undefined, metaUsuarios), false)
  assert.equal(rotaPermitida(null, metaUsuarios), false)
  assert.equal(rotaPermitida({ usuarios_ver: 'true' }, metaUsuarios), false)
  assert.equal(rotaPermitida({ usuarios_ver: 1 }, metaUsuarios), false)
  assert.equal(rotaPermitida({ usuarios_ver: {} }, metaUsuarios), false)
})

test('rotaPermitida bloqueia lista vazia ou inválida em requerAlgumaCapability', () => {
  assert.equal(rotaPermitida({ usuarios_ver: true }, { requerAlgumaCapability: [] }), false)
  assert.equal(
    rotaPermitida({ usuarios_ver: true }, { requerAlgumaCapability: 'usuarios_ver' }),
    false,
  )
})

test('rotaPermitida mantém o comportamento de requerCapability única', () => {
  const meta = { requerCapability: 'biblioteca_gerenciar_setor' }
  assert.equal(rotaPermitida({ biblioteca_gerenciar_setor: true }, meta), true)
  assert.equal(rotaPermitida({ usuarios_ver: true, usuarios_gerenciar: true }, meta), false)
  assert.equal(rotaPermitida({ biblioteca_gerenciar_setor: 'true' }, meta), false)
})

test('rotaPermitida exige as duas metas quando ambas existem', () => {
  const meta = { requerCapability: 'a', requerAlgumaCapability: ['b', 'c'] }
  assert.equal(rotaPermitida({ a: true, c: true }, meta), true)
  assert.equal(rotaPermitida({ a: true }, meta), false)
  assert.equal(rotaPermitida({ b: true }, meta), false)
})

test('rotaPermitida libera meta vazia ou ausente', () => {
  assert.equal(rotaPermitida({}, {}), true)
  assert.equal(rotaPermitida(undefined, undefined), true)
})

test('modulosDaBarra devolve 3 itens sem acesso a usuários', () => {
  assert.deepEqual(modulosDaBarra({ podeAcessarUsuarios: false }), [
    MODULO.INICIO,
    MODULO.BIBLIOTECA,
    MODULO.SOLICITACOES,
  ])
})

test('modulosDaBarra devolve 4 itens com Usuários por último', () => {
  assert.deepEqual(modulosDaBarra({ podeAcessarUsuarios: true }), [
    MODULO.INICIO,
    MODULO.BIBLIOTECA,
    MODULO.SOLICITACOES,
    MODULO.USUARIOS,
  ])
})

test('rota usuarios pertence ao módulo Usuários e é inicial', () => {
  assert.equal(moduloDaRota('usuarios'), MODULO.USUARIOS)
  assert.equal(ehRotaInicialDeModulo('usuarios'), true)
})

test('destinoDoModulo de Usuários aponta para a rota usuarios', () => {
  assert.deepEqual(destinoDoModulo(MODULO.USUARIOS), { name: 'usuarios' })
})
