// Testes do núcleo de notificações FCM do backend (Spec 25). Rodar: npm run test:unit
// Sem emulador e sem rede: todas as portas (Firestore/Admin SDK) são falsas.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  EVENTO,
  LIMITES,
  ROTULOS_STATUS,
  ROTULOS_TIPO,
  CODIGO_FID_NAO_REGISTRADO,
  calcularIdadeEventoMs,
  chaveEvento,
  classificarCodigoErro,
  classificarEvento,
  descreverTransicao,
  eventoExpirado,
  montarDadosNotificacao,
  montarMensagemFid,
  processarEvento,
  sanitizarCodigoErro,
} from '../../functions/notificacoes.js'
import { criarAdaptadores } from '../../functions/notificacoesAdaptadores.js'

const SOL = {
  id_setor: 'setor_a',
  id_solicitante: 'uid_solicitante',
  tipo: 'avaliacao_exame',
  status: 'em_aberto',
  nome_responsavel: '',
  nome_solicitante: 'Fulano Privado',
  nome_beneficiario: 'Beltrano Privado',
  descricao: 'Descricao privada',
  conclusao: '',
}

// ---------------------------------------------------------------------------
// Fábrica de portas falsas com contadores de leitura/escrita.
// ---------------------------------------------------------------------------
function criarDeps({
  admins = [],
  fidsPorUid = {},
  nomeSetor = 'Setor A',
  respostaEnvio = () => ({ ok: true }),
  falhaListarAdmins = false,
  falhaListarFids = false,
} = {}) {
  const c = {
    consultasAdmins: 0,
    docsAdminsLidos: 0,
    consultasFids: [],
    docsFidsLidos: 0,
    leiturasSetor: 0,
    lotes: [],
    mensagensEnviadas: [],
    remocoes: [],
    esperas: [],
    logs: [],
    escritas: 0,
  }
  let relogio = 1000
  const deps = {
    async listarAdminsElegiveis() {
      c.consultasAdmins += 1
      if (falhaListarAdmins) {
        throw new Error('firestore indisponivel')
      }
      c.docsAdminsLidos += admins.length
      return { uids: admins, truncado: false }
    },
    async listarFids(uid) {
      c.consultasFids.push(uid)
      if (falhaListarFids) {
        throw new Error('firestore indisponivel')
      }
      const fids = fidsPorUid[uid] || []
      c.docsFidsLidos += fids.length
      return { fids, truncado: false }
    },
    async obterNomeSetor() {
      c.leiturasSetor += 1
      return nomeSetor
    },
    async enviarLote(mensagens) {
      c.lotes.push(mensagens.length)
      c.mensagensEnviadas.push(...mensagens)
      return mensagens.map((m, i) =>
        respostaEnvio(m, c.mensagensEnviadas.length - mensagens.length + i),
      )
    },
    async removerFid(uid, fid) {
      c.escritas += 1
      c.remocoes.push([uid, fid])
    },
    async esperar(ms) {
      c.esperas.push(ms)
    },
    agora() {
      relogio += 10
      return relogio
    },
    log(nivel, mensagem, campos) {
      c.logs.push({ nivel, mensagem, campos })
    },
  }
  return { deps, c }
}

function entrada(extra = {}) {
  return {
    evento: EVENTO.ASSUMIDA,
    idSolicitacao: 'sol123',
    solicitacao: { ...SOL, status: 'em_andamento', nome_responsavel: 'Maria Responsavel' },
    transicao: 'em_aberto>em_andamento',
    idEventoFunction: 'evt-1',
    idadeMs: 0,
    ...extra,
  }
}

// ---------------------------------------------------------------------------
// Matriz de eventos (Spec 25 §6)
// ---------------------------------------------------------------------------
test('criação em em_aberto gera o evento criada', () => {
  assert.equal(
    classificarEvento({ tipo: 'criacao', antes: null, depois: { ...SOL, status: 'em_aberto' } }),
    EVENTO.CRIADA,
  )
})

test('criação fora de em_aberto ou sem documento não notifica', () => {
  assert.equal(
    classificarEvento({ tipo: 'criacao', antes: null, depois: { status: 'concluida' } }),
    null,
  )
  assert.equal(classificarEvento({ tipo: 'criacao', antes: null, depois: null }), null)
})

test('em_aberto -> em_andamento gera assumida e em_andamento -> concluida gera concluida', () => {
  assert.equal(
    classificarEvento({
      tipo: 'atualizacao',
      antes: { status: 'em_aberto' },
      depois: { status: 'em_andamento' },
    }),
    EVENTO.ASSUMIDA,
  )
  assert.equal(
    classificarEvento({
      tipo: 'atualizacao',
      antes: { status: 'em_andamento' },
      depois: { status: 'concluida' },
    }),
    EVENTO.CONCLUIDA,
  )
})

