import { FieldValue } from 'firebase-admin/firestore'
import { CAP, extrairClaims } from '../claims.js'
import { ACAO_AUDITORIA_USUARIO, registrarEventoNaTransacao } from './auditoria.js'
import { calcularBarreira } from './barreira.js'
import { calcularDiferenca } from './diferenca.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { lerExecutorNaTransacao } from './executor.js'
import { alvoDentroDoEscopo, novosSetoresDentroDoEscopo } from './escopo.js'
import {
  calcularNovoTotalDeGestores,
  garantirAutoProtecao,
  variacaoDeGestores,
} from './gestores.js'
import { ESTADO_OPERACAO, LIMITE_TENTATIVAS, calcularHashDoPayload } from './operacoes.js'
import {
  referenciaGovernanca,
  referenciaOperacao,
  referenciaSetor,
  referenciaUsuario,
} from './referencias.js'
import { versaoDoDocumento } from './versao.js'

const CAPABILITIES_DE_GESTAO = [CAP.USUARIOS_GERENCIAR]

export function lerGovernanca(snapshotGovernanca) {
  if (!snapshotGovernanca.exists) {
    throw new ErroUsuarios(CODIGO.GOVERNANCA_NAO_INICIALIZADA)
  }

  return snapshotGovernanca.data()
}

export function exigirSetoresAtivos(snapshotsDeSetores) {
  const todosAtivos = snapshotsDeSetores.every(
    (snapshot) => snapshot.exists && snapshot.data().ativo === true,
  )

  if (!todosAtivos) {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'setor inexistente ou inativo')
  }
}

