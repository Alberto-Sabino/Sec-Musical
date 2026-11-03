// Testes do destino das notificações FCM (Spec 25 §1.11 e §7): validação do payload,
// decisão de rota e troca de setor pelo documento. Rodar: npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  PARAM_ABRIR_SOLICITACAO,
  TIPO_MENSAGEM_ABRIR,
  aplicarDestino,
  chaveNotificacao,
  decidirDestino,
  idSolicitacaoValido,
  lerDadosNotificacao,
  lerMensagemAbrir,
} from '../../src/servicos/casos_de_uso/destinoNotificacao.js'

const ADMIN = {
  ids_setor: ['setor_a', 'setor_b'],
  capabilities: { solicitacoes_ver_setor: true, solicitacoes_agir_setor: true },
}
const COMUM = { ids_setor: ['setor_a'], capabilities: { solicitacoes_criar: true } }

function sol(extra = {}) {
  return {
    id_solicitacao: 'sol1',
    id_setor: 'setor_a',
    id_solicitante: 'uid_solicitante',
    status: 'em_aberto',
    ...extra,
  }
}

// ---------------------------------------------------------------------------
// id e payload
// ---------------------------------------------------------------------------
test('aceita só ids alfanuméricos (entram em caminho de documento e rota)', () => {
  assert.equal(idSolicitacaoValido('AbC123xyz'), true)
  for (const ruim of [
    '',
    'a/b',
    '../x',
    'a b',
    'a.b',
    'a-b',
    'a'.repeat(65),
    null,
    undefined,
    12,
    {},
  ]) {
    assert.equal(idSolicitacaoValido(ruim), false, String(ruim))
  }
})

test('lerDadosNotificacao valida evento, id e título e normaliza as linhas', () => {
  const ok = lerDadosNotificacao({
    evento: 'concluida',
    id_solicitacao: 'sol1',
    tipo: 'transferencia',
    titulo: 'Solicitação concluída',
    corpo: 'Tipo: Transferência\nResponsável: Maria\nStatus: Concluída',
  })
  assert.equal(ok.chave, 'concluida:sol1')
  assert.deepEqual(ok.linhas, ['Tipo: Transferência', 'Responsável: Maria', 'Status: Concluída'])
  assert.equal(chaveNotificacao('concluida', 'sol1'), ok.chave)
})

test('lerDadosNotificacao rejeita eventos fora do escopo (inclui cancelamento) e dados inválidos', () => {
  const base = { evento: 'criada', id_solicitacao: 'sol1', titulo: 'T' }
  assert.ok(lerDadosNotificacao(base))
  for (const ruim of [
    null,
    undefined,
    'texto',
    {},
    { ...base, evento: 'cancelada' },
    { ...base, evento: 'outro' },
    { ...base, id_solicitacao: 'x/y' },
    { ...base, id_solicitacao: 7 },
    { ...base, titulo: '' },
    { ...base, titulo: undefined },
  ]) {
    assert.equal(lerDadosNotificacao(ruim), null)
  }
})

test('o payload não é fonte de setor: id_setor enviado é ignorado na leitura', () => {
  const lida = lerDadosNotificacao({
    evento: 'criada',
    id_solicitacao: 'sol1',
    titulo: 'T',
    id_setor: 'setor_que_nao_tenho',
  })
  assert.equal('id_setor' in lida, false)
  assert.equal('idSetor' in lida, false)
})

test('lerMensagemAbrir só aceita a mensagem do Service Worker com id válido', () => {
  assert.equal(lerMensagemAbrir({ tipo: TIPO_MENSAGEM_ABRIR, id_solicitacao: 'sol1' }), 'sol1')
  for (const ruim of [
    null,
    {},
    { tipo: 'outra', id_solicitacao: 'sol1' },
    { tipo: TIPO_MENSAGEM_ABRIR, id_solicitacao: 'a/b' },
    { tipo: TIPO_MENSAGEM_ABRIR },
  ]) {
    assert.equal(lerMensagemAbrir(ruim), null)
  }
  assert.equal(PARAM_ABRIR_SOLICITACAO, 'abrir_solicitacao')
})

// ---------------------------------------------------------------------------
// Decisão de destino
// ---------------------------------------------------------------------------
test('solicitante abre o detalhe da própria solicitação, sem trocar setor', () => {
  const r = decidirDestino({
    solicitacao: sol(),
    contexto: COMUM,
    idUsuario: 'uid_solicitante',
    setorAtivo: 'setor_a',
  })
  assert.deepEqual(r, {
    ok: true,
    rota: { name: 'solicitacao-detalhe', params: { id: 'sol1' } },
    trocarSetor: null,
  })
})

test('admin no setor ativo abre o detalhe da fila, sem trocar setor', () => {
  const r = decidirDestino({
    solicitacao: sol(),
    contexto: ADMIN,
    idUsuario: 'admin1',
    setorAtivo: 'setor_a',
  })
  assert.deepEqual(r, {
    ok: true,
    rota: { name: 'fila-detalhe', params: { id: 'sol1' } },
    trocarSetor: null,
  })
})

