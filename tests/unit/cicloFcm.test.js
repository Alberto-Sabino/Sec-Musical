// Testes do ciclo de vida do registro FCM no cliente (Spec 25 §2.1). Rodar: npm run test:unit
// Sem browser e sem rede: todas as portas (SDK, Firestore, relógio) são falsas.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CODIGOS_SEM_NOVA_TENTATIVA,
  FASE,
  LIMITES_REGISTRO,
  criarCicloFcm,
} from '../../src/servicos/casos_de_uso/notificacoesFcm.js'

// Portas falsas com contadores e acesso aos callbacks registrados.
function criarPortas({
  suportado = true,
  permissao = 'granted',
  respostaPermissao = 'granted',
  falhasRegistro = [], // lista de erros a lançar em register(), na ordem
  falhaGravar = false,
} = {}) {
  const c = {
    suportadoChamadas: 0,
    registrar: 0,
    desregistrar: 0,
    solicitarPermissao: 0,
    gravados: [],
    removidos: [],
    esperas: [],
    inscricoes: { registrado: 0, desregistrado: 0, mensagem: 0 },
    cancelamentos: { registrado: 0, desregistrado: 0, mensagem: 0 },
    cbRegistrado: null,
    cbDesregistrado: null,
    cbMensagem: null,
  }
  let permissaoAtual = permissao
  const portas = {
    async suportado() {
      c.suportadoChamadas += 1
      return suportado
    },
    permissao: () => permissaoAtual,
    async solicitarPermissao() {
      c.solicitarPermissao += 1
      permissaoAtual = respostaPermissao
      return respostaPermissao
    },
    async registrar() {
      c.registrar += 1
      const erro = falhasRegistro[c.registrar - 1]
      if (erro) {
        throw erro
      }
    },
    async desregistrar() {
      c.desregistrar += 1
    },
    async aoRegistrar(cb) {
      c.inscricoes.registrado += 1
      c.cbRegistrado = cb
      return () => {
        c.cancelamentos.registrado += 1
      }
    },
    async aoDesregistrar(cb) {
      c.inscricoes.desregistrado += 1
      c.cbDesregistrado = cb
      return () => {
        c.cancelamentos.desregistrado += 1
      }
    },
    async aoReceberMensagem(cb) {
      c.inscricoes.mensagem += 1
      c.cbMensagem = cb
      return () => {
        c.cancelamentos.mensagem += 1
      }
    },
    async gravarFid(uid, fid) {
      if (falhaGravar) {
        throw Object.assign(new Error('x'), { code: 'permission-denied' })
      }
      c.gravados.push([uid, fid])
    },
    async removerFid(uid, fid) {
      c.removidos.push([uid, fid])
    },
    async esperar(ms) {
      c.esperas.push(ms)
    },
  }
  return { portas, c }
}

function criar(opcoesPortas, opcoesCiclo = {}) {
  const { portas, c } = criarPortas(opcoesPortas)
  const fases = []
  const notificacoes = []
  const logs = []
  const ciclo = criarCicloFcm(portas, {
    aoMudarFase: (f) => fases.push(f),
    aoNotificacao: (n) => notificacoes.push(n),
    log: (nivel, mensagem, campos) => logs.push({ nivel, mensagem, campos }),
    ...opcoesCiclo,
  })
  return { ciclo, c, fases, notificacoes, logs }
}

const dadosMsg = (extra = {}) => ({
  data: {
    evento: 'criada',
    id_solicitacao: 'abc123',
    tipo: 'avaliacao_exame',
    titulo: 'Nova solicitação',
    corpo: 'Setor: A\nTipo: Avaliação/Exame',
    ...extra,
  },
})

// ---------------------------------------------------------------------------
// Início: suporte, permissão e registro
// ---------------------------------------------------------------------------
test('com suporte e permissão concedida: assina os listeners, registra e fica ativo', async () => {
  const { ciclo, c, fases } = criar()
  const fase = await ciclo.iniciar('uidA')
  assert.equal(fase, FASE.ATIVO)
  assert.deepEqual(fases, [FASE.INICIANDO, FASE.ATIVO])
  assert.equal(c.registrar, 1)
  assert.deepEqual(c.inscricoes, { registrado: 1, desregistrado: 1, mensagem: 1 })
  assert.equal(ciclo.obterUid(), 'uidA')
})