function exigirAlvoDisponivel({ executor, alvo, versao }) {
  if (!alvoDentroDoEscopo(executor.setores, alvo.ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  if (alvo.operacao_pendente) {
    throw new ErroUsuarios(CODIGO.OPERACAO_PENDENTE)
  }

  if (versaoDoDocumento(alvo) !== versao) {
    throw new ErroUsuarios(CODIGO.CONFLITO_VERSAO)
  }
}

function validarMudancasNoEscopo({ executor, mudancas }) {
  if (mudancas.ids_setor && !novosSetoresDentroDoEscopo(executor.setores, mudancas.ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }
}

function calcularTotalAposMudanca({ governanca, idExecutor, idAlvo, alvo, depois }) {
  garantirAutoProtecao({ idExecutor, idAlvo, antes: alvo, depois })

  return calcularNovoTotalDeGestores({
    totalAtual: governanca.total_gestores_ativos,
    antes: alvo,
    depois,
  })
}

async function iniciarOperacao({ db, agora, executor, parametros }) {
  const { idOperacao, tipo, idUsuario, versao, mudancas, hashPayload } = parametros

  return db.runTransaction(async (transacao) => {
    const referenciasDeSetores = (mudancas.ids_setor ?? []).map((id) => referenciaSetor(db, id))
    const [
      snapshotExecutor,
      snapshotAlvo,
      snapshotOperacao,
      snapshotGovernanca,
      ...snapshotsDeSetores
    ] = await transacao.getAll(
      referenciaUsuario(db, executor.idExecutor),
      referenciaUsuario(db, idUsuario),
      referenciaOperacao(db, idOperacao),
      referenciaGovernanca(db),
      ...referenciasDeSetores,
    )

    lerExecutorNaTransacao({
      ...executor,
      capabilitiesAceitas: CAPABILITIES_DE_GESTAO,
      snapshot: snapshotExecutor,
    })

    if (snapshotOperacao.exists) {
      const operacao = snapshotOperacao.data()
      const mesmaOperacao =
        operacao.hash_payload === hashPayload && operacao.executor_uid === executor.idExecutor

      if (!mesmaOperacao) {
        throw new ErroUsuarios(CODIGO.CONFLITO_IDEMPOTENCIA)
      }

      return operacao
    }

    if (!snapshotAlvo.exists) {
      throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
    }

    const alvo = snapshotAlvo.data()
    const governanca = lerGovernanca(snapshotGovernanca)

    exigirAlvoDisponivel({ executor, alvo, versao })
    validarMudancasNoEscopo({ executor, mudancas })
    exigirSetoresAtivos(snapshotsDeSetores)
    calcularTotalAposMudanca({
      governanca,
      idExecutor: executor.idExecutor,
      idAlvo: idUsuario,
      alvo,
      depois: { ...alvo, ...mudancas },
    })

    const operacao = {
      tipo,
      executor_uid: executor.idExecutor,
      alvo_uid: idUsuario,
      hash_payload: hashPayload,
      estado: ESTADO_OPERACAO.INTENCAO,
      tentativas: 0,
      criado_em: FieldValue.serverTimestamp(),
      atualizado_em: FieldValue.serverTimestamp(),
    }

    transacao.create(referenciaOperacao(db, idOperacao), operacao)
    transacao.update(referenciaUsuario(db, idUsuario), {
      operacao_pendente: idOperacao,
      sessao_valida_desde: calcularBarreira(agora()),
    })

    return { ...operacao, estado: ESTADO_OPERACAO.INTENCAO }
  })
}

async function aplicarMudancas({ db, executor, parametros }) {
  const { idOperacao, idUsuario, versao, mudancas } = parametros

  await db.runTransaction(async (transacao) => {
    const [snapshotExecutor, snapshotAlvo, snapshotOperacao, snapshotGovernanca] =
      await transacao.getAll(
        referenciaUsuario(db, executor.idExecutor),
        referenciaUsuario(db, idUsuario),
        referenciaOperacao(db, idOperacao),
        referenciaGovernanca(db),
      )

    lerExecutorNaTransacao({
      ...executor,
      capabilitiesAceitas: CAPABILITIES_DE_GESTAO,
      snapshot: snapshotExecutor,
    })

    if (snapshotOperacao.data().estado !== ESTADO_OPERACAO.INTENCAO) {
      return
    }

    const alvo = snapshotAlvo.data()

    if (alvo.operacao_pendente !== idOperacao) {
      throw new ErroUsuarios(CODIGO.OPERACAO_PENDENTE)
    }

    if (versaoDoDocumento(alvo) !== versao) {
      throw new ErroUsuarios(CODIGO.CONFLITO_VERSAO)
    }

    const depois = { ...alvo, ...mudancas }
    const novoTotal = calcularTotalAposMudanca({
      governanca: lerGovernanca(snapshotGovernanca),
      idExecutor: executor.idExecutor,
      idAlvo: idUsuario,
      alvo,
      depois,
    })

    transacao.update(referenciaUsuario(db, idUsuario), {
      ...mudancas,
      data_atualizacao: FieldValue.serverTimestamp(),
    })

    if (variacaoDeGestores(alvo, depois) !== 0) {
      transacao.update(referenciaGovernanca(db), {
        total_gestores_ativos: novoTotal,
        atualizado_em: FieldValue.serverTimestamp(),
      })
    }

    transacao.update(referenciaOperacao(db, idOperacao), {
      estado: ESTADO_OPERACAO.DOCUMENTO_OK,
      atualizado_em: FieldValue.serverTimestamp(),
    })

    registrarEventoNaTransacao({
      transacao,
      db,
      evento: {
        id_operacao: idOperacao,
        acao: ACAO_AUDITORIA_USUARIO.APLICADA,
        executor_uid: executor.idExecutor,
        alvo_uid: idUsuario,
        ...calcularDiferenca(alvo, depois, Object.keys(mudancas)),
      },
    })
  })
}

export async function abandonarOperacao({ db, idOperacao, idExecutor }) {
  await db.runTransaction(async (transacao) => {
    const snapshotOperacao = await transacao.get(referenciaOperacao(db, idOperacao))
    const operacao = snapshotOperacao.data()

    if (operacao.estado !== ESTADO_OPERACAO.INTENCAO) {
      return
    }

    transacao.update(referenciaUsuario(db, operacao.alvo_uid), { operacao_pendente: null })
    transacao.update(referenciaOperacao(db, idOperacao), {
      estado: ESTADO_OPERACAO.FALHOU,
      atualizado_em: FieldValue.serverTimestamp(),
    })
    registrarEventoNaTransacao({
      transacao,
      db,
      evento: {
        id_operacao: idOperacao,
        acao: ACAO_AUDITORIA_USUARIO.ABANDONADA,
        executor_uid: idExecutor,
        alvo_uid: operacao.alvo_uid,
      },
    })
  })
}

async function sincronizarConta({ auth, idUsuario, documento }) {
  const conta = await auth.getUser(idUsuario)
  const claimsEsperadas = extrairClaims(documento)

  if (conta.email !== documento.email) {
    await auth.updateUser(idUsuario, { email: documento.email, emailVerified: false })
  }

  await auth.setCustomUserClaims(idUsuario, claimsEsperadas)
  await auth.revokeRefreshTokens(idUsuario)

  const contaAtualizada = await auth.getUser(idUsuario)
  const claimsConferem =
    JSON.stringify(contaAtualizada.customClaims) === JSON.stringify(claimsEsperadas)

  if (!claimsConferem || contaAtualizada.email !== documento.email) {
    throw new Error('conta-divergente')
  }

  await auth.updateUser(idUsuario, { disabled: !documento.ativo })

  const contaFinal = await auth.getUser(idUsuario)

  if (contaFinal.disabled !== !documento.ativo) {
    throw new Error('conta-divergente')
  }
}

async function registrarFalhaDaTentativa({ db, idOperacao, tentativas }) {
  const tentativaAtual = tentativas + 1
  const esgotou = tentativaAtual >= LIMITE_TENTATIVAS

  await referenciaOperacao(db, idOperacao).update({
    tentativas: tentativaAtual,
    estado: esgotou ? ESTADO_OPERACAO.INCERTA : ESTADO_OPERACAO.DOCUMENTO_OK,
    atualizado_em: FieldValue.serverTimestamp(),
  })
}

async function finalizarOperacao({ db, idOperacao, idExecutor }) {
  await db.runTransaction(async (transacao) => {
    const snapshotOperacao = await transacao.get(referenciaOperacao(db, idOperacao))
    const operacao = snapshotOperacao.data()

    transacao.update(referenciaUsuario(db, operacao.alvo_uid), { operacao_pendente: null })
    transacao.update(referenciaOperacao(db, idOperacao), {
      estado: ESTADO_OPERACAO.CONCLUIDA,
      atualizado_em: FieldValue.serverTimestamp(),
    })
    registrarEventoNaTransacao({
      transacao,
      db,
      evento: {
        id_operacao: idOperacao,
        acao: ACAO_AUDITORIA_USUARIO.CONCLUIDA,
        executor_uid: idExecutor,
        alvo_uid: operacao.alvo_uid,
      },
    })
  })
}

async function resumirOperacao({ db, idOperacao }) {
  const operacao = (await referenciaOperacao(db, idOperacao).get()).data()
  const alvo = (await referenciaUsuario(db, operacao.alvo_uid).get()).data()

  return {
    id_usuario: operacao.alvo_uid,
    estado: operacao.estado,
    versao: versaoDoDocumento(alvo),
  }
}

export async function concluirOperacao({ db, auth, idOperacao, idExecutor }) {
  const operacao = (await referenciaOperacao(db, idOperacao).get()).data()

  if (operacao.estado === ESTADO_OPERACAO.CONCLUIDA) {
    return resumirOperacao({ db, idOperacao })
  }

  if (operacao.estado !== ESTADO_OPERACAO.DOCUMENTO_OK) {
    throw new ErroUsuarios(CODIGO.INTERVENCAO_MANUAL)
  }

  const documento = (await referenciaUsuario(db, operacao.alvo_uid).get()).data()

  try {
    await sincronizarConta({ auth, idUsuario: operacao.alvo_uid, documento })
  } catch {
    await registrarFalhaDaTentativa({ db, idOperacao, tentativas: operacao.tentativas })
    throw new ErroUsuarios(CODIGO.RESULTADO_INCERTO)
  }

  await finalizarOperacao({ db, idOperacao, idExecutor })

  return resumirOperacao({ db, idOperacao })
}

export async function executarOperacaoSensivel({ db, auth, agora, executor }, entrada) {
  const { idOperacao, tipo, idUsuario, versao, mudancas } = entrada
  const hashPayload = calcularHashDoPayload({ tipo, idUsuario, versao, mudancas })
  const parametros = { idOperacao, tipo, idUsuario, versao, mudancas, hashPayload }

  const operacao = await iniciarOperacao({ db, agora, executor, parametros })

  if (operacao.estado === ESTADO_OPERACAO.INTENCAO) {
    try {
      await aplicarMudancas({ db, executor, parametros })
    } catch (erro) {
      if (erro instanceof ErroUsuarios) {
        await abandonarOperacao({ db, idOperacao, idExecutor: executor.idExecutor })
      }

      throw erro
    }
  }

  return concluirOperacao({ db, auth, idOperacao, idExecutor: executor.idExecutor })
}