test('atualizações sem transição aprovada não geram evento (edição, conclusao, anexo, técnica)', () => {
  const casos = [
    // edição de descrição/tipo em aberto
    [
      { status: 'em_aberto', descricao: 'a' },
      { status: 'em_aberto', descricao: 'b' },
    ],
    // conclusao alterada antes de concluir (matriz §6: não enviar)
    [
      { status: 'em_andamento', conclusao: '' },
      { status: 'em_andamento', conclusao: 'texto' },
    ],
    // anexo final
    [
      { status: 'em_andamento', id_nuvem: '' },
      { status: 'em_andamento', id_nuvem: 'x.pdf' },
    ],
    // escrita técnica sem mudança
    [{ status: 'concluida' }, { status: 'concluida', data_atualizacao: 2 }],
    // cancelamento (fora do escopo, qualquer autor)
    [{ status: 'em_aberto' }, { status: 'cancelada' }],
    [{ status: 'em_andamento' }, { status: 'cancelada' }],
    // transições inválidas ou invertidas
    [{ status: 'em_aberto' }, { status: 'concluida' }],
    [{ status: 'em_andamento' }, { status: 'em_aberto' }],
    [{ status: 'concluida' }, { status: 'em_andamento' }],
  ]
  for (const [antes, depois] of casos) {
    assert.equal(classificarEvento({ tipo: 'atualizacao', antes, depois }), null)
  }
})

test('atualização sem before/after ou tipo desconhecido não gera evento', () => {
  assert.equal(
    classificarEvento({ tipo: 'atualizacao', antes: null, depois: { status: 'em_andamento' } }),
    null,
  )
  assert.equal(
    classificarEvento({ tipo: 'atualizacao', antes: { status: 'em_aberto' }, depois: null }),
    null,
  )
  assert.equal(classificarEvento({ tipo: 'exclusao', antes: {}, depois: {} }), null)
})

test('chave do evento e descrição da transição são estáveis', () => {
  assert.equal(chaveEvento('criada', 'abc'), 'criada:abc')
  assert.equal(
    descreverTransicao({ status: 'em_aberto' }, { status: 'em_andamento' }),
    'em_aberto>em_andamento',
  )
  assert.equal(descreverTransicao(null, { status: 'em_aberto' }), 'inexistente>em_aberto')
})

// ---------------------------------------------------------------------------
// Idade do evento: limita o retry do runtime (Spec 25 §5.3, janela J5)
// ---------------------------------------------------------------------------
test('idade do evento vem do horário do CloudEvent; sem horário válido vale como novo', () => {
  const agora = Date.parse('2026-10-30T12:00:00.000Z')
  assert.equal(calcularIdadeEventoMs('2026-10-30T11:59:00.000Z', agora), 60_000)
  assert.equal(calcularIdadeEventoMs(undefined, agora), 0)
  assert.equal(calcularIdadeEventoMs('lixo', agora), 0)
  assert.equal(calcularIdadeEventoMs(null, agora), 0)
})

test('evento expira só acima de 30 minutos, o que encerra qualquer reentrega', () => {
  assert.equal(eventoExpirado(0), false)
  assert.equal(eventoExpirado(LIMITES.IDADE_MAXIMA_EVENTO_MS), false)
  assert.equal(eventoExpirado(LIMITES.IDADE_MAXIMA_EVENTO_MS + 1), true)
  assert.equal(LIMITES.IDADE_MAXIMA_EVENTO_MS, 30 * 60 * 1000)
})

test('cada reentrega gasta, no máximo, as mesmas leituras: o custo de retry é limitado pela idade', async () => {
  const fids = Array.from({ length: 6 }, (_, i) => `f${i}`)
  const { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: fids },
    respostaEnvio: () => ({ ok: false, codigo: 'messaging/server-unavailable' }),
  })
  const tentativas = 8 // máximo de reentregas em 30 min com espera de 10 s a 600 s
  for (let i = 0; i < tentativas; i += 1) {
    await processarEvento(entrada(), deps)
  }
  assert.equal(c.docsFidsLidos, tentativas * fids.length)
  // Depois da janela, nenhuma leitura nem envio.
  const antesLeituras = c.docsFidsLidos
  const antesLotes = c.lotes.length
  await processarEvento(entrada({ idadeMs: LIMITES.IDADE_MAXIMA_EVENTO_MS + 1 }), deps)
  assert.equal(c.docsFidsLidos, antesLeituras)
  assert.equal(c.lotes.length, antesLotes)
})

// ---------------------------------------------------------------------------
// Conteúdo e payload (Spec 25 §7)
// ---------------------------------------------------------------------------
test('payload da criada: título, setor e tipo; só strings', () => {
  const dados = montarDadosNotificacao({
    evento: EVENTO.CRIADA,
    idSolicitacao: 'sol1',
    solicitacao: SOL,
    nomeSetor: 'Cachoeira',
  })
  assert.deepEqual(dados, {
    evento: 'criada',
    id_solicitacao: 'sol1',
    tipo: 'avaliacao_exame',
    titulo: 'Nova solicitação',
    corpo: 'Setor: Cachoeira\nTipo: Avaliação/Exame',
  })
  assert.ok(Object.values(dados).every((v) => typeof v === 'string'))
})

test('payload da criada cai para o id do setor quando o nome não existe', () => {
  const dados = montarDadosNotificacao({
    evento: EVENTO.CRIADA,
    idSolicitacao: 's',
    solicitacao: SOL,
    nomeSetor: null,
  })
  assert.match(dados.corpo, /Setor: setor_a/)
})