test('browser sem suporte: não registra, não assina e não quebra o app', async () => {
  const { ciclo, c } = criar({ suportado: false })
  assert.equal(await ciclo.iniciar('uidA'), FASE.NAO_SUPORTADO)
  assert.equal(c.registrar, 0)
  assert.deepEqual(c.inscricoes, { registrado: 0, desregistrado: 0, mensagem: 0 })
})

test('falha ao detectar suporte vira não suportado, sem lançar', async () => {
  const { ciclo, c } = criar()
  const original = c.suportadoChamadas
  assert.equal(original, 0)
  const { portas } = criarPortas()
  portas.suportado = async () => {
    throw new Error('sdk')
  }
  const outro = criarCicloFcm(portas)
  assert.equal(await outro.iniciar('uidA'), FASE.NAO_SUPORTADO)
  assert.ok(ciclo)
})

test('permissão negada: fase negado, sem registrar nem perguntar de novo', async () => {
  const { ciclo, c } = criar({ permissao: 'denied' })
  assert.equal(await ciclo.iniciar('uidA'), FASE.NEGADO)
  assert.equal(c.registrar, 0)
  assert.equal(c.solicitarPermissao, 0)
})

test('permissão pendente: NÃO pergunta sozinho; fica pendente aguardando gesto do usuário', async () => {
  const { ciclo, c } = criar({ permissao: 'default' })
  assert.equal(await ciclo.iniciar('uidA'), FASE.PENDENTE)
  assert.equal(c.solicitarPermissao, 0)
  assert.equal(c.registrar, 0)
})

test('gesto do usuário: pede a permissão e, se concedida, registra', async () => {
  const { ciclo, c } = criar({ permissao: 'default', respostaPermissao: 'granted' })
  await ciclo.iniciar('uidA')
  assert.equal(await ciclo.solicitarPermissaoEIniciar('uidA'), FASE.ATIVO)
  assert.equal(c.solicitarPermissao, 1)
  assert.equal(c.registrar, 1)
})

test('gesto do usuário: se o usuário recusar, fica negado e nada é registrado', async () => {
  const { ciclo, c } = criar({ permissao: 'default', respostaPermissao: 'denied' })
  await ciclo.iniciar('uidA')
  assert.equal(await ciclo.solicitarPermissaoEIniciar('uidA'), FASE.NEGADO)
  assert.equal(c.registrar, 0)
})

test('gesto do usuário: fechar o diálogo sem decidir mantém pendente', async () => {
  const { ciclo } = criar({ permissao: 'default', respostaPermissao: 'default' })
  await ciclo.iniciar('uidA')
  assert.equal(await ciclo.solicitarPermissaoEIniciar('uidA'), FASE.PENDENTE)
})

test('sem uid não faz nada', async () => {
  const { ciclo, c } = criar()
  assert.equal(await ciclo.iniciar(null), FASE.INATIVO)
  assert.equal(await ciclo.iniciar(''), FASE.INATIVO)
  assert.equal(c.suportadoChamadas, 0)
})

// ---------------------------------------------------------------------------
// Single-flight, login repetido, remontagem e refresh de token
// ---------------------------------------------------------------------------
test('chamadas concorrentes de iniciar compartilham UMA inicialização (single-flight)', async () => {
  const { ciclo, c } = criar()
  const resultados = await Promise.all([
    ciclo.iniciar('uidA'),
    ciclo.iniciar('uidA'),
    ciclo.iniciar('uidA'),
    ciclo.iniciar('uidA'),
  ])
  assert.deepEqual(resultados, [FASE.ATIVO, FASE.ATIVO, FASE.ATIVO, FASE.ATIVO])
  assert.equal(c.registrar, 1)
  assert.deepEqual(c.inscricoes, { registrado: 1, desregistrado: 1, mensagem: 1 })
})

