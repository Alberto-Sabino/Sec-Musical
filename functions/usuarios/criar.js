import { FieldValue } from 'firebase-admin/firestore'
import { CAP } from '../claims.js'
import { ACAO_AUDITORIA_USUARIO, registrarEventoNaTransacao } from './auditoria.js'
import { exigirEmailDisponivel } from './emailDisponivel.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { lerExecutorNaTransacao } from './executor.js'
import { novosSetoresDentroDoEscopo } from './escopo.js'
import { calcularNovoTotalDeGestores, variacaoDeGestores } from './gestores.js'
import { ESTADO_OPERACAO, TIPO_OPERACAO, calcularHashDoPayload } from './operacoes.js'
import { concluirOperacao, exigirSetoresAtivos, lerGovernanca } from './operacaoSensivel.js'
import {
  referenciaGovernanca,
  referenciaOperacao,
  referenciaSetor,
  referenciaUsuario,
} from './referencias.js'
import { validarCadastroNovo, validarIdOperacao } from './validacao.js'

export const SENHA_PROVISORIA = 'senha123'

const CAPABILITIES_DE_GESTAO = [CAP.USUARIOS_GERENCIAR]

async function abrirOperacaoDeCriacao({ db, executor, idOperacao, cadastro, hashPayload }) {
  await db.runTransaction(async (transacao) => {
    const [snapshotExecutor, ...snapshotsDeSetores] = await transacao.getAll(
      referenciaUsuario(db, executor.idExecutor),
      ...cadastro.ids_setor.map((id) => referenciaSetor(db, id)),
    )

    lerExecutorNaTransacao({
      ...executor,
      capabilitiesAceitas: CAPABILITIES_DE_GESTAO,
      snapshot: snapshotExecutor,
    })
    exigirSetoresAtivos(snapshotsDeSetores)

    transacao.create(referenciaOperacao(db, idOperacao), {
      tipo: TIPO_OPERACAO.CRIAR,
      executor_uid: executor.idExecutor,
      alvo_uid: null,
      email_normalizado: cadastro.email,
      hash_payload: hashPayload,
      estado: ESTADO_OPERACAO.INTENCAO,
      tentativas: 0,
      criado_em: FieldValue.serverTimestamp(),
      atualizado_em: FieldValue.serverTimestamp(),
    })
  })
}

async function criarContaDesabilitada({ db, auth, idOperacao, email }) {
  let conta

  try {
    conta = await auth.createUser({
      email,
      password: SENHA_PROVISORIA,
      emailVerified: false,
      disabled: true,
    })
  } catch (erro) {
    if (erro.code === 'auth/email-already-exists') {
      await referenciaOperacao(db, idOperacao).update({
        estado: ESTADO_OPERACAO.FALHOU,
        atualizado_em: FieldValue.serverTimestamp(),
      })
      throw new ErroUsuarios(CODIGO.EMAIL_EM_USO)
    }

    throw new ErroUsuarios(CODIGO.RESULTADO_INCERTO)
  }

  try {
    await referenciaOperacao(db, idOperacao).update({
      alvo_uid: conta.uid,
      estado: ESTADO_OPERACAO.AUTH_CRIADA,
      atualizado_em: FieldValue.serverTimestamp(),
    })
  } catch {
    throw new ErroUsuarios(CODIGO.RESULTADO_INCERTO)
  }

  return conta.uid
}

async function gravarDocumentoDoUsuario({ db, executor, idOperacao, idUsuario, cadastro }) {
  await db.runTransaction(async (transacao) => {
    const [
      snapshotExecutor,
      snapshotOperacao,
      snapshotGovernanca,
      snapshotUsuario,
      ...snapshotsDeSetores
    ] = await transacao.getAll(
      referenciaUsuario(db, executor.idExecutor),
      referenciaOperacao(db, idOperacao),
      referenciaGovernanca(db),
      referenciaUsuario(db, idUsuario),
      ...cadastro.ids_setor.map((id) => referenciaSetor(db, id)),
    )

    lerExecutorNaTransacao({
      ...executor,
      capabilitiesAceitas: CAPABILITIES_DE_GESTAO,
      snapshot: snapshotExecutor,
    })

    if (snapshotOperacao.data().estado !== ESTADO_OPERACAO.AUTH_CRIADA || snapshotUsuario.exists) {
      throw new ErroUsuarios(CODIGO.INTERVENCAO_MANUAL)
    }

    exigirSetoresAtivos(snapshotsDeSetores)

    const { email, nome_completo, celular, comum_congregacao, cargo, ids_setor, capabilities } =
      cadastro
    const documento = {
      id_usuario: idUsuario,
      nome_completo,
      email,
      celular,
      comum_congregacao,
      cargo,
      ativo: true,
      ids_setor,
      capabilities,
      primeiro_acesso: true,
      sessao_valida_desde: 0,
      operacao_pendente: idOperacao,
      data_criacao: FieldValue.serverTimestamp(),
      data_atualizacao: FieldValue.serverTimestamp(),
    }

    const governanca = lerGovernanca(snapshotGovernanca)
    const novoTotal = calcularNovoTotalDeGestores({
      totalAtual: governanca.total_gestores_ativos,
      antes: {},
      depois: documento,
    })

    transacao.create(referenciaUsuario(db, idUsuario), documento)

    if (variacaoDeGestores({}, documento) !== 0) {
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
        acao: ACAO_AUDITORIA_USUARIO.CRIADO,
        executor_uid: executor.idExecutor,
        alvo_uid: idUsuario,
        antes: null,
        depois: { ...cadastro },
      },
    })
  })
}

export async function criarUsuario({ db, auth, executor }, entrada) {
  const idOperacao = validarIdOperacao(entrada?.id_operacao)
  const cadastro = validarCadastroNovo(entrada)
  const hashPayload = calcularHashDoPayload({ tipo: TIPO_OPERACAO.CRIAR, cadastro })

  if (!novosSetoresDentroDoEscopo(executor.setores, cadastro.ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  const operacaoExistente = (await referenciaOperacao(db, idOperacao).get()).data()

  if (!operacaoExistente) {
    await exigirEmailDisponivel({ auth, email: cadastro.email })
    await abrirOperacaoDeCriacao({ db, executor, idOperacao, cadastro, hashPayload })
  }

  const operacao = (await referenciaOperacao(db, idOperacao).get()).data()
  const mesmaOperacao =
    operacao.hash_payload === hashPayload && operacao.executor_uid === executor.idExecutor

  if (!mesmaOperacao) {
    throw new ErroUsuarios(CODIGO.CONFLITO_IDEMPOTENCIA)
  }

  let estado = operacao.estado
  let idUsuario = operacao.alvo_uid

  if (estado === ESTADO_OPERACAO.INTENCAO) {
    if (operacaoExistente) {
      throw new ErroUsuarios(CODIGO.RESULTADO_INCERTO)
    }

    idUsuario = await criarContaDesabilitada({ db, auth, idOperacao, email: cadastro.email })
    estado = ESTADO_OPERACAO.AUTH_CRIADA
  }

  if (estado === ESTADO_OPERACAO.AUTH_CRIADA) {
    await gravarDocumentoDoUsuario({ db, executor, idOperacao, idUsuario, cadastro })
  }

  return concluirOperacao({ db, auth, idOperacao, idExecutor: executor.idExecutor })
}
