// Ciclo de vida do registro FCM no cliente. Módulo puro: SDK, Firestore e relógio
// entram por `portas`, então roda no host sem browser e não depende de Vue nem da sessão.
// Frequência de registro e escrita, retry e riscos: Spec 25 §2.1 e §11.2.
//
// portas: {
//   suportado(): Promise<boolean>
//   permissao(): 'granted' | 'denied' | 'default' | 'indisponivel'
//   solicitarPermissao(): Promise<string>              // só por gesto do usuário
//   registrar(): Promise<void>                         // register()
//   desregistrar(): Promise<void>                      // unregister()
//   aoRegistrar(callback(fid)): Promise<() => void>    // onRegistered
//   aoDesregistrar(callback(fid)): Promise<() => void> // onUnregistered
//   aoReceberMensagem(callback(payload)): Promise<() => void> // onMessage (primeiro plano)
//   gravarFid(uid, fid): Promise<void>
//   removerFid(uid, fid): Promise<void>
//   esperar(ms): Promise<void>
// }
import { lerDadosNotificacao } from './destinoNotificacao.js'

export const FASE = {
  INATIVO: 'inativo',
  INICIANDO: 'iniciando',
  ATIVO: 'ativo',
  PENDENTE: 'pendente', // permissão ainda não decidida: aguarda gesto do usuário
  NEGADO: 'negado',
  NAO_SUPORTADO: 'nao_suportado',
  ERRO: 'erro',
}

export const LIMITES_REGISTRO = {
  MAX_TENTATIVAS: 3,
  ESPERA_BASE_MS: 1000,
  ESPERA_MAXIMA_MS: 4000,
  TIMEOUT_ENCERRAMENTO_MS: 3000,
  MAX_CHAVES_VISTAS: 50,
}

// Repetir register() não adianta nestes casos (permissão, browser, Service Worker, chave).
export const CODIGOS_SEM_NOVA_TENTATIVA = [
  'messaging/permission-blocked',
  'messaging/permission-default',
  'messaging/unsupported-browser',
  'messaging/failed-service-worker-registration',
  'messaging/invalid-vapid-key',
  'messaging/indexed-db-unsupported',
  // Handler de onRegistered ausente: só ocorre se os listeners foram cancelados
  // (encerramento/troca). Repetir register() sem re-assinar não adianta.
  'messaging/invalid-on-registered-handler',
]

function codigoDoErro(erro) {
  return erro?.code || 'desconhecido'
}