test('login repetido, remontagem e refresh de token (iniciar de novo) não duplicam listeners nem register()', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  for (let i = 0; i < 10; i += 1) {
    await ciclo.iniciar('uidA') // re-render/refresh de token/navegação
  }
  assert.equal(c.registrar, 1)
  assert.deepEqual(c.inscricoes, { registrado: 1, desregistrado: 1, mensagem: 1 })
  assert.equal(c.suportadoChamadas, 1)
})

test('iniciar durante a inicialização em andamento não abre segundo register()', async () => {
  const { portas, c } = criarPortas()
  let liberar
  portas.registrar = () =>
    new Promise((resolver) => {
      c.registrar += 1
      liberar = resolver
    })
  const ciclo = criarCicloFcm(portas)
  const primeira = ciclo.iniciar('uidA')
  await new Promise((r) => setImmediate(r))
  const segunda = ciclo.iniciar('uidA')
  liberar()
  assert.equal(await primeira, FASE.ATIVO)
  assert.equal(await segunda, FASE.ATIVO)
  assert.equal(c.registrar, 1)
})

// ---------------------------------------------------------------------------
// Escrita do FID: onRegistered, deduplicação e ausência de escrita periódica
// ---------------------------------------------------------------------------
test('onRegistered grava o FID do usuário uma vez', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  assert.deepEqual(c.gravados, [['uidA', 'FID1']])
})

test('callbacks redundantes do mesmo FID não geram novas escritas', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await Promise.all([c.cbRegistrado('FID1'), c.cbRegistrado('FID1'), c.cbRegistrado('FID1')])
  await c.cbRegistrado('FID1')
  await c.cbRegistrado('FID1')
  assert.equal(c.gravados.length, 1)
})

test('FID diferente (troca de instalação) grava de novo', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await c.cbRegistrado('FID2')
  assert.deepEqual(c.gravados, [
    ['uidA', 'FID1'],
    ['uidA', 'FID2'],
  ])
})

test('FID inválido do callback é ignorado', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('')
  await c.cbRegistrado(undefined)
  await c.cbRegistrado(42)
  assert.equal(c.gravados.length, 0)
})

test('falha ao gravar não cria laço de retry; o próximo onRegistered tenta de novo', async () => {
  const { portas, c } = criarPortas({ falhaGravar: true })
  const ciclo = criarCicloFcm(portas, { log: () => {} })
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  assert.equal(c.gravados.length, 0)
  portas.gravarFid = async (uid, fid) => {
    c.gravados.push([uid, fid])
  }
  await c.cbRegistrado('FID1') // não foi marcado como gravado
  assert.equal(c.gravados.length, 1)
})

test('sem polling: register() e gravações só acontecem por eventos, nunca por tempo', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  const antes = { registrar: c.registrar, gravados: c.gravados.length, esperas: c.esperas.length }
  await new Promise((r) => setTimeout(r, 30))
  assert.deepEqual(
    { registrar: c.registrar, gravados: c.gravados.length, esperas: c.esperas.length },
    antes,
  )
})

// ---------------------------------------------------------------------------
// onUnregistered
// ---------------------------------------------------------------------------
test('onUnregistered remove imediatamente o documento do FID informado', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await c.cbDesregistrado('FID1')
  assert.deepEqual(c.removidos, [['uidA', 'FID1']])
})

test('onUnregistered sem FID usa o FID atual; sem nenhum FID conhecido não faz nada', async () => {
  let { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbDesregistrado(undefined)
  assert.equal(c.removidos.length, 0)
  ;({ ciclo, c } = criar())
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await c.cbDesregistrado(undefined)
  assert.deepEqual(c.removidos, [['uidA', 'FID1']])
})

test('após remover, o mesmo FID pode ser gravado de novo', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await c.cbDesregistrado('FID1')
  await c.cbRegistrado('FID1')
  assert.equal(c.gravados.length, 2)
})

