import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registrarModal, removerModal, ehModalDoTopo } from '../../src/composables/pilhaDeModais.js'

test('pilha vazia nao tem topo', () => {
  const token = registrarModal()
  removerModal(token)

  assert.equal(ehModalDoTopo(token), false)
  assert.equal(ehModalDoTopo(null), false)
})

test('ultimo modal registrado e o topo', () => {
  const base = registrarModal()
  const sobreposto = registrarModal()

  assert.equal(ehModalDoTopo(sobreposto), true)
  assert.equal(ehModalDoTopo(base), false)

  removerModal(sobreposto)
  removerModal(base)
})

test('remover o topo devolve o topo ao modal de baixo', () => {
  const base = registrarModal()
  const sobreposto = registrarModal()

  removerModal(sobreposto)

  assert.equal(ehModalDoTopo(base), true)
  removerModal(base)
})

test('remover do meio preserva a ordem e o topo', () => {
  const primeiro = registrarModal()
  const meio = registrarModal()
  const ultimo = registrarModal()

  removerModal(meio)

  assert.equal(ehModalDoTopo(ultimo), true)
  removerModal(ultimo)
  assert.equal(ehModalDoTopo(primeiro), true)
  removerModal(primeiro)
})

test('remover token desconhecido ou repetido nao altera a pilha', () => {
  const base = registrarModal()

  removerModal(99999)
  removerModal(null)

  assert.equal(ehModalDoTopo(base), true)
  removerModal(base)
  removerModal(base)
  assert.equal(ehModalDoTopo(base), false)
})
