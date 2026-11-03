// Destino das notificações FCM. Módulo puro (sem SDK, Vue ou alias) para rodar no host.
// O payload só identifica a solicitação: rota, setor e autorização vêm do DOCUMENTO e do
// contexto do usuário (Spec 25 §1.11).

export const EVENTOS_NOTIFICACAO = ['criada', 'assumida', 'concluida']

// Contrato com public/firebase-messaging-sw.js: mensagem enviada à página já aberta.
export const TIPO_MENSAGEM_ABRIR = 'portal-musical:abrir-solicitacao'
// Contrato com o Service Worker: parâmetro de URL quando o clique abre uma janela nova.
export const PARAM_ABRIR_SOLICITACAO = 'abrir_solicitacao'

// O id entra em caminho de documento e em rota; só o formato gerado pelo Firestore é aceito.
const PADRAO_ID_SOLICITACAO = /^[A-Za-z0-9]{1,64}$/

export function idSolicitacaoValido(id) {
  return typeof id === 'string' && PADRAO_ID_SOLICITACAO.test(id)
}

export function chaveNotificacao(evento, idSolicitacao) {
  return `${evento}:${idSolicitacao}`
}

function texto(valor, maximo) {
  return typeof valor === 'string' ? valor.slice(0, maximo) : ''
}

// Lê o `data` do FCM. Retorna null quando não é uma notificação de solicitação válida.
export function lerDadosNotificacao(data) {
  if (!data || typeof data !== 'object') {
    return null
  }
  if (!EVENTOS_NOTIFICACAO.includes(data.evento) || !idSolicitacaoValido(data.id_solicitacao)) {
    return null
  }
  const titulo = texto(data.titulo, 120)
  if (!titulo) {
    return null
  }
  return {
    evento: data.evento,
    idSolicitacao: data.id_solicitacao,
    tipo: texto(data.tipo, 40),
    titulo,
    linhas: texto(data.corpo, 400)
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 4),
    chave: chaveNotificacao(data.evento, data.id_solicitacao),
  }
}

// Retorna o id enviado pelo Service Worker ou null.
export function lerMensagemAbrir(dados) {
  if (!dados || dados.tipo !== TIPO_MENSAGEM_ABRIR) {
    return null
  }
  return idSolicitacaoValido(dados.id_solicitacao) ? dados.id_solicitacao : null
}

// Decide a rota a partir do documento já buscado. `trocarSetor` é o id_setor do DOCUMENTO
// quando difere do setor ativo, ou null.
export function decidirDestino({ solicitacao, contexto, idUsuario, setorAtivo }) {
  if (!solicitacao || !idSolicitacaoValido(solicitacao.id_solicitacao)) {
    return { ok: false, motivo: 'inexistente' }
  }
  const id = solicitacao.id_solicitacao

  const ehSolicitanteDaSolicitacao = Boolean(idUsuario) && solicitacao.id_solicitante === idUsuario
  if (ehSolicitanteDaSolicitacao) {
    return { ok: true, rota: { name: 'solicitacao-detalhe', params: { id } }, trocarSetor: null }
  }

  // Administrador: o setor do DOCUMENTO precisa estar em ids_setor e o perfil precisa ver a fila.
  const idsSetor = Array.isArray(contexto?.ids_setor) ? contexto.ids_setor : []
  const veFila = contexto?.capabilities?.solicitacoes_ver_setor === true
  if (
    veFila &&
    typeof solicitacao.id_setor === 'string' &&
    idsSetor.includes(solicitacao.id_setor)
  ) {
    return {
      ok: true,
      rota: { name: 'fila-detalhe', params: { id } },
      trocarSetor: solicitacao.id_setor !== setorAtivo ? solicitacao.id_setor : null,
    }
  }

  return { ok: false, motivo: 'sem_acesso' }
}

// Troca o setor ativo (mecanismo existente) antes de navegar, porque a tela da fila exige o
// setor da solicitação ativo. Se a navegação não ocorrer, restaura o setor anterior.
// navegar(rota) devolve true ao navegar; definirSetorAtivo(id) devolve false se recusado.
export async function aplicarDestino(decisao, { setorAtivo, definirSetorAtivo, navegar }) {
  if (decisao.trocarSetor && !definirSetorAtivo(decisao.trocarSetor)) {
    return { ok: false, motivo: 'setor_recusado' }
  }
  const navegou = await navegar(decisao.rota)
  if (!navegou) {
    if (decisao.trocarSetor) {
      definirSetorAtivo(setorAtivo)
    }
    return { ok: false, motivo: 'navegacao_cancelada' }
  }
  return { ok: true, motivo: '' }
}
