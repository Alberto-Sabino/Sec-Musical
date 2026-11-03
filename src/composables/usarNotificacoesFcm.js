// Liga o ciclo de vida das notificações FCM (casos_de_uso/notificacoesFcm.js) à interface.
// Não importa usarSessao: o App.vue fornece o contexto da sessão, e usarSessao pode chamar
// encerrarNotificacoesNoLogout sem import circular.
import { reactive, readonly } from 'vue'
import { isNavigationFailure } from 'vue-router'
import { criarCicloFcm, FASE } from '@/servicos/casos_de_uso/notificacoesFcm'
import {
  PARAM_ABRIR_SOLICITACAO,
  aplicarDestino,
  decidirDestino,
  idSolicitacaoValido,
  lerMensagemAbrir,
} from '@/servicos/casos_de_uso/destinoNotificacao'
import { obterSolicitacao } from '@/servicos/casos_de_uso/solicitacoes'
import { criarPortasMensageria } from '@/servicos/firebase/messaging'
import { gravarFid, removerFid } from '@/servicos/repositorios/repositorioFcm'

const estado = reactive({
  fase: FASE.INATIVO,
  notificacao: null, // notificação em primeiro plano exibida por NotificacaoFcm.vue
  avisoDeFalhaAoAbrir: '', // mensagem quando o destino da notificação não pode ser aberto
})

const ciclo = criarCicloFcm(
  {
    ...criarPortasMensageria(),
    gravarFid,
    removerFid,
    esperar: (ms) => new Promise((resolver) => setTimeout(resolver, ms)),
  },
  {
    aoMudarFase: (fase) => {
      estado.fase = fase
    },
    aoNotificacao: (notificacao) => {
      estado.notificacao = notificacao
    },
    log: (nivel, mensagem, campos) => console.warn('[FCM]', mensagem, campos),
  },
)

// ---------------------------------------------------------------------------
// Abertura do destino (toque em foreground, clique em background, cold start)
// ---------------------------------------------------------------------------
let idSolicitacaoParaAbrirDepoisDoLogin = null

// Chamado uma vez no bootstrap: lê o id da solicitação que o Service Worker passou na URL
// e a limpa, antes que o router redirecione e perca a query.
export function capturarSolicitacaoDaUrl() {
  try {
    const url = new URL(window.location.href)
    const id = url.searchParams.get(PARAM_ABRIR_SOLICITACAO)
    if (id === null) {
      return
    }
    url.searchParams.delete(PARAM_ABRIR_SOLICITACAO)
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash)
    idSolicitacaoParaAbrirDepoisDoLogin = idSolicitacaoValido(id) ? id : null
  } catch {
    idSolicitacaoParaAbrirDepoisDoLogin = null
  }
}

function mostrarAvisoDeFalhaAoAbrir(texto) {
  estado.avisoDeFalhaAoAbrir = texto
}

// sessao: { router, idUsuario, contexto, setorAtivo, definirSetorAtivo }
async function abrirSolicitacao(idSolicitacao, sessao) {
  estado.avisoDeFalhaAoAbrir = ''
  if (!idSolicitacaoValido(idSolicitacao)) {
    return false
  }

  let solicitacao = null
  try {
    solicitacao = await obterSolicitacao(idSolicitacao)
  } catch {
    mostrarAvisoDeFalhaAoAbrir('Você não tem acesso a esta solicitação ou ela não está disponível.')
    return false
  }

  // Rota, setor e autorização saem do DOCUMENTO e do contexto do usuário.
  const decisao = decidirDestino({
    solicitacao,
    contexto: sessao.contexto,
    idUsuario: sessao.idUsuario,
    setorAtivo: sessao.setorAtivo,
  })
  if (!decisao.ok) {
    mostrarAvisoDeFalhaAoAbrir(
      decisao.motivo === 'inexistente'
        ? 'Solicitação não encontrada.'
        : 'Você não tem acesso a esta solicitação.',
    )
    return false
  }

  // Troca o setor ativo pelo mecanismo existente e só então navega. Se a navegação
  // for cancelada (ex.: guarda de formulário), o setor anterior é restaurado.
  const resultado = await aplicarDestino(decisao, {
    setorAtivo: sessao.setorAtivo,
    definirSetorAtivo: sessao.definirSetorAtivo,
    navegar: async (rota) => !isNavigationFailure(await sessao.router.push(rota)),
  })
  if (!resultado.ok && resultado.motivo === 'setor_recusado') {
    mostrarAvisoDeFalhaAoAbrir('Não foi possível trocar para o setor desta solicitação.')
  }
  return resultado.ok
}

// Cliques em notificações em segundo plano chegam por postMessage quando já existe
// uma janela do app aberta. Retorna a função que remove o ouvinte.
function ouvirAberturasDoServiceWorker(aoAbrir) {
  const container = window.navigator.serviceWorker
  if (!container) {
    return () => {}
  }
  const ouvinte = (evento) => {
    const id = lerMensagemAbrir(evento.data)
    if (id) {
      aoAbrir(id)
    }
  }
  container.addEventListener('message', ouvinte)
  return () => container.removeEventListener('message', ouvinte)
}

function consumirSolicitacaoPendente() {
  const id = idSolicitacaoParaAbrirDepoisDoLogin
  idSolicitacaoParaAbrirDepoisDoLogin = null
  return id
}

function guardarSolicitacaoPendente(id) {
  idSolicitacaoParaAbrirDepoisDoLogin = idSolicitacaoValido(id) ? id : null
}

// Logout: remove o documento do FID e cancela o registro enquanto a sessão ainda é
// válida (evita receber push do usuário anterior neste browser). Limitado a poucos
// segundos e nunca lança: o logout não pode falhar por causa do FCM.
export async function encerrarNotificacoesNoLogout() {
  try {
    await ciclo.encerrar({ remoto: true })
  } catch {
    // ignora: o logout continua
  }
}

export function usarNotificacoesFcm() {
  return {
    estado: readonly(estado),
    iniciar: (uid) => ciclo.iniciar(uid),
    encerrar: (opcoes) => ciclo.encerrar(opcoes),
    ativarPorGesto: (uid) => ciclo.solicitarPermissaoEIniciar(uid),
    abrirSolicitacao,
    ouvirAberturasDoServiceWorker,
    consumirSolicitacaoPendente,
    guardarSolicitacaoPendente,
    dispensarNotificacao: () => {
      estado.notificacao = null
    },
    dispensarAviso: () => {
      estado.avisoDeFalhaAoAbrir = ''
    },
  }
}
