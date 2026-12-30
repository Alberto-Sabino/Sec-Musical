// Estado de sessão do app, num único lugar. Guarda o usuário autenticado, o
// contexto operacional resolvido (perfil, setores, comum congregação), o setor
// ativo e os estados de carregamento. As telas leem daqui em vez de falar com o
// Auth direto. É um reactive compartilhado no módulo — o app tem uma sessão só.
import { reactive, computed, readonly } from 'vue'
import {
  observarTokenId,
  obterClaims,
  observarDocumentoUsuario,
  obterAuthTime,
} from '@/servicos/repositorios/repositorioAutenticacao'
import {
  fazerLogin,
  fazerLogout,
  carregarContextoUsuario,
} from '@/servicos/casos_de_uso/autenticacao'
import { obterNomesSetores } from '@/servicos/repositorios/repositorioSetores'
import { encerrarNotificacoesNoLogout } from '@/composables/usarNotificacoesFcm'
import { decidirEncerramentoPorSnapshot } from '@/servicos/casos_de_uso/sessaoObsoleta'
import { CAP, temCapability } from '@/enums/capabilities'
import {
  podeAlternarSetor,
  resolverSetorAtivo,
  decidirTrocaSetor,
} from '@/servicos/casos_de_uso/setorAtivo'

const CHAVE_SETOR_ATIVO = 'portal_musical:setor_ativo'

const estado = reactive({
  inicializando: true, // aguardando primeira resposta do observador de auth
  carregandoContexto: false,
  autenticado: false,
  usuarioAuth: null, // usuário do Firebase Auth
  contexto: null, // contexto operacional resolvido (ou null)
  claims: {}, // custom claims do ID token: ativo, ids_setor, caps (Spec 22)
  setorAtivo: null,
  nomesSetores: {}, // mapa { id_setor: nome } dos setores do usuário
  erroContexto: null, // 'sem_documento' | 'inativo' | 'sem_setor' | 'sessao_encerrada'
})

let observadorIniciado = false
let cancelarObservacaoDocumento = null
let geracaoSessao = 0
let encerrandoSessao = false

function cancelarObservacaoUsuario() {
  if (cancelarObservacaoDocumento) {
    cancelarObservacaoDocumento()
    cancelarObservacaoDocumento = null
  }
}

async function encerrarSessaoObsoleta(geracao) {
  if (geracao !== geracaoSessao || encerrandoSessao) {
    return
  }
  encerrandoSessao = true
  cancelarObservacaoUsuario()
  try {
    await encerrarNotificacoesNoLogout()
    await fazerLogout()
  } catch {
    estado.autenticado = false
  }
  if (!estado.usuarioAuth || geracao === geracaoSessao) {
    limparSessao()
    persistirSetor(null)
    estado.erroContexto = 'sessao_encerrada'
  }
  encerrandoSessao = false
}

async function observarSessaoDoUsuario(usuario, geracao) {
  let authTime
  try {
    authTime = await obterAuthTime(usuario)
  } catch {
    return
  }
  if (geracao !== geracaoSessao) {
    return
  }
  const aoDecidir = (entrada) => {
    if (geracao === geracaoSessao && decidirEncerramentoPorSnapshot({ authTime, ...entrada })) {
      encerrarSessaoObsoleta(geracao)
    }
  }
  cancelarObservacaoUsuario()
  cancelarObservacaoDocumento = observarDocumentoUsuario(
    usuario.uid,
    (dados) => aoDecidir({ dados }),
    (erro) => aoDecidir({ erro }),
  )
}

function lerSetorPersistido() {
  try {
    return localStorage.getItem(CHAVE_SETOR_ATIVO)
  } catch {
    return null
  }
}

function persistirSetor(idSetor) {
  try {
    if (!idSetor) {
      localStorage.removeItem(CHAVE_SETOR_ATIVO)
      return
    }
    localStorage.setItem(CHAVE_SETOR_ATIVO, idSetor)
  } catch {
    // ignora indisponibilidade de storage
  }
}

function limparSessao() {
  estado.autenticado = false
  estado.usuarioAuth = null
  estado.contexto = null
  estado.claims = {}
  estado.setorAtivo = null
  estado.nomesSetores = {}
  if (estado.erroContexto !== 'sessao_encerrada') {
    estado.erroContexto = null
  }
}

async function carregarContextoSemFalhar(idUsuario) {
  try {
    return await carregarContextoUsuario(idUsuario)
  } catch (erro) {
    const semPermissaoDeLeitura = erro?.code === 'permission-denied'
    return {
      ok: false,
      motivo: semPermissaoDeLeitura ? 'sem_documento' : 'erro_contexto',
      contexto: null,
    }
  }
}

