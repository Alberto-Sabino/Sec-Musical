// Núcleo puro das notificações FCM (Spec 25). Sem I/O: o acesso ao Firestore e ao
// Admin SDK entra por portas injetadas (`deps`), o que o torna testável no host.
// Decisões e janelas de falha: docs/specs/spec-25-firestore-cloud-messages.md §5.3.
//
// `functions/` é um pacote de deploy isolado e não importa de `src/`. Os rótulos de
// tipo e status são cópia de src/servicos/casos_de_uso/solicitacoes.js; o teste
// unitário garante a paridade.

export const EVENTO = {
  CRIADA: 'criada',
  ASSUMIDA: 'assumida',
  CONCLUIDA: 'concluida',
}

export const STATUS = {
  EM_ABERTO: 'em_aberto',
  EM_ANDAMENTO: 'em_andamento',
  CONCLUIDA: 'concluida',
  CANCELADA: 'cancelada',
}

export const ROTULOS_STATUS = {
  [STATUS.EM_ABERTO]: 'Em aberto',
  [STATUS.EM_ANDAMENTO]: 'Em andamento',
  [STATUS.CONCLUIDA]: 'Concluída',
  [STATUS.CANCELADA]: 'Cancelada',
}

export const ROTULOS_TIPO = {
  avaliacao_exame: 'Avaliação/Exame',
  ingresso_gem: 'Ingresso no GEM',
  troca_instrumento: 'Troca de instrumento',
  compra_manutencao: 'Compra/Manutenção',
  transferencia: 'Transferência',
  novo_colaborador: 'Novo colaborador',
}

export const TITULOS_EVENTO = {
  [EVENTO.CRIADA]: 'Nova solicitação',
  [EVENTO.ASSUMIDA]: 'Solicitação em andamento',
  [EVENTO.CONCLUIDA]: 'Solicitação concluída',
}

export const LIMITES = {
  MAX_ADMINS_POR_EVENTO: 500,
  MAX_FIDS_POR_USUARIO: 20,
  TAMANHO_LOTE_ENVIO: 500,
  CONCORRENCIA_LEITURA_FIDS: 10,
  TENTATIVAS_EXTRAS_TRANSITORIAS: 2,
  ESPERA_BASE_MS: 500,
  IDADE_MAXIMA_EVENTO_MS: 30 * 60 * 1000,
  TAMANHO_MAXIMO_TEXTO: 80,
}

// Códigos do Admin SDK 14.5 (lib/messaging/error.js).
export const CODIGO_FID_NAO_REGISTRADO = 'messaging/installation-id-not-registered'

// Repetir não adianta. Qualquer código fora desta lista é tratado como transitório.
export const CODIGOS_PERMANENTES = [
  'messaging/invalid-argument',
  'messaging/invalid-payload',
  'messaging/invalid-data-payload-key',
  'messaging/payload-size-limit-exceeded',
  'messaging/invalid-options',
  'messaging/authentication-error',
  'messaging/third-party-auth-error',
  'messaging/mismatched-credential',
]

const PADRAO_CODIGO_SEGURO = /^[a-z0-9-]+\/[a-z0-9-]+$/

// ---------------------------------------------------------------------------
// Códigos de erro
// ---------------------------------------------------------------------------

// Só o formato `servico/codigo` vai para o log; qualquer outro texto pode conter dados.
export function sanitizarCodigoErro(codigo) {
  return typeof codigo === 'string' && PADRAO_CODIGO_SEGURO.test(codigo) ? codigo : 'desconhecido'
}

export function classificarCodigoErro(codigo) {
  if (codigo === CODIGO_FID_NAO_REGISTRADO) {
    return 'fid_invalido'
  }
  return CODIGOS_PERMANENTES.includes(codigo) ? 'permanente' : 'transitorio'
}

// ---------------------------------------------------------------------------
// Eventos de domínio
// ---------------------------------------------------------------------------

// Decide se uma gravação em `solicitacoes` é um evento notificável (matriz da Spec 25 §6).
// tipo: 'criacao' | 'atualizacao'. Qualquer outra mudança retorna null.
export function classificarEvento({ tipo, antes, depois }) {
  if (!depois) {
    return null
  }
  if (tipo === 'criacao') {
    return depois.status === STATUS.EM_ABERTO ? EVENTO.CRIADA : null
  }
  if (tipo !== 'atualizacao' || !antes) {
    return null
  }
  if (antes.status === STATUS.EM_ABERTO && depois.status === STATUS.EM_ANDAMENTO) {
    return EVENTO.ASSUMIDA
  }
  if (antes.status === STATUS.EM_ANDAMENTO && depois.status === STATUS.CONCLUIDA) {
    return EVENTO.CONCLUIDA
  }
  return null
}

