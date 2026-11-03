// Testes do Service Worker do FCM (Spec 25 §4). Rodar: npm run test:unit
// Executa o arquivo REAL public/firebase-messaging-sw.js numa sandbox do Node, com
// self, clients e o SDK simulados. Não depende de browser nem de rede.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import vm from 'node:vm'
import {
  EVENTOS_NOTIFICACAO,
  PARAM_ABRIR_SOLICITACAO,
  TIPO_MENSAGEM_ABRIR,
} from '../../src/servicos/casos_de_uso/destinoNotificacao.js'

const CAMINHO_SW = 'public/firebase-messaging-sw.js'
const CODIGO = readFileSync(CAMINHO_SW, 'utf8')
const ORIGEM = 'https://portal.exemplo.test'

function lerEnv(arquivo) {
  if (!existsSync(arquivo)) {
    return null
  }
  return Object.fromEntries(
    readFileSync(arquivo, 'utf8')
      .split('\n')
      .filter((l) => /^VITE_[A-Z_]+=/.test(l))
      .map((l) => {
        const i = l.indexOf('=')
        return [l.slice(0, i), l.slice(i + 1).trim()]
      }),
  )
}

// Objetos criados dentro da sandbox `vm` têm outro Object.prototype e o deepEqual
// estrito os rejeita; normaliza por JSON antes de comparar.
const plano = (valor) => JSON.parse(JSON.stringify(valor))

// Carrega o SW numa sandbox e devolve os ganchos que ele registrou.
function carregarSw({ janelas = [] } = {}) {
  const r = {
    scripts: [],
    configApp: null,
    ouvintes: {},
    callbackBackground: null,
    notificacoesExibidas: [],
    janelasAbertas: [],
    skipWaiting: 0,
    claim: 0,
  }
  const self = {
    location: { origin: ORIGEM },
    addEventListener: (tipo, fn) => {
      r.ouvintes[tipo] = fn
    },
    skipWaiting: () => {
      r.skipWaiting += 1
    },
    registration: {
      showNotification: async (titulo, opcoes) => {
        r.notificacoesExibidas.push({ titulo, opcoes })
      },
    },
    clients: {
      claim: async () => {
        r.claim += 1
      },
      matchAll: async () => janelas,
      openWindow: async (url) => {
        r.janelasAbertas.push(url)
      },
    },
  }
  const firebase = {
    initializeApp: (config) => {
      r.configApp = config
    },
    messaging: () => ({
      onBackgroundMessage: (fn) => {
        r.callbackBackground = fn
      },
    }),
  }
  vm.runInNewContext(CODIGO, {
    self,
    firebase,
    importScripts: (url) => r.scripts.push(url),
  })
  return r
}

function janelaFalsa(url) {
  const j = { url, mensagens: [], focada: 0 }
  j.postMessage = (m) => j.mensagens.push(m)
  j.focus = async () => {
    j.focada += 1
  }
  return j
}

function eventoClique(dados) {
  const e = {
    fechada: 0,
    promessas: [],
    notification: {
      data: dados,
      close: () => {
        e.fechada += 1
      },
    },
    waitUntil: (p) => e.promessas.push(p),
  }
  return e
}

const PAYLOAD_OK = {
  data: {
    evento: 'criada',
    id_solicitacao: 'sol1',
    tipo: 'avaliacao_exame',
    titulo: 'Nova solicitação',
    corpo: 'Setor: A\nTipo: Avaliação/Exame',
  },
}

// ---------------------------------------------------------------------------
// Arquivo, versão e configuração
// ---------------------------------------------------------------------------
test('o SW existe em public/ (será copiado como está para dist/, servido na raiz)', () => {
  assert.equal(existsSync(CAMINHO_SW), true)
})

test('carrega o SDK compat da MESMA versão de firebase do package-lock', () => {
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'))
  const versao = lock.packages['node_modules/firebase'].version
  const r = carregarSw()
  assert.deepEqual(r.scripts, [
    `https://www.gstatic.com/firebasejs/${versao}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${versao}/firebase-messaging-compat.js`,
  ])
})

test('a configuração do Firebase tem todos os campos e bate com o projeto (.env.example)', () => {
  const config = carregarSw().configApp
  for (const campo of [
    'apiKey',
    'authDomain',
    'projectId',
    'storageBucket',
    'messagingSenderId',
    'appId',
  ]) {
    assert.ok(typeof config[campo] === 'string' && config[campo].length > 0, campo)
  }
  const exemplo = lerEnv('.env.example')
  assert.equal(config.projectId, exemplo.VITE_FIREBASE_PROJECT_ID)
  assert.equal(config.messagingSenderId, exemplo.VITE_FIREBASE_MESSAGING_SENDER_ID)
  assert.equal(config.authDomain, exemplo.VITE_FIREBASE_AUTH_DOMAIN)
  assert.equal(config.storageBucket, exemplo.VITE_FIREBASE_STORAGE_BUCKET)
  assert.ok(config.appId.includes(config.messagingSenderId))
  assert.equal(CODIGO.includes('__'), false, 'placeholder do modelo ficou no arquivo')
})