test('payload de assumida e concluida: tipo, responsável e status', () => {
  const base = { ...SOL, nome_responsavel: 'Maria' }
  const assumida = montarDadosNotificacao({
    evento: EVENTO.ASSUMIDA,
    idSolicitacao: 's',
    solicitacao: { ...base, status: 'em_andamento' },
  })
  assert.equal(assumida.titulo, 'Solicitação em andamento')
  assert.equal(assumida.corpo, 'Tipo: Avaliação/Exame\nResponsável: Maria\nStatus: Em andamento')

  const concluida = montarDadosNotificacao({
    evento: EVENTO.CONCLUIDA,
    idSolicitacao: 's',
    solicitacao: { ...base, status: 'concluida' },
  })
  assert.equal(concluida.titulo, 'Solicitação concluída')
  assert.equal(concluida.corpo, 'Tipo: Avaliação/Exame\nResponsável: Maria\nStatus: Concluída')
})

test('payload não carrega descrição, conclusão, nomes de solicitante/beneficiário nem id_setor', () => {
  const dados = montarDadosNotificacao({
    evento: EVENTO.CONCLUIDA,
    idSolicitacao: 's',
    solicitacao: {
      ...SOL,
      status: 'concluida',
      nome_responsavel: 'Maria',
      conclusao: 'Resposta privada',
    },
  })
  const texto = JSON.stringify(dados)
  for (const proibido of [
    'Fulano Privado',
    'Beltrano Privado',
    'Descricao privada',
    'Resposta privada',
    'setor_a',
  ]) {
    assert.equal(texto.includes(proibido), false, proibido)
  }
  assert.deepEqual(Object.keys(dados).sort(), [
    'corpo',
    'evento',
    'id_solicitacao',
    'tipo',
    'titulo',
  ])
})

test('texto longo do responsável é truncado', () => {
  const dados = montarDadosNotificacao({
    evento: EVENTO.ASSUMIDA,
    idSolicitacao: 's',
    solicitacao: { ...SOL, status: 'em_andamento', nome_responsavel: 'x'.repeat(500) },
  })
  const linha = dados.corpo.split('\n').find((l) => l.startsWith('Responsável: '))
  assert.equal(linha.length, 'Responsável: '.length + LIMITES.TAMANHO_MAXIMO_TEXTO)
})

test('mensagem FCM usa o alvo fid (nunca token) e dados idênticos em reentrega', () => {
  const dados = montarDadosNotificacao({
    evento: EVENTO.CRIADA,
    idSolicitacao: 's',
    solicitacao: SOL,
    nomeSetor: 'X',
  })
  const m1 = montarMensagemFid('FID1', dados)
  const m2 = montarMensagemFid('FID1', dados)
  assert.equal(m1.fid, 'FID1')
  assert.equal('token' in m1, false)
  assert.deepEqual(m1, m2) // mesma chave evento:id => mesma tag no cliente
})

test('rótulos de tipo e status espelham src/servicos/casos_de_uso/solicitacoes.js', () => {
  const fonte = readFileSync('src/servicos/casos_de_uso/solicitacoes.js', 'utf8')
  const tipos = [...fonte.matchAll(/valor: '([a-z_]+)', rotulo: '([^']+)'/g)]
  assert.ok(tipos.length >= 6)
  for (const [, valor, rotulo] of tipos) {
    assert.equal(ROTULOS_TIPO[valor], rotulo, valor)
  }
  assert.equal(Object.keys(ROTULOS_TIPO).length, tipos.length)

  const status = [...fonte.matchAll(/\[STATUS\.[A-Z_]+\]: '([^']+)'/g)].map((m) => m[1])
  assert.deepEqual(Object.values(ROTULOS_STATUS), status)
})

// ---------------------------------------------------------------------------
// Códigos de erro
// ---------------------------------------------------------------------------
test('classificação de erros do Admin SDK', () => {
  assert.equal(classificarCodigoErro(CODIGO_FID_NAO_REGISTRADO), 'fid_invalido')
  for (const c of [
    'messaging/invalid-argument',
    'messaging/authentication-error',
    'messaging/third-party-auth-error',
    'messaging/mismatched-credential',
    'messaging/payload-size-limit-exceeded',
  ]) {
    assert.equal(classificarCodigoErro(c), 'permanente', c)
  }
  for (const c of [
    'messaging/server-unavailable',
    'messaging/internal-error',
    'messaging/message-rate-exceeded',
    'messaging/device-message-rate-exceeded',
    'messaging/unknown-error',
    undefined,
    'app/network-error',
  ]) {
    assert.equal(classificarCodigoErro(c), 'transitorio', String(c))
  }
})

test('código de erro desconhecido ou com conteúdo livre é sanitizado nos logs', () => {
  assert.equal(sanitizarCodigoErro('messaging/internal-error'), 'messaging/internal-error')
  assert.equal(sanitizarCodigoErro('falha no fid ABC123 do usuario x@y.com'), 'desconhecido')
  assert.equal(sanitizarCodigoErro(undefined), 'desconhecido')
  assert.equal(sanitizarCodigoErro(42), 'desconhecido')
})