export function criarCicloFcm(portas, opcoes = {}) {
  const aoMudarFase = opcoes.aoMudarFase || (() => {})
  const aoNotificacao = opcoes.aoNotificacao || (() => {})
  const registrarLog = opcoes.log || (() => {})

  let fase = FASE.INATIVO
  let uidDoUsuarioAtivo = null
  let fidAtual = null
  let inicializacaoEmAndamento = null
  let cancelamentosDeListeners = []
  let chaveDaUltimaGravacao = null
  let chaveEmGravacao = null
  const chavesJaExibidas = []

  // Sobe a cada início e encerramento. Callbacks, tentativas e inicializações guardam
  // a geração em que nasceram e se ignoram quando ela já não é a atual.
  let geracaoAtual = 0

  function mudarFase(novaFase) {
    if (fase !== novaFase) {
      fase = novaFase
      aoMudarFase(novaFase)
    }
  }

  function cancelarListeners() {
    for (const cancelar of cancelamentosDeListeners.splice(0)) {
      try {
        cancelar()
      } catch {
        // cancelar uma inscrição nunca deve quebrar o ciclo
      }
    }
  }

  // Retorna false (e cancela a inscrição recém-criada) se a geração mudou durante a espera.
  async function assinarListener(geracaoDaChamada, inscrever) {
    const cancelar = await inscrever()
    if (geracaoDaChamada !== geracaoAtual) {
      cancelar()
      return false
    }
    cancelamentosDeListeners.push(cancelar)
    return true
  }

  // ---- Reações aos eventos do SDK ------------------------------------------------

  async function sincronizarFidRegistrado(uid, fid, geracaoDaChamada) {
    if (geracaoDaChamada !== geracaoAtual || typeof fid !== 'string' || fid.length === 0) {
      return
    }
    fidAtual = fid

    const chave = `${uid}:${fid}`
    const callbackRedundante = chave === chaveDaUltimaGravacao || chave === chaveEmGravacao
    if (callbackRedundante) {
      return
    }

    chaveEmGravacao = chave
    try {
      await portas.gravarFid(uid, fid)
      if (geracaoDaChamada === geracaoAtual) {
        chaveDaUltimaGravacao = chave
      }
    } catch (erro) {
      // Sem laço de retry: o próximo onRegistered ou a próxima carga tenta de novo.
      registrarLog('warn', 'gravar_fid_falhou', { codigo: codigoDoErro(erro) })
    } finally {
      if (chaveEmGravacao === chave) {
        chaveEmGravacao = null
      }
    }
  }

  async function removerFidDesregistrado(uid, fid, geracaoDaChamada) {
    if (geracaoDaChamada !== geracaoAtual) {
      return
    }
    const fidParaRemover = typeof fid === 'string' && fid ? fid : fidAtual
    if (!fidParaRemover) {
      return
    }

    try {
      await portas.removerFid(uid, fidParaRemover)
    } catch (erro) {
      registrarLog('warn', 'remover_fid_falhou', { codigo: codigoDoErro(erro) })
    }
    if (chaveDaUltimaGravacao === `${uid}:${fidParaRemover}`) {
      chaveDaUltimaGravacao = null
    }
    if (fidAtual === fidParaRemover) {
      fidAtual = null
    }
  }

  function exibirMensagemEmPrimeiroPlano(payload, geracaoDaChamada) {
    if (geracaoDaChamada !== geracaoAtual) {
      return
    }
    const notificacao = lerDadosNotificacao(payload?.data)
    const mensagemInvalida = !notificacao
    if (mensagemInvalida || chavesJaExibidas.includes(notificacao.chave)) {
      return
    }

    chavesJaExibidas.push(notificacao.chave)
    if (chavesJaExibidas.length > LIMITES_REGISTRO.MAX_CHAVES_VISTAS) {
      chavesJaExibidas.shift()
    }
    aoNotificacao(notificacao)
  }

  // ---- Inicialização ----------------------------------------------------------------

  // Retorna a fase em que o fluxo deve parar, ou null se já pode registrar.
  async function descobrirFaseDeParada() {
    let navegadorSuportado = false
    try {
      navegadorSuportado = await portas.suportado()
    } catch {
      navegadorSuportado = false
    }
    if (!navegadorSuportado) {
      return FASE.NAO_SUPORTADO
    }

    const permissao = portas.permissao()
    if (permissao === 'denied') {
      return FASE.NEGADO
    }
    if (permissao !== 'granted') {
      return FASE.PENDENTE
    }
    return null
  }

  // Retorna false se a geração mudou no meio (o chamador deve abandonar a inicialização).
  async function assinarTodosOsListeners(uid, geracaoDaChamada) {
    const assinaturas = [
      () => portas.aoRegistrar((fid) => sincronizarFidRegistrado(uid, fid, geracaoDaChamada)),
      () => portas.aoDesregistrar((fid) => removerFidDesregistrado(uid, fid, geracaoDaChamada)),
      () =>
        portas.aoReceberMensagem((payload) =>
          exibirMensagemEmPrimeiroPlano(payload, geracaoDaChamada),
        ),
    ]
    for (const inscrever of assinaturas) {
      if (!(await assinarListener(geracaoDaChamada, inscrever))) {
        return false
      }
    }
    return true
  }

  async function registrarComTentativasLimitadas(geracaoDaChamada) {
    const { MAX_TENTATIVAS, ESPERA_BASE_MS, ESPERA_MAXIMA_MS } = LIMITES_REGISTRO

    for (let tentativa = 1; tentativa <= MAX_TENTATIVAS; tentativa += 1) {
      if (geracaoDaChamada !== geracaoAtual) {
        return false
      }
      try {
        await portas.registrar()
        return true
      } catch (erro) {
        // Geração mudou durante o register() em voo: um encerramento/troca já cancelou os
        // listeners (handler do SDK zerado). O erro é esperado e benigno — a geração atual
        // reinicia e registra. Não logar nem escalar para ERRO.
        if (geracaoDaChamada !== geracaoAtual) {
          return false
        }
        const codigo = codigoDoErro(erro)
        registrarLog('warn', 'registro_falhou', { tentativa, codigo })

        const ultimaTentativa = tentativa === MAX_TENTATIVAS
        if (ultimaTentativa || CODIGOS_SEM_NOVA_TENTATIVA.includes(codigo)) {
          return false
        }
        await portas.esperar(Math.min(ESPERA_BASE_MS * 2 ** (tentativa - 1), ESPERA_MAXIMA_MS))
      }
    }
    return false
  }

  async function executarInicializacao(uid, geracaoDaChamada) {
    mudarFase(FASE.INICIANDO)

    const faseDeParada = await descobrirFaseDeParada()
    if (geracaoDaChamada !== geracaoAtual) {
      return fase
    }
    if (faseDeParada) {
      mudarFase(faseDeParada)
      return fase
    }

    try {
      if (!(await assinarTodosOsListeners(uid, geracaoDaChamada))) {
        return fase
      }
    } catch (erro) {
      cancelarListeners()
      registrarLog('warn', 'assinar_listeners_falhou', { codigo: codigoDoErro(erro) })
      mudarFase(FASE.ERRO)
      return fase
    }

    const registrou = await registrarComTentativasLimitadas(geracaoDaChamada)
    if (geracaoDaChamada !== geracaoAtual) {
      return fase
    }
    mudarFase(registrou ? FASE.ATIVO : FASE.ERRO)
    return fase
  }

  // ---- API pública ---------------------------------------------------------------------

  // Idempotente por usuário: chamadas repetidas devolvem a inicialização em andamento ou o
  // resultado atual, sem novo register(). `forcar` reinicia após o usuário conceder a permissão.
  async function iniciar(uid, { forcar = false } = {}) {
    if (!uid) {
      return fase
    }

    if (uidDoUsuarioAtivo === uid) {
      if (inicializacaoEmAndamento) {
        return inicializacaoEmAndamento
      }
      if (!forcar && fase !== FASE.INATIVO) {
        return fase
      }
    } else if (uidDoUsuarioAtivo) {
      await encerrar({ remoto: false }) // troca de usuário: limpa o anterior só localmente
      if (uidDoUsuarioAtivo === uid) {
        return inicializacaoEmAndamento || fase // outra chamada iniciou durante a espera
      }
    }

    uidDoUsuarioAtivo = uid
    geracaoAtual += 1
    const geracaoDaChamada = geracaoAtual
    cancelarListeners()
    inicializacaoEmAndamento = executarInicializacao(uid, geracaoDaChamada).finally(() => {
      if (geracaoDaChamada === geracaoAtual) {
        inicializacaoEmAndamento = null
      }
    })
    return inicializacaoEmAndamento
  }

  async function executarSemTravar(tarefa) {
    const tarefaProtegida = tarefa().catch((erro) => {
      registrarLog('warn', 'encerramento_remoto_falhou', { codigo: codigoDoErro(erro) })
    })
    await Promise.race([tarefaProtegida, portas.esperar(LIMITES_REGISTRO.TIMEOUT_ENCERRAMENTO_MS)])
  }

  // Com `remoto: true` (logout, enquanto a sessão ainda vale) remove o documento do FID e
  // cancela o registro no FCM, em no máximo TIMEOUT_ENCERRAMENTO_MS. Sem `remoto`, só limpa
  // o estado local (sessão já perdida, sem permissão para escrever).
  async function encerrar({ remoto = false } = {}) {
    const uid = uidDoUsuarioAtivo
    const fid = fidAtual
    const estavaAtivo = fase === FASE.ATIVO

    geracaoAtual += 1
    cancelarListeners()
    inicializacaoEmAndamento = null
    uidDoUsuarioAtivo = null
    fidAtual = null
    chaveDaUltimaGravacao = null
    chaveEmGravacao = null
    chavesJaExibidas.length = 0

    if (remoto && uid) {
      await executarSemTravar(async () => {
        if (fid) {
          await portas.removerFid(uid, fid)
        }
        if (fid || estavaAtivo) {
          await portas.desregistrar()
        }
      })
    }
    mudarFase(FASE.INATIVO)
  }

  // Único ponto que pede permissão ao browser; deve ser chamado por gesto do usuário.
  async function solicitarPermissaoEIniciar(uid) {
    let resposta = 'default'
    try {
      resposta = await portas.solicitarPermissao()
    } catch {
      resposta = 'default'
    }

    if (resposta === 'granted') {
      return iniciar(uid, { forcar: true })
    }
    mudarFase(resposta === 'denied' ? FASE.NEGADO : FASE.PENDENTE)
    return fase
  }

  return {
    iniciar,
    encerrar,
    solicitarPermissaoEIniciar,
    obterFase: () => fase,
    obterUid: () => uidDoUsuarioAtivo,
  }
}
