import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  sessaoObsoleta,
  decidirEncerramentoPorSnapshot,
} from '../../src/servicos/casos_de_uso/sessaoObsoleta.js'

test('auth_time igual à barreira encerra', () => {
  assert.equal(sessaoObsoleta({ authTime: 100, sessaoValidaDesde: 100 }), true)
})

test('auth_time menor que a barreira encerra', () => {
  assert.equal(sessaoObsoleta({ authTime: 99, sessaoValidaDesde: 100 }), true)
})

test('auth_time maior que a barreira mantém', () => {
  assert.equal(sessaoObsoleta({ authTime: 101, sessaoValidaDesde: 100 }), false)
})

test('barreira zero com auth_time positivo mantém', () => {
  assert.equal(sessaoObsoleta({ authTime: 1, sessaoValidaDesde: 0 }), false)
})

test('valores ausentes não encerram', () => {
  assert.equal(sessaoObsoleta({ authTime: 100 }), false)
  assert.equal(sessaoObsoleta({ sessaoValidaDesde: 100 }), false)
  assert.equal(sessaoObsoleta({ authTime: 100, sessaoValidaDesde: null }), false)
  assert.equal(sessaoObsoleta({}), false)
  assert.equal(sessaoObsoleta(), false)
})

test('tipos inválidos não encerram', () => {
  assert.equal(sessaoObsoleta({ authTime: '100', sessaoValidaDesde: 200 }), false)
  assert.equal(sessaoObsoleta({ authTime: 100, sessaoValidaDesde: '200' }), false)
  assert.equal(sessaoObsoleta({ authTime: NaN, sessaoValidaDesde: 200 }), false)
  assert.equal(sessaoObsoleta({ authTime: 100, sessaoValidaDesde: Infinity }), false)
})

test('snapshot com barreira acima do auth_time encerra', () => {
  const dados = { sessao_valida_desde: 200 }
  assert.equal(decidirEncerramentoPorSnapshot({ authTime: 150, dados }), true)
})

test('snapshot com barreira abaixo do auth_time mantém', () => {
  const dados = { sessao_valida_desde: 100 }
  assert.equal(decidirEncerramentoPorSnapshot({ authTime: 150, dados }), false)
})

test('snapshot sem o campo ou sem documento mantém', () => {
  assert.equal(decidirEncerramentoPorSnapshot({ authTime: 150, dados: {} }), false)
  assert.equal(decidirEncerramentoPorSnapshot({ authTime: 150, dados: null }), false)
})

test('erro permission-denied encerra', () => {
  const erro = { code: 'permission-denied' }
  assert.equal(decidirEncerramentoPorSnapshot({ authTime: 150, erro }), true)
})

test('outros erros não encerram', () => {
  assert.equal(
    decidirEncerramentoPorSnapshot({ authTime: 1, erro: { code: 'unavailable' } }),
    false,
  )
  assert.equal(decidirEncerramentoPorSnapshot({ authTime: 1, erro: new Error('x') }), false)
})