// ---------------------------------------------------------------------------
// processarEvento: destinatários e envio
// ---------------------------------------------------------------------------
test('criada envia aos FIDs dos admins elegíveis do setor', async () => {
  const { deps, c } = criarDeps({
    admins: ['adm1', 'adm2'],
    fidsPorUid: { adm1: ['f1', 'f2'], adm2: ['f3'] },
  })
  const r = await processarEvento(
    entrada({ evento: EVENTO.CRIADA, solicitacao: SOL, transicao: 'inexistente>em_aberto' }),
    deps,
  )
  assert.equal(r.resultado, 'enviado')
  assert.equal(r.repetir, false)
  assert.deepEqual(c.mensagensEnviadas.map((m) => m.fid).sort(), ['f1', 'f2', 'f3'])
  assert.ok(c.mensagensEnviadas.every((m) => m.data.titulo === 'Nova solicitação'))
  assert.equal(c.mensagensEnviadas[0].data.corpo.startsWith('Setor: Setor A'), true)
})

test('assumida e concluida enviam só aos FIDs do solicitante, sem consultar admins nem setor', async () => {
  for (const evento of [EVENTO.ASSUMIDA, EVENTO.CONCLUIDA]) {
    const { deps, c } = criarDeps({
      admins: ['nao_deve_ler'],
      fidsPorUid: { uid_solicitante: ['f1', 'f2'], nao_deve_ler: ['f9'] },
    })
    const r = await processarEvento(entrada({ evento }), deps)
    assert.equal(r.resultado, 'enviado')
    assert.equal(c.consultasAdmins, 0)
    assert.equal(c.leiturasSetor, 0)
    assert.deepEqual(c.consultasFids, ['uid_solicitante'])
    assert.deepEqual(c.mensagensEnviadas.map((m) => m.fid).sort(), ['f1', 'f2'])
  }
})

test('UIDs e FIDs duplicados são deduplicados: cada UID é consultado uma vez e cada FID recebe uma vez', async () => {
  const { deps, c } = criarDeps({
    admins: ['adm1', 'adm1', 'adm2'],
    fidsPorUid: { adm1: ['f1', 'f2'], adm2: ['f2', 'f3'] }, // f2 compartilhado
  })
  await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
  assert.deepEqual(c.consultasFids.sort(), ['adm1', 'adm2'])
  assert.deepEqual(c.mensagensEnviadas.map((m) => m.fid).sort(), ['f1', 'f2', 'f3'])
})

test('sem destinatários, sem FIDs e evento antigo viram ignorado sem enviar', async () => {
  let { deps, c } = criarDeps({ admins: [] })
  let r = await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
  assert.deepEqual([r.resultado, r.motivo, c.lotes.length], ['ignorado', 'sem_destinatarios', 0])
  ;({ deps, c } = criarDeps({ fidsPorUid: {} }))
  r = await processarEvento(entrada(), deps)
  assert.deepEqual([r.resultado, r.motivo, c.lotes.length], ['ignorado', 'sem_fids', 0])
  ;({ deps, c } = criarDeps({ fidsPorUid: { uid_solicitante: ['f1'] } }))
  r = await processarEvento(entrada({ idadeMs: LIMITES.IDADE_MAXIMA_EVENTO_MS + 1 }), deps)
  assert.deepEqual(
    [r.resultado, r.motivo, c.lotes.length, c.docsFidsLidos],
    ['ignorado', 'evento_antigo', 0, 0],
  )
})

test('evento exatamente na idade máxima ainda é processado', async () => {
  const { deps, c } = criarDeps({ fidsPorUid: { uid_solicitante: ['f1'] } })
  const r = await processarEvento(entrada({ idadeMs: LIMITES.IDADE_MAXIMA_EVENTO_MS }), deps)
  assert.equal(r.resultado, 'enviado')
  assert.equal(c.lotes.length, 1)
})

test('envio em lotes de no máximo 500 mensagens', async () => {
  const fids = Array.from({ length: 1201 }, (_, i) => `fid${i}`)
  const { deps, c } = criarDeps({ fidsPorUid: { uid_solicitante: fids } })
  const r = await processarEvento(entrada(), deps)
  assert.deepEqual(c.lotes, [500, 500, 201])
  assert.equal(r.envios_ok, 1201)
})

// ---------------------------------------------------------------------------
// Limpeza de FIDs inválidos
// ---------------------------------------------------------------------------
test('FID não registrado remove só o documento correspondente e não conta como falha', async () => {
  const { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: ['bom', 'morto'] },
    respostaEnvio: (m) =>
      m.fid === 'morto' ? { ok: false, codigo: CODIGO_FID_NAO_REGISTRADO } : { ok: true },
  })
  const r = await processarEvento(entrada(), deps)
  assert.deepEqual(c.remocoes, [['uid_solicitante', 'morto']])
  assert.equal(r.resultado, 'enviado')
  assert.equal(r.repetir, false)
  assert.equal(r.fids_removidos, 1)
  assert.equal(r.envios_falha, 0)
  assert.equal(r.escritas, 1)
  assert.equal(c.lotes.length, 1) // FID removido não é reenviado
})

test('FID compartilhado e inválido é removido de todos os usuários que o possuem', async () => {
  const { deps, c } = criarDeps({
    admins: ['adm1', 'adm2'],
    fidsPorUid: { adm1: ['comum'], adm2: ['comum'] },
    respostaEnvio: () => ({ ok: false, codigo: CODIGO_FID_NAO_REGISTRADO }),
  })
  const r = await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
  assert.deepEqual(c.remocoes.sort(), [
    ['adm1', 'comum'],
    ['adm2', 'comum'],
  ])
  assert.equal(r.resultado, 'ignorado')
  assert.equal(r.motivo, 'fids_removidos')
  assert.equal(r.repetir, false)
})

