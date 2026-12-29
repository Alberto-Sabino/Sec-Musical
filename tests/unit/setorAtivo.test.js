// Testes de unidade das regras do setor ativo (Spec 26 §5.1 e §8.1).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  setoresVinculados,
  podeAlternarSetor,
  setorEstaVinculado,
  resolverSetorAtivo,
  decidirTrocaSetor,
} from '../../src/servicos/casos_de_uso/setorAtivo.js'
import {
  decidirDestino,
  aplicarDestino,
} from '../../src/servicos/casos_de_uso/destinoNotificacao.js'

const QUATRO = ['a', 'b', 'c', 'd']

test('vínculos válidos: ignora vazios, não-strings e repetidos', () => {
  assert.deepEqual(setoresVinculados(['a', '', null, 3, 'a', 'b']), ['a', 'b'])
  assert.deepEqual(setoresVinculados(undefined), [])
  assert.deepEqual(setoresVinculados('a'), [])
  assert.deepEqual(setoresVinculados({}), [])
})

test('alterna somente com mais de um setor vinculado (independe de capability)', () => {
  assert.equal(podeAlternarSetor(QUATRO), true) // readonly multissetor
  assert.equal(podeAlternarSetor(['a', 'b']), true) // sem gestão
  assert.equal(podeAlternarSetor(['a']), false) // master com um setor
  assert.equal(podeAlternarSetor(['a', 'a']), false) // repetição não conta
  assert.equal(podeAlternarSetor([]), false)
  assert.equal(podeAlternarSetor(null), false)
})

test('troca para setor vinculado é aceita; setor não vinculado é recusado', () => {
  assert.deepEqual(decidirTrocaSetor(QUATRO, 'c'), { ok: true, setor: 'c' })
  assert.deepEqual(decidirTrocaSetor(QUATRO, 'z'), { ok: false, setor: null })
  assert.deepEqual(decidirTrocaSetor(QUATRO, undefined), { ok: false, setor: null })
  assert.deepEqual(decidirTrocaSetor(['a'], 'b'), { ok: false, setor: null })
  assert.deepEqual(decidirTrocaSetor([], 'a'), { ok: false, setor: null })
})

test('setor persistido válido é restaurado; inválido cai no primeiro vinculado', () => {
  assert.equal(resolverSetorAtivo(QUATRO, 'c'), 'c')
  assert.equal(resolverSetorAtivo(QUATRO, 'removido'), 'a')
  assert.equal(resolverSetorAtivo(QUATRO, null), 'a')
  assert.equal(resolverSetorAtivo(QUATRO, undefined), 'a')
})

test('troca de usuário ou retirada de vínculo não mantém setor indevido', () => {
  // setor persistido do usuário anterior não pertence ao novo usuário
  assert.equal(resolverSetorAtivo(['x', 'y'], 'c'), 'x')
  // vínculo retirado: usuário agora só tem 'a'
  assert.equal(resolverSetorAtivo(['a'], 'c'), 'a')
})

test('com um único setor ele é o ativo e o persistido não interfere', () => {
  assert.equal(resolverSetorAtivo(['a'], 'a'), 'a')
  assert.equal(resolverSetorAtivo(['a'], 'b'), 'a')
})

test('sem vínculo válido não há setor ativo', () => {
  assert.equal(resolverSetorAtivo([], 'a'), null)
  assert.equal(resolverSetorAtivo(undefined, 'a'), null)
  assert.equal(setorEstaVinculado([], 'a'), false)
})

// ---- Notificações (Spec 25) preservadas ----
const contexto = (ids, caps = {}) => ({ ids_setor: ids, capabilities: caps })
const sol = (setor) => ({ id_solicitacao: 'sol123', id_setor: setor, id_solicitante: 'outro' })

test('notificação: setor do documento vinculado troca o setor ativo', () => {
  const d = decidirDestino({
    solicitacao: sol('b'),
    contexto: contexto(QUATRO, { solicitacoes_ver_setor: true }),
    idUsuario: 'u',
    setorAtivo: 'a',
  })
  assert.equal(d.ok, true)
  assert.equal(d.trocarSetor, 'b')
})

test('notificação: setor único igual ao ativo não exige troca nem bloqueia', () => {
  const d = decidirDestino({
    solicitacao: sol('a'),
    contexto: contexto(['a'], { solicitacoes_ver_setor: true }),
    idUsuario: 'u',
    setorAtivo: 'a',
  })
  assert.equal(d.ok, true)
  assert.equal(d.trocarSetor, null)
})

test('notificação: setor não vinculado não abre', () => {
  const d = decidirDestino({
    solicitacao: sol('z'),
    contexto: contexto(QUATRO, { solicitacoes_ver_setor: true }),
    idUsuario: 'u',
    setorAtivo: 'a',
  })
  assert.equal(d.ok, false)
})

test('notificação: cancelar a navegação restaura o setor anterior', async () => {
  let ativo = 'a'
  const definirSetorAtivo = (id) => {
    const r = decidirTrocaSetor(QUATRO, id)
    if (r.ok) {
      ativo = r.setor
    }
    return r.ok
  }
  const decisao = {
    ok: true,
    rota: { name: 'fila-detalhe', params: { id: 'sol123' } },
    trocarSetor: 'b',
  }
  await aplicarDestino(decisao, { setorAtivo: 'a', definirSetorAtivo, navegar: async () => false })
  assert.equal(ativo, 'a')
})
