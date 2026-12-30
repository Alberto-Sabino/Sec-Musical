import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  avancar,
  criarPilhaInicial,
  cursorAtual,
  podeVoltar,
  voltar,
} from '../../src/composables/pilhaDeCursores.js'

test('pilha inicial começa na primeira página sem cursor', () => {
  const pilha = criarPilhaInicial()

  assert.equal(cursorAtual(pilha), null)
  assert.equal(podeVoltar(pilha), false)
})

test('avançar empilha o cursor e permite voltar', () => {
  const pilha = avancar(avancar(criarPilhaInicial(), 'c1'), 'c2')

  assert.equal(cursorAtual(pilha), 'c2')
  assert.equal(podeVoltar(pilha), true)
})

test('voltar desempilha até a primeira página e não passa dela', () => {
  const pilha = avancar(avancar(criarPilhaInicial(), 'c1'), 'c2')
  const naSegunda = voltar(pilha)
  const naPrimeira = voltar(naSegunda)

  assert.equal(cursorAtual(naSegunda), 'c1')
  assert.equal(cursorAtual(naPrimeira), null)
  assert.deepEqual(voltar(naPrimeira), naPrimeira)
})

test('avançar sem próximo cursor mantém a pilha', () => {
  const pilha = criarPilhaInicial()

  assert.equal(avancar(pilha, null), pilha)
})

test('operações não alteram a pilha original', () => {
  const pilha = avancar(criarPilhaInicial(), 'c1')
  const copia = [...pilha]

  avancar(pilha, 'c2')
  voltar(pilha)

  assert.deepEqual(pilha, copia)
})

test('reiniciar com nova pilha inicial descarta os cursores', () => {
  const pilha = avancar(criarPilhaInicial(), 'c1')
  const reiniciada = criarPilhaInicial()

  assert.notDeepEqual(pilha, reiniciada)
  assert.equal(cursorAtual(reiniciada), null)
})