test('falha ao remover FID não interrompe o processamento nem pede retry', async () => {
  const { deps } = criarDeps({
    fidsPorUid: { uid_solicitante: ['morto', 'bom'] },
    respostaEnvio: (m) =>
      m.fid === 'morto' ? { ok: false, codigo: CODIGO_FID_NAO_REGISTRADO } : { ok: true },
  })
  deps.removerFid = async () => {
    throw new Error('permission-denied')
  }
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.repetir, false)
  assert.equal(r.envios_ok, 1)
  assert.equal(r.fids_removidos, 0)
})

// ---------------------------------------------------------------------------
// Retry, erros permanentes e falha parcial
// ---------------------------------------------------------------------------
test('falha transitória é tentada de novo na mesma invocação e se recupera', async () => {
  let chamadas = 0
  const { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: ['f1'] },
    respostaEnvio: () => {
      chamadas += 1
      return chamadas === 1 ? { ok: false, codigo: 'messaging/server-unavailable' } : { ok: true }
    },
  })
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.resultado, 'enviado')
  assert.equal(r.repetir, false)
  assert.equal(r.tentativas_envio, 2)
  assert.deepEqual(c.esperas, [LIMITES.ESPERA_BASE_MS])
})

test('falha transitória persistente esgota as tentativas, pede retry e usa espera exponencial', async () => {
  const { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: ['f1'] },
    respostaEnvio: () => ({ ok: false, codigo: 'messaging/internal-error' }),
  })
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.resultado, 'falha')
  assert.equal(r.repetir, true)
  assert.equal(r.motivo, 'falha_transitoria')
  assert.equal(r.tentativas_envio, 1 + LIMITES.TENTATIVAS_EXTRAS_TRANSITORIAS)
  assert.deepEqual(c.esperas, [500, 1000])
  assert.equal(r.envios_falha, 1)
})

test('erro permanente encerra sem retry e sem tentativas extras', async () => {
  const { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: ['f1'] },
    respostaEnvio: () => ({ ok: false, codigo: 'messaging/invalid-argument' }),
  })
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.resultado, 'falha')
  assert.equal(r.repetir, false)
  assert.equal(r.motivo, 'falha_permanente')
  assert.equal(c.lotes.length, 1)
  assert.equal(c.esperas.length, 0)
})

test('falha parcial do fan-out: reenvia só os que falharam, nunca os que já receberam', async () => {
  const falhasRestantes = { f2: 1, f4: 2 } // f2 falha 1x, f4 falha 2x, depois ok
  const { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: ['f1', 'f2', 'f3', 'f4'] },
    respostaEnvio: (m) => {
      if (falhasRestantes[m.fid] > 0) {
        falhasRestantes[m.fid] -= 1
        return { ok: false, codigo: 'messaging/message-rate-exceeded' }
      }
      return { ok: true }
    },
  })
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.resultado, 'enviado')
  assert.equal(r.envios_ok, 4)
  const porFid = {}
  for (const m of c.mensagensEnviadas) {
    porFid[m.fid] = (porFid[m.fid] || 0) + 1
  }
  assert.deepEqual(porFid, { f1: 1, f2: 2, f3: 1, f4: 3 })
})

test('falha parcial persistente: pede retry e registra quantos já foram enviados', async () => {
  const { deps } = criarDeps({
    fidsPorUid: { uid_solicitante: ['ok1', 'ok2', 'ruim'] },
    respostaEnvio: (m) =>
      m.fid === 'ruim' ? { ok: false, codigo: 'messaging/server-unavailable' } : { ok: true },
  })
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.repetir, true)
  assert.equal(r.envios_ok, 2)
  assert.equal(r.envios_falha, 1)
})

test('exceção em todo o lote (ex.: rede) é tratada como transitória e sanitizada', async () => {
  const { deps } = criarDeps({ fidsPorUid: { uid_solicitante: ['f1'] } })
  deps.enviarLote = async () => {
    const e = new Error('ECONNRESET para fid f1')
    e.code = 'app/network-error'
    throw e
  }
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.repetir, true)
  assert.deepEqual(Object.keys(r.codigos_erro), ['app/network-error'])
})

test('falha de leitura de destinatários ou de FIDs pede retry sem enviar nada', async () => {
  let { deps, c } = criarDeps({ falhaListarAdmins: true })
  let r = await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
  assert.deepEqual(
    [r.resultado, r.repetir, r.motivo, c.lotes.length],
    ['falha', true, 'leitura_destinatarios', 0],
  )
  ;({ deps, c } = criarDeps({ falhaListarFids: true }))
  r = await processarEvento(entrada(), deps)
  assert.deepEqual(
    [r.resultado, r.repetir, r.motivo, c.lotes.length],
    ['falha', true, 'leitura_fids', 0],
  )
})

test('falha ao ler o nome do setor não bloqueia o envio (usa o id)', async () => {
  const { deps, c } = criarDeps({ admins: ['adm1'], fidsPorUid: { adm1: ['f1'] } })
  deps.obterNomeSetor = async () => {
    throw new Error('x')
  }
  const r = await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
  assert.equal(r.resultado, 'enviado')
  assert.match(c.mensagensEnviadas[0].data.corpo, /Setor: setor_a/)
})