test('admin com setor ativo diferente: troca para o setor do DOCUMENTO e abre a fila', () => {
  const r = decidirDestino({
    solicitacao: sol({ id_setor: 'setor_b' }),
    contexto: ADMIN,
    idUsuario: 'admin1',
    setorAtivo: 'setor_a',
  })
  assert.equal(r.ok, true)
  assert.equal(r.trocarSetor, 'setor_b')
  assert.equal(r.rota.name, 'fila-detalhe')
})

test('admin sem o setor do documento em ids_setor não tem acesso, mesmo que o payload diga outro setor', () => {
  const r = decidirDestino({
    solicitacao: sol({ id_setor: 'setor_c' }),
    contexto: ADMIN,
    idUsuario: 'admin1',
    setorAtivo: 'setor_a',
  })
  assert.deepEqual(r, { ok: false, motivo: 'sem_acesso' })
})

test('sem capability solicitacoes_ver_setor não abre a fila', () => {
  const r = decidirDestino({
    solicitacao: sol(),
    contexto: { ids_setor: ['setor_a'], capabilities: { solicitacoes_ver_setor: false } },
    idUsuario: 'outro',
    setorAtivo: 'setor_a',
  })
  assert.equal(r.ok, false)
})

test('usuário comum que não é o solicitante não abre solicitação alheia', () => {
  const r = decidirDestino({
    solicitacao: sol(),
    contexto: COMUM,
    idUsuario: 'outro_usuario',
    setorAtivo: 'setor_a',
  })
  assert.deepEqual(r, { ok: false, motivo: 'sem_acesso' })
})

test('solicitação inexistente ou id inválido', () => {
  for (const solicitacao of [null, undefined, { id_solicitacao: 'a/b', id_setor: 'setor_a' }]) {
    const r = decidirDestino({
      solicitacao,
      contexto: ADMIN,
      idUsuario: 'admin1',
      setorAtivo: 'setor_a',
    })
    assert.deepEqual(r, { ok: false, motivo: 'inexistente' })
  }
})

test('contexto ausente ou malformado nega acesso sem lançar', () => {
  for (const contexto of [null, undefined, {}, { ids_setor: 'setor_a' }]) {
    const r = decidirDestino({
      solicitacao: sol(),
      contexto,
      idUsuario: 'x',
      setorAtivo: 'setor_a',
    })
    assert.equal(r.ok, false)
  }
})

// ---------------------------------------------------------------------------
// Aplicação do destino: troca de setor antes de navegar, com restauração
// ---------------------------------------------------------------------------
test('troca o setor ANTES de navegar e navega para a rota decidida', async () => {
  const ordem = []
  const decisao = {
    ok: true,
    rota: { name: 'fila-detalhe', params: { id: 'sol1' } },
    trocarSetor: 'setor_b',
  }
  const r = await aplicarDestino(decisao, {
    setorAtivo: 'setor_a',
    definirSetorAtivo: (id) => {
      ordem.push(['setor', id])
      return true
    },
    navegar: async (rota) => {
      ordem.push(['rota', rota.name])
      return true
    },
  })
  assert.deepEqual(r, { ok: true, motivo: '' })
  assert.deepEqual(ordem, [
    ['setor', 'setor_b'],
    ['rota', 'fila-detalhe'],
  ])
})

test('sem troca de setor necessária, só navega', async () => {
  const chamadas = []
  await aplicarDestino(
    { ok: true, rota: { name: 'solicitacao-detalhe', params: { id: 's' } }, trocarSetor: null },
    {
      setorAtivo: 'setor_a',
      definirSetorAtivo: (id) => chamadas.push(id),
      navegar: async () => true,
    },
  )
  assert.deepEqual(chamadas, [])
})

test('se a sessão recusar o setor, não navega', async () => {
  let navegou = false
  const r = await aplicarDestino(
    { ok: true, rota: { name: 'fila-detalhe', params: { id: 's' } }, trocarSetor: 'setor_b' },
    {
      setorAtivo: 'setor_a',
      definirSetorAtivo: () => false,
      navegar: async () => {
        navegou = true
        return true
      },
    },
  )
  assert.deepEqual(r, { ok: false, motivo: 'setor_recusado' })
  assert.equal(navegou, false)
})

test('se a navegação for cancelada (formulário com alterações), restaura o setor anterior', async () => {
  const setores = []
  const r = await aplicarDestino(
    { ok: true, rota: { name: 'fila-detalhe', params: { id: 's' } }, trocarSetor: 'setor_b' },
    {
      setorAtivo: 'setor_a',
      definirSetorAtivo: (id) => {
        setores.push(id)
        return true
      },
      navegar: async () => false,
    },
  )
  assert.deepEqual(r, { ok: false, motivo: 'navegacao_cancelada' })
  assert.deepEqual(setores, ['setor_b', 'setor_a'])
})

test('navegação cancelada sem troca de setor não mexe no setor', async () => {
  const setores = []
  await aplicarDestino(
    { ok: true, rota: { name: 'solicitacao-detalhe', params: { id: 's' } }, trocarSetor: null },
    {
      setorAtivo: 'setor_a',
      definirSetorAtivo: (id) => setores.push(id),
      navegar: async () => false,
    },
  )
  assert.deepEqual(setores, [])
})
