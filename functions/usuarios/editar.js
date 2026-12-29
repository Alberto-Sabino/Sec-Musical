import { FieldValue } from 'firebase-admin/firestore'
import { CAP } from '../claims.js'
import { ACAO_AUDITORIA_USUARIO, registrarEventoNaTransacao } from './auditoria.js'
import { calcularDiferenca } from './diferenca.js'
import { exigirEmailDisponivel } from './emailDisponivel.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { lerExecutorNaTransacao } from './executor.js'
import { alvoDentroDoEscopo } from './escopo.js'
import { TIPO_OPERACAO } from './operacoes.js'
import { executarOperacaoSensivel } from './operacaoSensivel.js'
import { referenciaUsuario } from './referencias.js'
import {
  possuiAlteracaoSensivel,
  validarAlteracoes,
  validarIdOperacao,
  validarIdUsuario,
  validarVersao,
} from './validacao.js'
import { versaoDoDocumento } from './versao.js'

const CAPABILITIES_DE_GESTAO = [CAP.USUARIOS_GERENCIAR]

async function editarCadastro({ db, executor }, { idUsuario, versao, alteracoes }) {
  await db.runTransaction(async (transacao) => {
    const [snapshotExecutor, snapshotAlvo] = await transacao.getAll(
      referenciaUsuario(db, executor.idExecutor),
      referenciaUsuario(db, idUsuario),
    )

    lerExecutorNaTransacao({
      ...executor,
      capabilitiesAceitas: CAPABILITIES_DE_GESTAO,
      snapshot: snapshotExecutor,
    })

    if (
      !snapshotAlvo.exists ||
      !alvoDentroDoEscopo(executor.setores, snapshotAlvo.data().ids_setor)
    ) {
      throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
    }

    const alvo = snapshotAlvo.data()

    if (alvo.operacao_pendente) {
      throw new ErroUsuarios(CODIGO.OPERACAO_PENDENTE)
    }

    if (versaoDoDocumento(alvo) !== versao) {
      throw new ErroUsuarios(CODIGO.CONFLITO_VERSAO)
    }

    transacao.update(referenciaUsuario(db, idUsuario), {
      ...alteracoes,
      data_atualizacao: FieldValue.serverTimestamp(),
    })

    registrarEventoNaTransacao({
      transacao,
      db,
      evento: {
        id_operacao: null,
        acao: ACAO_AUDITORIA_USUARIO.CADASTRO_EDITADO,
        executor_uid: executor.idExecutor,
        alvo_uid: idUsuario,
        ...calcularDiferenca(alvo, { ...alvo, ...alteracoes }, Object.keys(alteracoes)),
      },
    })
  })

  const atualizado = (await referenciaUsuario(db, idUsuario).get()).data()

  return { id_usuario: idUsuario, estado: 'concluida', versao: versaoDoDocumento(atualizado) }
}

export async function editarUsuario({ db, auth, agora, executor }, entrada) {
  const alteracoes = validarAlteracoes(entrada?.alteracoes)
  const idUsuario = validarIdUsuario(entrada.id_usuario)
  const versao = validarVersao(entrada.versao)

  if (!possuiAlteracaoSensivel(alteracoes)) {
    return editarCadastro({ db, executor }, { idUsuario, versao, alteracoes })
  }

  const idOperacao = validarIdOperacao(entrada.id_operacao)

  if (alteracoes.email) {
    await exigirEmailDisponivel({ auth, email: alteracoes.email, idUsuarioPermitido: idUsuario })
  }

  return executarOperacaoSensivel(
    { db, auth, agora, executor },
    { idOperacao, tipo: TIPO_OPERACAO.EDITAR, idUsuario, versao, mudancas: alteracoes },
  )
}

export async function alterarStatusDoUsuario({ db, auth, agora, executor }, entrada) {
  const idUsuario = validarIdUsuario(entrada?.id_usuario)
  const versao = validarVersao(entrada.versao)
  const idOperacao = validarIdOperacao(entrada.id_operacao)
  const { ativo } = entrada

  if (typeof ativo !== 'boolean') {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'ativo inválido')
  }

  return executarOperacaoSensivel(
    { db, auth, agora, executor },
    { idOperacao, tipo: TIPO_OPERACAO.STATUS, idUsuario, versao, mudancas: { ativo } },
  )
}