test('truncamento de limites é registrado e o envio continua', async () => {
  const { deps } = criarDeps({ fidsPorUid: { uid_solicitante: ['f1'] } })
  deps.listarFids = async () => ({ fids: ['f1'], truncado: true })
  const r = await processarEvento(entrada(), deps)
  assert.equal(r.truncado, true)
  assert.equal(r.resultado, 'enviado')
})

// ---------------------------------------------------------------------------
// Idempotência e reentrega (comportamento aprovado: priorizar não perder push)
// ---------------------------------------------------------------------------
test('evento duplicado reenvia o mesmo conteúdo com a mesma chave, sem criar escrita nem estado', async () => {
  const cenario = { admins: ['adm1'], fidsPorUid: { adm1: ['f1'] } }
  const a = criarDeps(cenario)
  const b = criarDeps(cenario)
  const e = entrada({ evento: EVENTO.CRIADA, solicitacao: SOL })
  await processarEvento(e, a.deps)
  await processarEvento(e, b.deps) // reentrega do mesmo evento
  assert.deepEqual(a.c.mensagensEnviadas, b.c.mensagensEnviadas)
  assert.equal(a.c.escritas + b.c.escritas, 0)
  const d = a.c.mensagensEnviadas[0].data
  assert.equal(chaveEvento(d.evento, d.id_solicitacao), 'criada:sol123')
})

test('retomada após falha: a reentrega recompõe todos os envios (sem perda)', async () => {
  const cenario = { fidsPorUid: { uid_solicitante: ['f1', 'f2'] } }
  const primeira = criarDeps({
    ...cenario,
    respostaEnvio: (m) =>
      m.fid === 'f2' ? { ok: false, codigo: 'messaging/server-unavailable' } : { ok: true },
  })
  const r1 = await processarEvento(entrada(), primeira.deps)
  assert.equal(r1.repetir, true)

  const segunda = criarDeps(cenario) // o runtime reentrega e o serviço já voltou
  const r2 = await processarEvento(entrada(), segunda.deps)
  assert.equal(r2.resultado, 'enviado')
  assert.deepEqual(segunda.c.mensagensEnviadas.map((m) => m.fid).sort(), ['f1', 'f2'])
})

// ---------------------------------------------------------------------------
// Ausência de recursão e de escrita fora do FID
// ---------------------------------------------------------------------------
test('as portas não oferecem escrita em solicitacoes; a única escrita é remover FID', async () => {
  const { deps } = criarDeps({ fidsPorUid: { uid_solicitante: ['f1'] } })
  const escritasPossiveis = Object.keys(deps).filter((k) =>
    /^(remover|gravar|atualizar|escrever|criar|deletar|excluir|salvar)/i.test(k),
  )
  assert.deepEqual(escritasPossiveis, ['removerFid'])
})

// ---------------------------------------------------------------------------
// Logs estruturados
// ---------------------------------------------------------------------------
test('emite um único log agregado por evento, com campos estáveis', async () => {
  const { deps, c } = criarDeps({
    admins: ['adm1', 'adm2'],
    fidsPorUid: { adm1: ['f1', 'f2'], adm2: ['f3'] },
  })
  await processarEvento(
    entrada({ evento: EVENTO.CRIADA, solicitacao: SOL, transicao: 'inexistente>em_aberto' }),
    deps,
  )
  assert.equal(c.logs.length, 1) // sem log por destinatário
  const { nivel, mensagem, campos } = c.logs[0]
  assert.equal(nivel, 'info')
  assert.equal(mensagem, 'notificacaoSolicitacao')
  assert.deepEqual(Object.keys(campos).sort(), [
    'codigos_erro',
    'destinatarios',
    'docs_destinatario_lidos',
    'duracao_ms',
    'envios_falha',
    'envios_ok',
    'escritas',
    'evento',
    'fids_lidos',
    'fids_removidos',
    'fids_unicos',
    'id_evento_function',
    'id_solicitacao',
    'motivo',
    'repetir',
    'resultado',
    'tentativas_envio',
    'transicao',
    'truncado',
  ])
  assert.equal(campos.destinatarios, 2)
  assert.equal(campos.docs_destinatario_lidos, 2)
  assert.equal(campos.fids_lidos, 3)
  assert.equal(campos.envios_ok, 3)
  assert.equal(campos.resultado, 'enviado')
  assert.ok(campos.duracao_ms > 0)
})

test('logs não contêm FIDs, UIDs, nomes, e-mails, conteúdo da solicitação nem payload', async () => {
  const segredos = {
    fid: 'FID_SECRETO_ABC123',
    uid: 'UID_SECRETO_XYZ',
    responsavel: 'Maria Responsavel Secreta',
  }
  const cenarios = [
    // sucesso
    { respostaEnvio: () => ({ ok: true }) },
    // fid inválido
    { respostaEnvio: () => ({ ok: false, codigo: CODIGO_FID_NAO_REGISTRADO }) },
    // erro com código contendo dados livres
    { respostaEnvio: () => ({ ok: false, codigo: `erro do ${segredos.fid} de ${segredos.uid}` }) },
    // permanente
    { respostaEnvio: () => ({ ok: false, codigo: 'messaging/invalid-argument' }) },
  ]
  for (const cenario of cenarios) {
    const { deps, c } = criarDeps({
      ...cenario,
      fidsPorUid: { [segredos.uid]: [segredos.fid] },
    })
    await processarEvento(
      entrada({
        solicitacao: {
          ...SOL,
          status: 'em_andamento',
          id_solicitante: segredos.uid,
          nome_responsavel: segredos.responsavel,
        },
      }),
      deps,
    )
    const serializado = JSON.stringify(c.logs)
    for (const proibido of [
      segredos.fid,
      segredos.uid,
      segredos.responsavel,
      'Fulano Privado',
      'Beltrano Privado',
      'Descricao privada',
      '@',
      'Nova solicitação',
      'Tipo:',
    ]) {
      assert.equal(serializado.includes(proibido), false, `vazou: ${proibido}`)
    }
  }
})