export function descreverTransicao(antes, depois) {
  return `${antes?.status || 'inexistente'}>${depois?.status || 'inexistente'}`
}

export function chaveEvento(evento, idSolicitacao) {
  return `${evento}:${idSolicitacao}`
}

// `tempoIso` é o `event.time` do CloudEvent. Sem horário válido, o evento vale como novo.
export function calcularIdadeEventoMs(tempoIso, agoraMs) {
  const tempoMs = Date.parse(tempoIso)
  return Number.isNaN(tempoMs) ? 0 : agoraMs - tempoMs
}

export function eventoExpirado(idadeMs) {
  return idadeMs > LIMITES.IDADE_MAXIMA_EVENTO_MS
}

// ---------------------------------------------------------------------------
// Conteúdo da mensagem
// ---------------------------------------------------------------------------

function limitarTexto(valor, maximo = LIMITES.TAMANHO_MAXIMO_TEXTO) {
  return typeof valor === 'string' ? valor.trim().slice(0, maximo) : ''
}

function montarLinhasDoCorpo({ evento, solicitacao, nomeSetor }) {
  const rotuloTipo =
    ROTULOS_TIPO[solicitacao?.tipo] || limitarTexto(solicitacao?.tipo) || 'Solicitação'

  if (evento === EVENTO.CRIADA) {
    const setor = limitarTexto(nomeSetor) || limitarTexto(solicitacao?.id_setor) || '—'
    return [`Setor: ${setor}`, `Tipo: ${rotuloTipo}`]
  }

  const linhas = [`Tipo: ${rotuloTipo}`]
  const responsavel = limitarTexto(solicitacao?.nome_responsavel)
  if (responsavel) {
    linhas.push(`Responsável: ${responsavel}`)
  }
  linhas.push(`Status: ${ROTULOS_STATUS[solicitacao?.status] || '—'}`)
  return linhas
}

// Título e corpo saem prontos do servidor para que primeiro e segundo plano exibam
// o mesmo texto. O corpo separa as linhas com '\n'. O `data` do FCM só aceita strings.
export function montarDadosNotificacao({ evento, idSolicitacao, solicitacao, nomeSetor }) {
  return {
    evento,
    id_solicitacao: String(idSolicitacao),
    tipo: limitarTexto(solicitacao?.tipo),
    titulo: TITULOS_EVENTO[evento],
    corpo: montarLinhasDoCorpo({ evento, solicitacao, nomeSetor }).join('\n'),
  }
}

export function montarMensagemFid(fid, dados) {
  return {
    fid,
    data: dados,
    webpush: { headers: { TTL: '86400', Urgency: 'high' } },
  }
}

// ---------------------------------------------------------------------------
// Utilitários de execução
// ---------------------------------------------------------------------------

function dividirEmLotes(lista, tamanho) {
  const lotes = []
  for (let inicio = 0; inicio < lista.length; inicio += tamanho) {
    lotes.push(lista.slice(inicio, inicio + tamanho))
  }
  return lotes
}

// Executa `tarefa` sobre `itens` com no máximo `limite` em andamento, preservando a ordem.
async function executarComConcorrencia(itens, limite, tarefa) {
  const resultados = new Array(itens.length)
  let proximoIndice = 0

  async function trabalhador() {
    while (proximoIndice < itens.length) {
      const indice = proximoIndice
      proximoIndice += 1
      resultados[indice] = await tarefa(itens[indice], indice)
    }
  }

  const quantidadeDeTrabalhadores = Math.min(limite, itens.length)
  await Promise.all(Array.from({ length: quantidadeDeTrabalhadores }, trabalhador))
  return resultados
}

function somarCodigoErro(contagem, codigo) {
  contagem.codigos_erro[codigo] = (contagem.codigos_erro[codigo] || 0) + 1
}

function criarContagemVazia() {
  return {
    destinatarios: 0,
    docs_destinatario_lidos: 0,
    fids_lidos: 0,
    fids_unicos: 0,
    envios_ok: 0,
    envios_falha: 0,
    fids_removidos: 0,
    tentativas_envio: 0,
    escritas: 0,
    truncado: false,
    codigos_erro: {},
  }
}