test('a configuração é idêntica à do .env.prod quando ele existe (evita divergência)', (t) => {
  const prod = lerEnv('.env.prod')
  if (!prod) {
    t.skip('.env.prod ausente neste ambiente')
    return
  }
  const config = plano(carregarSw().configApp)
  assert.deepEqual(config, {
    apiKey: prod.VITE_FIREBASE_API_KEY,
    authDomain: prod.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: prod.VITE_FIREBASE_PROJECT_ID,
    storageBucket: prod.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: prod.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: prod.VITE_FIREBASE_APP_ID,
  })
})

test('não usa o fluxo legado de token nem import ESM', () => {
  assert.equal(
    /getToken|deleteToken|\btoken\b/i.test(CODIGO.replace(/\/\*[\s\S]*?\*\//g, '')),
    false,
  )
  assert.equal(/^\s*import\s/m.test(CODIGO), false)
})

test('constantes do contrato com a página são as mesmas de destinoNotificacao.js', () => {
  assert.ok(CODIGO.includes(`'${TIPO_MENSAGEM_ABRIR}'`))
  assert.ok(CODIGO.includes(`'${PARAM_ABRIR_SOLICITACAO}'`))
  const lista = CODIGO.match(/var EVENTOS = \[([^\]]+)\]/)[1]
    .split(',')
    .map((s) => s.trim().replace(/'/g, ''))
  assert.deepEqual(lista, EVENTOS_NOTIFICACAO)
})

// ---------------------------------------------------------------------------
// Hosting: o SW precisa ser servido na raiz, sem cache agressivo
// ---------------------------------------------------------------------------
test('firebase.json serve o SW com Cache-Control no-cache (atualização imediata)', () => {
  const hosting = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting
  const regra = hosting.headers.find((h) => h.source === '/firebase-messaging-sw.js')
  assert.ok(regra)
  assert.ok(regra.headers.some((h) => h.key === 'Cache-Control' && h.value === 'no-cache'))
  // O Hosting serve arquivos reais antes do rewrite; o rewrite só cobre rotas do SPA.
  assert.equal(hosting.public, 'dist')
  assert.equal(
    hosting.ignore.some((p) => p.includes('firebase-messaging')),
    false,
  )
})

test('build: se dist/ existir, o SW foi copiado byte a byte para a raiz', (t) => {
  const copia = 'dist/firebase-messaging-sw.js'
  if (!existsSync(copia)) {
    t.skip('dist/ ausente (rode npm run build para validar)')
    return
  }
  assert.equal(readFileSync(copia, 'utf8'), CODIGO)
})

// ---------------------------------------------------------------------------
// Ciclo de vida do worker
// ---------------------------------------------------------------------------
test('instala e assume o controle imediatamente', async () => {
  const r = carregarSw()
  r.ouvintes.install()
  assert.equal(r.skipWaiting, 1)
  const promessas = []
  await r.ouvintes.activate({ waitUntil: (p) => promessas.push(p) })
  await Promise.all(promessas)
  assert.equal(r.claim, 1)
})

// ---------------------------------------------------------------------------
// Mensagens em segundo plano
// ---------------------------------------------------------------------------
test('mensagem válida exibe a notificação com título, corpo, tag do evento e id', async () => {
  const r = carregarSw()
  await r.callbackBackground(PAYLOAD_OK)
  assert.equal(r.notificacoesExibidas.length, 1)
  const { titulo, opcoes } = r.notificacoesExibidas[0]
  assert.equal(titulo, 'Nova solicitação')
  assert.equal(opcoes.body, 'Setor: A\nTipo: Avaliação/Exame')
  assert.equal(opcoes.tag, 'criada:sol1') // reentrega substitui, não empilha
  assert.deepEqual(plano(opcoes.data), { id_solicitacao: 'sol1', evento: 'criada' })
})

test('o mesmo conteúdo do foreground: título e corpo vêm do servidor, sem remontar no SW', async () => {
  const r = carregarSw()
  for (const evento of EVENTOS_NOTIFICACAO) {
    await r.callbackBackground({
      data: { ...PAYLOAD_OK.data, evento, titulo: `T-${evento}`, corpo: `C-${evento}` },
    })
  }
  assert.deepEqual(
    r.notificacoesExibidas.map((n) => [n.titulo, n.opcoes.body, n.opcoes.tag]),
    EVENTOS_NOTIFICACAO.map((e) => [`T-${e}`, `C-${e}`, `${e}:sol1`]),
  )
})

test('payloads inválidos ou fora do escopo não exibem nada', async () => {
  const r = carregarSw()
  const invalidos = [
    undefined,
    null,
    {},
    { data: null },
    { data: { ...PAYLOAD_OK.data, evento: 'cancelada' } },
    { data: { ...PAYLOAD_OK.data, evento: 'qualquer' } },
    { data: { ...PAYLOAD_OK.data, id_solicitacao: '../usuarios' } },
    { data: { ...PAYLOAD_OK.data, id_solicitacao: 'a/b' } },
    { data: { ...PAYLOAD_OK.data, id_solicitacao: '' } },
    { data: { ...PAYLOAD_OK.data, titulo: '' } },
    { data: { ...PAYLOAD_OK.data, titulo: 123 } },
  ]
  for (const p of invalidos) {
    await r.callbackBackground(p)
  }
  assert.equal(r.notificacoesExibidas.length, 0)
})

test('corpo ausente ou textos longos são tratados com segurança', async () => {
  const r = carregarSw()
  await r.callbackBackground({ data: { ...PAYLOAD_OK.data, corpo: undefined } })
  await r.callbackBackground({
    data: {
      ...PAYLOAD_OK.data,
      id_solicitacao: 'sol2',
      titulo: 'x'.repeat(500),
      corpo: 'y'.repeat(2000),
    },
  })
  assert.equal(r.notificacoesExibidas[0].opcoes.body, '')
  assert.equal(r.notificacoesExibidas[1].titulo.length, 120)
  assert.equal(r.notificacoesExibidas[1].opcoes.body.length, 400)
})

// ---------------------------------------------------------------------------
// Clique na notificação
// ---------------------------------------------------------------------------
test('clique com o app aberto: foca a janela e pede para abrir a solicitação (sem recarregar)', async () => {
  const aberta = janelaFalsa(`${ORIGEM}/solicitacoes/nova`)
  const r = carregarSw({ janelas: [aberta] })
  const e = eventoClique({ id_solicitacao: 'sol1', evento: 'criada' })
  r.ouvintes.notificationclick(e)
  await Promise.all(e.promessas)
  assert.equal(e.fechada, 1)
  assert.deepEqual(plano(aberta.mensagens), [{ tipo: TIPO_MENSAGEM_ABRIR, id_solicitacao: 'sol1' }])
  assert.equal(aberta.focada, 1)
  assert.deepEqual(r.janelasAbertas, []) // não abre outra janela nem navega a existente
})

test('clique sem janela aberta: abre o app com o id na URL (a página decide o destino)', async () => {
  const r = carregarSw({ janelas: [] })
  const e = eventoClique({ id_solicitacao: 'sol1', evento: 'concluida' })
  r.ouvintes.notificationclick(e)
  await Promise.all(e.promessas)
  assert.deepEqual(r.janelasAbertas, [`/?${PARAM_ABRIR_SOLICITACAO}=sol1`])
})

test('janelas de outra origem são ignoradas', async () => {
  const estranha = janelaFalsa('https://outro-site.test/')
  const r = carregarSw({ janelas: [estranha] })
  const e = eventoClique({ id_solicitacao: 'sol1', evento: 'criada' })
  r.ouvintes.notificationclick(e)
  await Promise.all(e.promessas)
  assert.deepEqual(estranha.mensagens, [])
  assert.equal(r.janelasAbertas.length, 1)
})

test('clique com id inválido ou ausente fecha a notificação e não abre nada', async () => {
  const aberta = janelaFalsa(`${ORIGEM}/`)
  const r = carregarSw({ janelas: [aberta] })
  for (const dados of [
    undefined,
    {},
    { id_solicitacao: '../x' },
    { id_solicitacao: 'a/b' },
    { id_solicitacao: 5 },
  ]) {
    const e = eventoClique(dados)
    r.ouvintes.notificationclick(e)
    await Promise.all(e.promessas)
    assert.equal(e.fechada, 1)
  }
  assert.deepEqual(aberta.mensagens, [])
  assert.deepEqual(r.janelasAbertas, [])
})

test('o SW nunca decide setor nem rota de detalhe: a URL só carrega o id', async () => {
  const r = carregarSw({ janelas: [] })
  const e = eventoClique({ id_solicitacao: 'sol1', evento: 'criada', id_setor: 'setor_x' })
  r.ouvintes.notificationclick(e)
  await Promise.all(e.promessas)
  assert.equal(r.janelasAbertas[0].includes('setor'), false)
  assert.equal(r.janelasAbertas[0].includes('/fila/'), false)
  assert.equal(r.janelasAbertas[0].includes('/solicitacoes/'), false)
})