test('falha ao remover não lança', async () => {
  const { portas, c } = criarPortas()
  portas.removerFid = async () => {
    throw new Error('offline')
  }
  const ciclo = criarCicloFcm(portas, { log: () => {} })
  await ciclo.iniciar('uidA')
  await assert.doesNotReject(() => c.cbDesregistrado('FID1'))
})

// ---------------------------------------------------------------------------
// Retry limitado de register()
// ---------------------------------------------------------------------------
test('falha transitória: tenta de novo com espera exponencial e se recupera', async () => {
  const { ciclo, c } = criar({
    falhasRegistro: [Object.assign(new Error('x'), { code: 'messaging/token-subscribe-failed' })],
  })
  assert.equal(await ciclo.iniciar('uidA'), FASE.ATIVO)
  assert.equal(c.registrar, 2)
  assert.deepEqual(c.esperas, [LIMITES_REGISTRO.ESPERA_BASE_MS])
})

test('falha persistente: no máximo MAX_TENTATIVAS, espera limitada e termina em erro', async () => {
  const erro = Object.assign(new Error('x'), { code: 'messaging/token-subscribe-failed' })
  const { ciclo, c, logs } = criar({ falhasRegistro: [erro, erro, erro, erro, erro, erro] })
  assert.equal(await ciclo.iniciar('uidA'), FASE.ERRO)
  assert.equal(c.registrar, LIMITES_REGISTRO.MAX_TENTATIVAS)
  assert.equal(c.esperas.length, LIMITES_REGISTRO.MAX_TENTATIVAS - 1)
  assert.ok(c.esperas.every((ms) => ms <= LIMITES_REGISTRO.ESPERA_MAXIMA_MS))
  assert.ok(logs.length >= LIMITES_REGISTRO.MAX_TENTATIVAS)
  // Terminou: nenhuma nova tentativa agendada depois.
  const antes = c.registrar
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(c.registrar, antes)
})

test('erros sem sentido repetir (permissão, SW, chave VAPID) não fazem nova tentativa', async () => {
  for (const code of CODIGOS_SEM_NOVA_TENTATIVA) {
    const { ciclo, c } = criar({ falhasRegistro: [Object.assign(new Error('x'), { code })] })
    assert.equal(await ciclo.iniciar('uidA'), FASE.ERRO, code)
    assert.equal(c.registrar, 1, code)
    assert.equal(c.esperas.length, 0, code)
  }
})

test('falha de registro não lança nem impede o uso do app', async () => {
  const erro = new Error('rede')
  const { ciclo } = criar({ falhasRegistro: [erro, erro, erro] })
  await assert.doesNotReject(() => ciclo.iniciar('uidA'))
})

test('falha ao assinar listeners termina em erro, limpa o que assinou e não registra', async () => {
  const { portas, c } = criarPortas()
  portas.aoDesregistrar = async () => {
    throw new Error('sdk')
  }
  const ciclo = criarCicloFcm(portas, { log: () => {} })
  assert.equal(await ciclo.iniciar('uidA'), FASE.ERRO)
  assert.equal(c.registrar, 0)
  assert.equal(c.cancelamentos.registrado, 1)
})

// ---------------------------------------------------------------------------
// Troca de usuário e logout
// ---------------------------------------------------------------------------
test('troca de usuário: cancela os listeners do anterior e abre um único conjunto novo', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await ciclo.iniciar('uidB')
  assert.equal(ciclo.obterUid(), 'uidB')
  assert.deepEqual(c.inscricoes, { registrado: 2, desregistrado: 2, mensagem: 2 })
  assert.deepEqual(c.cancelamentos, { registrado: 1, desregistrado: 1, mensagem: 1 })
  // A troca local não tenta remover o FID do usuário anterior (sem sessão válida).
  assert.equal(c.removidos.length, 0)
})

test('callbacks atrasados do usuário anterior são ignorados', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  const cbAntigo = c.cbRegistrado
  const msgAntiga = c.cbMensagem
  await ciclo.iniciar('uidB')
  await cbAntigo('FID_DO_A')
  msgAntiga(dadosMsg())
  assert.equal(c.gravados.length, 0)
})