// Monta a função que fecha o processamento: grava UM log agregado por evento e devolve o resumo.
function criarEncerramento(entrada, deps, contagem) {
  const inicio = deps.agora()

  return function encerrar(resultado, repetir, motivo = '') {
    deps.log(resultado === 'falha' ? 'error' : 'info', 'notificacaoSolicitacao', {
      evento: entrada.evento,
      transicao: entrada.transicao,
      id_evento_function: entrada.idEventoFunction || '',
      id_solicitacao: entrada.idSolicitacao,
      resultado,
      motivo,
      repetir,
      ...contagem,
      duracao_ms: deps.agora() - inicio,
    })
    return { resultado, repetir, motivo, ...contagem }
  }
}

// ---------------------------------------------------------------------------
// Etapas do processamento
// ---------------------------------------------------------------------------

// Retorna { uids } ou { falha: motivo }. Falha de leitura é transitória.
async function resolverDestinatarios(entrada, deps, contagem) {
  try {
    if (entrada.evento !== EVENTO.CRIADA) {
      return { uids: [entrada.solicitacao.id_solicitante] }
    }
    const admins = await deps.listarAdminsElegiveis(
      entrada.solicitacao.id_setor,
      LIMITES.MAX_ADMINS_POR_EVENTO,
    )
    contagem.docs_destinatario_lidos = admins.uids.length
    contagem.truncado = contagem.truncado || admins.truncado === true
    return { uids: admins.uids }
  } catch {
    somarCodigoErro(contagem, 'leitura_destinatarios')
    return { falha: 'leitura_destinatarios' }
  }
}

function removerUidsInvalidosEDuplicados(uids) {
  const validos = (uids || []).filter((uid) => typeof uid === 'string' && uid.length > 0)
  return [...new Set(validos)]
}

// O nome do setor só é necessário no evento `criada` (1 leitura). Se falhar, o envio segue com o id.
async function obterNomeSetorParaCriada(entrada, deps) {
  if (entrada.evento !== EVENTO.CRIADA) {
    return null
  }
  try {
    return await deps.obterNomeSetor(entrada.solicitacao.id_setor)
  } catch {
    return null
  }
}

// Retorna { donosPorFid } (FID -> UIDs que o possuem) ou { falha: motivo }.
// Um FID presente em mais de um usuário é enviado uma única vez.
async function lerFidsDosDestinatarios(uids, deps, contagem) {
  let leituras
  try {
    leituras = await executarComConcorrencia(uids, LIMITES.CONCORRENCIA_LEITURA_FIDS, (uid) =>
      deps.listarFids(uid, LIMITES.MAX_FIDS_POR_USUARIO),
    )
  } catch {
    somarCodigoErro(contagem, 'leitura_fids')
    return { falha: 'leitura_fids' }
  }

  const donosPorFid = new Map()
  leituras.forEach((leitura, indice) => {
    contagem.truncado = contagem.truncado || leitura.truncado === true
    contagem.fids_lidos += leitura.fids.length
    for (const fid of leitura.fids) {
      if (!donosPorFid.has(fid)) {
        donosPorFid.set(fid, new Set())
      }
      donosPorFid.get(fid).add(uids[indice])
    }
  })
  return { donosPorFid }
}

async function enviarEmLotes(mensagens, deps) {
  const resultados = []
  for (const lote of dividirEmLotes(mensagens, LIMITES.TAMANHO_LOTE_ENVIO)) {
    const respostas = await deps.enviarLote(lote)
    lote.forEach((_, indice) => {
      resultados.push(respostas[indice] || { ok: false, codigo: 'messaging/internal-error' })
    })
  }
  return resultados
}

// Uma exceção em todo o lote (ex.: rede) conta como falha transitória de cada mensagem.
async function enviarSemLancar(mensagens, deps, contagem) {
  try {
    return await enviarEmLotes(mensagens, deps)
  } catch (erro) {
    const codigo = sanitizarCodigoErro(erro?.code)
    somarCodigoErro(contagem, codigo)
    return mensagens.map(() => ({ ok: false, codigo }))
  }
}

async function removerFidDeTodosOsDonos(fid, donosPorFid, deps, contagem) {
  for (const uid of donosPorFid.get(fid)) {
    try {
      await deps.removerFid(uid, fid)
      contagem.fids_removidos += 1
      contagem.escritas += 1
    } catch {
      somarCodigoErro(contagem, 'remocao_fid')
    }
  }
}

function esperaAntesDaTentativa(numeroDaTentativa) {
  return LIMITES.ESPERA_BASE_MS * 2 ** (numeroDaTentativa - 2)
}