test('falha vira log nível error; ignorado e enviado, info', async () => {
  let { deps, c } = criarDeps({
    fidsPorUid: { uid_solicitante: ['f1'] },
    respostaEnvio: () => ({ ok: false, codigo: 'messaging/internal-error' }),
  })
  await processarEvento(entrada(), deps)
  assert.equal(c.logs[0].nivel, 'error')
  assert.equal(c.logs[0].campos.repetir, true)
  ;({ deps, c } = criarDeps({ fidsPorUid: {} }))
  await processarEvento(entrada(), deps)
  assert.equal(c.logs[0].nivel, 'info')
})

// ---------------------------------------------------------------------------
// Escala linear de leituras/escritas (instrumentado; Spec 25 §5.2 e §9)
// ---------------------------------------------------------------------------
function cenarioEscala(qtdAdmins, fidsPorAdmin) {
  const admins = Array.from({ length: qtdAdmins }, (_, i) => `adm${i}`)
  const fidsPorUid = {}
  admins.forEach((uid) => {
    fidsPorUid[uid] = Array.from({ length: fidsPorAdmin }, (_, j) => `${uid}_fid${j}`)
  })
  return { admins, fidsPorUid }
}

test('criada: leituras = A + 1 (setor) + F, com 1 consulta de admins e A consultas de FIDs', async () => {
  const medidas = []
  for (const A of [3, 30, 300]) {
    const { deps, c } = criarDeps(cenarioEscala(A, 2))
    const r = await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
    const F = A * 2
    const leituras = c.docsAdminsLidos + c.leiturasSetor + c.docsFidsLidos
    assert.equal(leituras, A + 1 + F)
    assert.equal(c.consultasAdmins, 1)
    assert.equal(c.consultasFids.length, A) // nenhuma consulta repetida por UID
    assert.equal(new Set(c.consultasFids).size, A)
    assert.equal(c.leiturasSetor, 1)
    assert.equal(c.escritas, 0)
    assert.equal(r.docs_destinatario_lidos, A)
    assert.equal(r.fids_lidos, F)
    assert.equal(r.envios_ok, F)
    medidas.push({ A, leituras, mensagens: c.mensagensEnviadas.length })
  }
  // Crescimento linear: 10x os admins => ~10x as leituras (sem multiplicação).
  assert.ok(medidas[1].leituras / medidas[0].leituras <= 10)
  assert.ok(medidas[2].leituras / medidas[1].leituras <= 10)
  assert.equal(medidas[2].leituras, 3 * 300 + 1)
})

test('assumida/concluida: leituras = F do solicitante, independente de quantos admins existam', async () => {
  for (const F of [1, 10, 20]) {
    const { deps, c } = criarDeps({
      admins: Array.from({ length: 300 }, (_, i) => `adm${i}`), // não podem ser lidos
      fidsPorUid: { uid_solicitante: Array.from({ length: F }, (_, i) => `f${i}`) },
    })
    await processarEvento(entrada({ evento: EVENTO.CONCLUIDA }), deps)
    assert.equal(c.docsAdminsLidos, 0)
    assert.equal(c.leiturasSetor, 0)
    assert.equal(c.docsFidsLidos, F)
    assert.equal(c.consultasFids.length, 1)
  }
})

test('escritas = R (FIDs removidos), sem multiplicar por reentrada interna', async () => {
  for (const R of [0, 1, 25]) {
    const fids = Array.from({ length: 30 }, (_, i) => `f${i}`)
    const mortos = new Set(fids.slice(0, R))
    const { deps, c } = criarDeps({
      fidsPorUid: { uid_solicitante: fids },
      respostaEnvio: (m) =>
        mortos.has(m.fid) ? { ok: false, codigo: CODIGO_FID_NAO_REGISTRADO } : { ok: true },
    })
    const r = await processarEvento(entrada(), deps)
    assert.equal(c.escritas, R)
    assert.equal(r.fids_removidos, R)
    assert.equal(c.consultasFids.length, 1)
  }
})

test('leitura de FIDs respeita a concorrência máxima', async () => {
  const admins = Array.from({ length: 60 }, (_, i) => `adm${i}`)
  const { deps } = criarDeps({ admins, fidsPorUid: {} })
  let emVoo = 0
  let pico = 0
  deps.listarFids = async () => {
    emVoo += 1
    pico = Math.max(pico, emVoo)
    await new Promise((r) => setImmediate(r))
    emVoo -= 1
    return { fids: [], truncado: false }
  }
  await processarEvento(entrada({ evento: EVENTO.CRIADA, solicitacao: SOL }), deps)
  assert.ok(pico <= LIMITES.CONCORRENCIA_LEITURA_FIDS, `pico=${pico}`)
  assert.ok(pico > 1)
})