test('logout remoto: remove o documento do FID, cancela o registro e cancela os listeners', async () => {
  const { ciclo, c, fases } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await ciclo.encerrar({ remoto: true })
  assert.deepEqual(c.removidos, [['uidA', 'FID1']])
  assert.equal(c.desregistrar, 1)
  assert.deepEqual(c.cancelamentos, { registrado: 1, desregistrado: 1, mensagem: 1 })
  assert.equal(ciclo.obterUid(), null)
  assert.equal(fases.at(-1), FASE.INATIVO)
})

test('encerramento local (sessão já perdida) não toca no Firestore nem no FCM', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await ciclo.encerrar({ remoto: false })
  assert.equal(c.removidos.length, 0)
  assert.equal(c.desregistrar, 0)
  assert.deepEqual(c.cancelamentos, { registrado: 1, desregistrado: 1, mensagem: 1 })
})

test('logout não trava: remoção que nunca responde é limitada pelo timeout', async () => {
  const { portas, c } = criarPortas()
  portas.removerFid = () => new Promise(() => {}) // nunca resolve
  portas.esperar = async (ms) => {
    c.esperas.push(ms)
  }
  const ciclo = criarCicloFcm(portas, { log: () => {} })
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await ciclo.encerrar({ remoto: true }) // não pode ficar pendurado
  assert.ok(c.esperas.includes(LIMITES_REGISTRO.TIMEOUT_ENCERRAMENTO_MS))
  assert.equal(ciclo.obterFase(), FASE.INATIVO)
})

test('falha ao remover no logout não lança', async () => {
  const { portas, c } = criarPortas()
  portas.removerFid = async () => {
    throw new Error('offline')
  }
  const ciclo = criarCicloFcm(portas, { log: () => {} })
  await ciclo.iniciar('uidA')
  await c.cbRegistrado('FID1')
  await assert.doesNotReject(() => ciclo.encerrar({ remoto: true }))
})

test('logout seguido de novo login reinicia o ciclo do zero (um register por início)', async () => {
  const { ciclo, c } = criar()
  await ciclo.iniciar('uidA')
  await ciclo.encerrar({ remoto: true })
  await ciclo.iniciar('uidB')
  assert.equal(c.registrar, 2)
  assert.equal(ciclo.obterUid(), 'uidB')
})

test('encerrar durante a inicialização invalida o register() em andamento', async () => {
  const { portas, c } = criarPortas()
  let liberar
  portas.registrar = () =>
    new Promise((resolver) => {
      c.registrar += 1
      liberar = resolver
    })
  const ciclo = criarCicloFcm(portas)
  const inicio = ciclo.iniciar('uidA')
  await new Promise((r) => setImmediate(r))
  await ciclo.encerrar({ remoto: false })
  liberar()
  await inicio
  assert.equal(ciclo.obterFase(), FASE.INATIVO)
  assert.equal(ciclo.obterUid(), null)
})