// Envia a todos os FIDs e repete, na mesma invocação, apenas os que falharam de forma
// transitória. Retorna os FIDs ainda pendentes e quantas falhas permanentes ocorreram.
async function enviarComTentativasExtras({ fids, dados, donosPorFid, deps, contagem }) {
  const totalDeTentativas = 1 + LIMITES.TENTATIVAS_EXTRAS_TRANSITORIAS
  let pendentes = fids
  let falhasPermanentes = 0

  for (let tentativa = 1; tentativa <= totalDeTentativas && pendentes.length > 0; tentativa += 1) {
    if (tentativa > 1) {
      await deps.esperar(esperaAntesDaTentativa(tentativa))
    }
    contagem.tentativas_envio = tentativa

    const mensagens = pendentes.map((fid) => montarMensagemFid(fid, dados))
    const resultados = await enviarSemLancar(mensagens, deps, contagem)
    const aindaPendentes = []

    for (const [indice, fid] of pendentes.entries()) {
      const resultado = resultados[indice]
      if (resultado.ok) {
        contagem.envios_ok += 1
        continue
      }

      const classe = classificarCodigoErro(resultado.codigo)
      if (classe === 'fid_invalido') {
        await removerFidDeTodosOsDonos(fid, donosPorFid, deps, contagem)
        continue
      }

      somarCodigoErro(contagem, sanitizarCodigoErro(resultado.codigo))
      if (classe === 'permanente') {
        falhasPermanentes += 1
      } else {
        aindaPendentes.push(fid)
      }
    }
    pendentes = aindaPendentes
  }

  return { pendentes, falhasPermanentes }
}

// ---------------------------------------------------------------------------
// Processamento de um evento
// ---------------------------------------------------------------------------

// Resolve destinatários, lê os FIDs, envia, remove FIDs inválidos e registra um log
// agregado. Nunca escreve em `solicitacoes`.
//
// entrada: { evento, idSolicitacao, solicitacao, transicao, idEventoFunction, idadeMs }
// deps: { listarAdminsElegiveis(idSetor, limite) -> {uids, truncado},
//         listarFids(uid, limite) -> {fids, truncado}, obterNomeSetor(idSetor) -> string|null,
//         enviarLote(mensagens) -> [{ok, codigo?}], removerFid(uid, fid),
//         esperar(ms), agora() -> ms, log(nivel, mensagem, campos) }
// Retorna { resultado, repetir, motivo, ...contagem }. `repetir` pede ao trigger que lance
// erro para o runtime reentregar o evento (somente falhas transitórias).
export async function processarEvento(entrada, deps) {
  const contagem = criarContagemVazia()
  const encerrar = criarEncerramento(entrada, deps, contagem)

  if (eventoExpirado(entrada.idadeMs)) {
    return encerrar('ignorado', false, 'evento_antigo')
  }

  const destinatarios = await resolverDestinatarios(entrada, deps, contagem)
  if (destinatarios.falha) {
    return encerrar('falha', true, destinatarios.falha)
  }
  const uids = removerUidsInvalidosEDuplicados(destinatarios.uids)
  contagem.destinatarios = uids.length
  if (uids.length === 0) {
    return encerrar('ignorado', false, 'sem_destinatarios')
  }

  const dados = montarDadosNotificacao({
    evento: entrada.evento,
    idSolicitacao: entrada.idSolicitacao,
    solicitacao: entrada.solicitacao,
    nomeSetor: await obterNomeSetorParaCriada(entrada, deps),
  })

  const leitura = await lerFidsDosDestinatarios(uids, deps, contagem)
  if (leitura.falha) {
    return encerrar('falha', true, leitura.falha)
  }
  const fids = [...leitura.donosPorFid.keys()]
  contagem.fids_unicos = fids.length
  if (fids.length === 0) {
    return encerrar('ignorado', false, 'sem_fids')
  }

  const { pendentes, falhasPermanentes } = await enviarComTentativasExtras({
    fids,
    dados,
    donosPorFid: leitura.donosPorFid,
    deps,
    contagem,
  })
  contagem.envios_falha = falhasPermanentes + pendentes.length

  if (pendentes.length > 0) {
    return encerrar('falha', true, 'falha_transitoria')
  }
  if (falhasPermanentes > 0) {
    return encerrar('falha', false, 'falha_permanente')
  }
  if (contagem.envios_ok === 0) {
    return encerrar('ignorado', false, 'fids_removidos')
  }
  return encerrar('enviado', false)
}
