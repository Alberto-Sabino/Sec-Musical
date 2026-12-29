import { CODIGO, ErroUsuarios } from './erros.js'
import { alvoDentroDoEscopo } from './escopo.js'
import { ESTADO_OPERACAO, TIPO_OPERACAO } from './operacoes.js'
import { abandonarOperacao, concluirOperacao } from './operacaoSensivel.js'
import { referenciaOperacao, referenciaUsuario } from './referencias.js'
import { validarIdOperacao } from './validacao.js'

async function carregarOperacaoAutorizada({ db, executor }, idOperacao) {
  const operacao = (await referenciaOperacao(db, idOperacao).get()).data()

  if (!operacao) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  if (operacao.executor_uid === executor.idExecutor) {
    return operacao
  }

  const alvo = operacao.alvo_uid
    ? (await referenciaUsuario(db, operacao.alvo_uid).get()).data()
    : null

  if (!alvo || !alvoDentroDoEscopo(executor.setores, alvo.ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  return operacao
}

function resumirEstado(operacao) {
  return {
    estado: operacao.estado,
    tipo: operacao.tipo,
    id_usuario: operacao.alvo_uid,
  }
}

export async function consultarOperacao(contexto, entrada) {
  const idOperacao = validarIdOperacao(entrada?.id_operacao)
  const operacao = await carregarOperacaoAutorizada(contexto, idOperacao)

  return resumirEstado(operacao)
}

export async function retomarOperacao({ db, auth, executor }, entrada) {
  const idOperacao = validarIdOperacao(entrada?.id_operacao)
  const operacao = await carregarOperacaoAutorizada({ db, executor }, idOperacao)

  if (operacao.estado === ESTADO_OPERACAO.DOCUMENTO_OK) {
    await concluirOperacao({ db, auth, idOperacao, idExecutor: executor.idExecutor })
  } else if (
    operacao.estado === ESTADO_OPERACAO.INTENCAO &&
    operacao.tipo !== TIPO_OPERACAO.CRIAR
  ) {
    await abandonarOperacao({ db, idOperacao, idExecutor: executor.idExecutor })
  } else if (operacao.estado !== ESTADO_OPERACAO.CONCLUIDA) {
    throw new ErroUsuarios(CODIGO.INTERVENCAO_MANUAL)
  }

  return resumirEstado((await referenciaOperacao(db, idOperacao).get()).data())
}