// Regressão: register() do SDK lança messaging/invalid-on-registered-handler se o handler
// foi cancelado (encerramento/troca) com o register() em voo. Ocorria no primeiro acesso
// (concluir a troca de senha reautentica e o UID oscila). A geração obsoleta falha em silêncio.
test('register() que falha porque os listeners já foram cancelados não loga nem vira ERRO', async () => {
  const { portas, c } = criarPortas()
  let handlerAtivo = false
  let liberarRegistro
  portas.aoRegistrar = async (cb) => {
    c.inscricoes.registrado += 1
    c.cbRegistrado = cb
    handlerAtivo = true
    return () => {
      c.cancelamentos.registrado += 1
      handlerAtivo = false // o unsubscribe zera o handler do SDK
    }
  }
  portas.registrar = () =>
    new Promise((resolver, rejeitar) => {
      c.registrar += 1
      liberarRegistro = () => {
        // Contrato real do SDK: sem handler, lança invalid-on-registered-handler.
        if (!handlerAtivo) {
          rejeitar(
            Object.assign(new Error('no onRegistered'), {
              code: 'messaging/invalid-on-registered-handler',
            }),
          )
        } else {
          resolver()
        }
      }
    })

  const logs = []
  const fases = []
  const ciclo = criarCicloFcm(portas, {
    log: (nivel, mensagem, campos) => logs.push({ nivel, mensagem, campos }),
    aoMudarFase: (f) => fases.push(f),
  })
  const inicio = ciclo.iniciar('uidA') // register() fica em voo
  await new Promise((r) => setImmediate(r))
  await ciclo.encerrar({ remoto: false }) // cancela listeners: handler zerado
  liberarRegistro() // o register() obsoleto resolve agora e rejeita
  await inicio

  assert.equal(
    logs.some((l) => l.mensagem === 'registro_falhou'),
    false,
    'geração obsoleta não deve logar registro_falhou',
  )
  assert.equal(fases.includes(FASE.ERRO), false, 'não deve escalar para ERRO')
  assert.equal(ciclo.obterFase(), FASE.INATIVO)
})

// ---------------------------------------------------------------------------
// Mensagens em primeiro plano
// ---------------------------------------------------------------------------
test('mensagem válida em foreground chega ao componente com título e linhas', async () => {
  const { ciclo, c, notificacoes } = criar()
  await ciclo.iniciar('uidA')
  c.cbMensagem(dadosMsg())
  assert.equal(notificacoes.length, 1)
  assert.deepEqual(notificacoes[0], {
    evento: 'criada',
    idSolicitacao: 'abc123',
    tipo: 'avaliacao_exame',
    titulo: 'Nova solicitação',
    linhas: ['Setor: A', 'Tipo: Avaliação/Exame'],
    chave: 'criada:abc123',
  })
})

test('mensagens inválidas ou de outro tipo são ignoradas sem erro', async () => {
  const { ciclo, c, notificacoes } = criar()
  await ciclo.iniciar('uidA')
  for (const m of [
    undefined,
    {},
    { data: null },
    dadosMsg({ evento: 'cancelada' }),
    dadosMsg({ id_solicitacao: '../usuarios/x' }),
    dadosMsg({ id_solicitacao: 'a/b' }),
    dadosMsg({ id_solicitacao: '' }),
    dadosMsg({ titulo: '' }),
  ]) {
    assert.doesNotThrow(() => c.cbMensagem(m))
  }
  assert.equal(notificacoes.length, 0)
})

test('o mesmo evento reentregue não é exibido duas vezes', async () => {
  const { ciclo, c, notificacoes } = criar()
  await ciclo.iniciar('uidA')
  c.cbMensagem(dadosMsg())
  c.cbMensagem(dadosMsg())
  c.cbMensagem(dadosMsg({ evento: 'assumida' })) // outro evento da mesma solicitação
  assert.equal(notificacoes.length, 2)
})

test('o registro de chaves vistas é limitado', async () => {
  const { ciclo, c, notificacoes } = criar()
  await ciclo.iniciar('uidA')
  for (let i = 0; i < LIMITES_REGISTRO.MAX_CHAVES_VISTAS + 20; i += 1) {
    c.cbMensagem(dadosMsg({ id_solicitacao: `s${i}` }))
  }
  assert.equal(notificacoes.length, LIMITES_REGISTRO.MAX_CHAVES_VISTAS + 20)
  // a chave mais antiga já saiu do registro e pode ser exibida de novo
  c.cbMensagem(dadosMsg({ id_solicitacao: 's0' }))
  assert.equal(notificacoes.length, LIMITES_REGISTRO.MAX_CHAVES_VISTAS + 21)
})

test('linhas do corpo são limitadas e vazias são descartadas', async () => {
  const { ciclo, c, notificacoes } = criar()
  await ciclo.iniciar('uidA')
  c.cbMensagem(dadosMsg({ corpo: 'a\n\n b \nc\nd\ne\nf' }))
  assert.deepEqual(notificacoes[0].linhas, ['a', 'b', 'c', 'd'])
})