// ---------------------------------------------------------------------------
// Adaptadores: restrições das consultas (sem varredura global)
// ---------------------------------------------------------------------------
function criarDbFalso(documentos = {}) {
  const operacoes = []
  function consulta(caminho, filtros = []) {
    const q = {
      where: (campo, op, valor) => consulta(caminho, [...filtros, [campo, op, valor]]),
      orderBy: (campo, dir) => {
        operacoes.push(['orderBy', caminho, campo, dir])
        return consulta(caminho, filtros)
      },
      select: () => consulta(caminho, filtros),
      limit: (n) => {
        operacoes.push(['limit', caminho, n])
        return consulta(caminho, filtros)
      },
      get: async () => {
        operacoes.push(['query', caminho, filtros])
        return { docs: (documentos[caminho] || []).map((id) => ({ id })) }
      },
    }
    return q
  }
  const db = {
    collection: (nome) => ({
      ...consulta(nome),
      doc: (id) => ({
        collection: (sub) => ({
          ...consulta(`${nome}/${id}/${sub}`),
          doc: (idSub) => ({
            delete: async () => operacoes.push(['delete', `${nome}/${id}/${sub}/${idSub}`]),
          }),
        }),
        get: async () => {
          operacoes.push(['get', `${nome}/${id}`])
          return { exists: nome === 'setores', data: () => ({ nome: 'Setor Nome' }) }
        },
      }),
    }),
  }
  return { db, operacoes }
}

test('adaptador: admins elegíveis = setor em ids_setor + ativo + solicitacoes_agir_setor, com limite', async () => {
  const { db, operacoes } = criarDbFalso({ usuarios: ['a', 'b'] })
  const ad = criarAdaptadores({ db, messaging: {} })
  const r = await ad.listarAdminsElegiveis('setor_x', 500)
  assert.deepEqual(r, { uids: ['a', 'b'], truncado: false })
  const consulta = operacoes.find((o) => o[0] === 'query')
  assert.equal(consulta[1], 'usuarios')
  assert.deepEqual(consulta[2], [
    ['ids_setor', 'array-contains', 'setor_x'],
    ['ativo', '==', true],
    ['capabilities.solicitacoes_agir_setor', '==', true],
  ])
  assert.deepEqual(
    operacoes.find((o) => o[0] === 'limit'),
    ['limit', 'usuarios', 501],
  )
})

test('adaptador: marca truncado quando há mais que o limite', async () => {
  const ids = Array.from({ length: 4 }, (_, i) => `u${i}`)
  const { db } = criarDbFalso({ usuarios: ids })
  const ad = criarAdaptadores({ db, messaging: {} })
  const r = await ad.listarAdminsElegiveis('s', 3)
  assert.equal(r.uids.length, 3)
  assert.equal(r.truncado, true)
})

test('adaptador: FIDs só da subcoleção do usuário, mais recentes primeiro, com limite', async () => {
  const { db, operacoes } = criarDbFalso({ 'usuarios/u1/fcm_ids': ['f1', 'f2'] })
  const ad = criarAdaptadores({ db, messaging: {} })
  const r = await ad.listarFids('u1', 20)
  assert.deepEqual(r, { fids: ['f1', 'f2'], truncado: false })
  assert.deepEqual(
    operacoes.find((o) => o[0] === 'orderBy'),
    ['orderBy', 'usuarios/u1/fcm_ids', 'data_atualizacao', 'desc'],
  )
  assert.deepEqual(
    operacoes.find((o) => o[0] === 'limit'),
    ['limit', 'usuarios/u1/fcm_ids', 21],
  )
})

test('adaptador: a única escrita é deletar usuarios/{uid}/fcm_ids/{fid}', async () => {
  const { db, operacoes } = criarDbFalso()
  const ad = criarAdaptadores({ db, messaging: {} })
  await ad.removerFid('u1', 'f9')
  assert.deepEqual(operacoes, [['delete', 'usuarios/u1/fcm_ids/f9']])
  assert.equal(
    Object.keys(ad).some((k) => /atualizarSolicitacao|gravar|escrever/i.test(k)),
    false,
  )
})

test('adaptador: nome do setor vem de setores/{id}', async () => {
  const { db, operacoes } = criarDbFalso()
  const ad = criarAdaptadores({ db, messaging: {} })
  assert.equal(await ad.obterNomeSetor('setor_x'), 'Setor Nome')
  assert.deepEqual(operacoes, [['get', 'setores/setor_x']])
})

test('adaptador: converte BatchResponse do Admin SDK mantendo a ordem', async () => {
  const messaging = {
    sendEach: async (mensagens) => ({
      responses: mensagens.map((m, i) =>
        i === 1
          ? { success: false, error: { code: CODIGO_FID_NAO_REGISTRADO } }
          : { success: true, messageId: 'm' + i },
      ),
    }),
  }
  const ad = criarAdaptadores({ db: {}, messaging })
  const r = await ad.enviarLote([{ fid: 'a' }, { fid: 'b' }, { fid: 'c' }])
  assert.deepEqual(r, [
    { ok: true, codigo: undefined },
    { ok: false, codigo: CODIGO_FID_NAO_REGISTRADO },
    { ok: true, codigo: undefined },
  ])
})