async function aplicarUsuarioAuth(usuario) {
  geracaoSessao += 1
  const geracao = geracaoSessao
  cancelarObservacaoUsuario()
  if (!usuario) {
    limparSessao()
    persistirSetor(null)
    return
  }

  estado.usuarioAuth = usuario
  estado.carregandoContexto = true
  estado.erroContexto = null

  // Lê os custom claims do ID token (Spec 17). Não bloqueia a sessão se falhar;
  // o contexto do Firestore continua sendo a fonte do fluxo operacional.
  try {
    estado.claims = await obterClaims(usuario)
  } catch {
    estado.claims = {}
  }

  const resultado = await carregarContextoSemFalhar(usuario.uid)

  if (!resultado.ok) {
    // Autenticado, porém sem contexto operacional válido.
    estado.autenticado = false
    estado.contexto = null
    estado.setorAtivo = null
    estado.erroContexto = resultado.motivo
    estado.carregandoContexto = false
    // encerra a sessão de auth para não deixar credencial órfã
    await fazerLogout().catch(() => {})
    estado.usuarioAuth = null
    return
  }

  estado.contexto = resultado.contexto
  // Setor persistido só vale se ainda estiver vinculado ao usuário (Spec 26 §5.1).
  estado.setorAtivo = resolverSetorAtivo(resultado.contexto.ids_setor, lerSetorPersistido())
  persistirSetor(estado.setorAtivo)
  estado.autenticado = true
  estado.carregandoContexto = false
  observarSessaoDoUsuario(usuario, geracao)

  // Carrega os nomes dos setores do usuário (exibição). Falha não bloqueia a sessão.
  try {
    estado.nomesSetores = await obterNomesSetores(resultado.contexto.ids_setor)
  } catch {
    estado.nomesSetores = {}
  }
}

// Inicia o observador de sessão uma única vez (chamado no bootstrap do app).
// Usa onIdTokenChanged (Spec 17): reage a sign-in/out E a refresh de token/claims,
// mantendo `estado.claims` em dia quando os custom claims mudam.
function iniciarObservadorSessao() {
  if (observadorIniciado) {
    return
  }
  observadorIniciado = true
  observarTokenId(async (usuario) => {
    try {
      await aplicarUsuarioAuth(usuario)
    } finally {
      estado.inicializando = false
    }
  })
}

async function login(email, senha) {
  // O carregamento do contexto ocorre pelo observador de sessão.
  await fazerLogin(email, senha)
}

async function logout() {
  // Revoga o FID deste browser enquanto a sessão ainda é válida (Spec 25). Limitado
  // a poucos segundos e sem lançar: o logout não depende do FCM.
  await encerrarNotificacoesNoLogout()
  await fazerLogout()
  // limpeza efetiva ocorre no observador (usuario = null)
}

// Define o setor ativo, validando contra os vínculos do usuário atual. A troca não
// depende de cargo, preset ou capability (Spec 26 §5.1); setor não vinculado é
// recusado sem alterar o estado.
function definirSetorAtivo(idSetor) {
  const contexto = estado.contexto
  if (!contexto) {
    return false
  }
  const decisao = decidirTrocaSetor(contexto.ids_setor, idSetor)
  if (!decisao.ok) {
    return false
  }
  estado.setorAtivo = decisao.setor
  persistirSetor(decisao.setor)
  return true
}

export function usarSessao() {
  const nomeSetor = (idSetor) => estado.nomesSetores[idSetor] || idSetor || '—'

  return {
    estado: readonly(estado),
    // Cargo (Spec 23): rótulo de exibição do perfil; não autoriza nada.
    cargo: computed(() => estado.contexto?.cargo || ''),
    // Primeiro acesso (Spec 20): true enquanto a troca obrigatória de senha não
    // foi concluída. Fonte: contexto do Firestore (ausência = false).
    primeiroAcesso: computed(() => estado.contexto?.primeiro_acesso === true),
    setoresDisponiveis: computed(() => estado.contexto?.ids_setor || []),
    // Seletor de setor: só com mais de um setor vinculado (Spec 26 §5.1).
    podeAlternarSetor: computed(() => podeAlternarSetor(estado.contexto?.ids_setor)),
    // Gating de UI por capabilities (Spec 22/23). Fonte: contexto do Firestore
    // (capabilities), não os claims — claims são para as Storage Rules.
    podeGerenciarBibliotecaSetor: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.BIBLIOTECA_GERENCIAR_SETOR),
    ),
    podeGerenciarBibliotecaGlobal: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.BIBLIOTECA_GERENCIAR_GLOBAL),
    ),
    podeVerPrivados: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.BIBLIOTECA_LER_PRIVADOS),
    ),
    podeVerSolicitacoesSetor: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.SOLICITACOES_VER_SETOR),
    ),
    podeAgirSolicitacoesSetor: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.SOLICITACOES_AGIR_SETOR),
    ),
    podeCriarSolicitacao: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.SOLICITACOES_CRIAR),
    ),
    podeVerSolicitacoesProprias: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.SOLICITACOES_VER_PROPRIAS),
    ),
    podeAcessarUsuarios: computed(
      () =>
        temCapability(estado.contexto?.capabilities, CAP.USUARIOS_VER) ||
        temCapability(estado.contexto?.capabilities, CAP.USUARIOS_GERENCIAR),
    ),
    podeGerenciarUsuarios: computed(() =>
      temCapability(estado.contexto?.capabilities, CAP.USUARIOS_GERENCIAR),
    ),
    // derivados dos custom claims (Spec 23) — fonte usada pelas Storage Rules
    claims: computed(() => estado.claims || {}),
    idsSetorClaim: computed(() => estado.claims?.ids_setor || []),
    ativoClaim: computed(() => estado.claims?.ativo === true),
    // opções { valor, rotulo } para selects de setor (rótulo = nome do setor)
    opcoesSetor: computed(() =>
      (estado.contexto?.ids_setor || []).map((id) => ({
        valor: id,
        rotulo: nomeSetor(id),
      })),
    ),
    // nome do setor ativo para exibição
    nomeSetorAtivo: computed(() => nomeSetor(estado.setorAtivo)),
    nomeSetor,
    iniciarObservadorSessao,
    login,
    logout,
    definirSetorAtivo,
  }
}
