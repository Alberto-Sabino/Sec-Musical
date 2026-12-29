import { FieldPath } from 'firebase-admin/firestore'
import { CAP } from '../claims.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { alvoDentroDoEscopo } from './escopo.js'
import { decodificarCursor, codificarCursor } from './cursor.js'
import { COLECAO_USUARIOS } from './executor.js'
import { referenciaSetor, referenciaUsuario } from './referencias.js'
import { validarIdUsuario } from './validacao.js'
import { versaoDoDocumento } from './versao.js'

const LIMITE_PADRAO = 25
const LIMITE_MAXIMO = 50
const MAXIMO_DE_SETORES_NA_CONSULTA = 30

function normalizarLimite(limite) {
  if (limite === undefined) {
    return LIMITE_PADRAO
  }

  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO) {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'limite inválido')
  }

  return limite
}

function podeGerenciar(executor) {
  return executor.capabilities[CAP.USUARIOS_GERENCIAR] === true
}

function resumirUsuario({ executor, snapshot }) {
  const usuario = snapshot.data()

  return {
    id_usuario: snapshot.id,
    nome_completo: usuario.nome_completo,
    cargo: usuario.cargo,
    ativo: usuario.ativo,
    pode_detalhar:
      podeGerenciar(executor) && alvoDentroDoEscopo(executor.setores, usuario.ids_setor),
  }
}

export async function listarUsuarios({ db, executor }, entrada) {
  const limite = normalizarLimite(entrada?.limite)

  if (executor.setores.length > MAXIMO_DE_SETORES_NA_CONSULTA) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO, 'setores acima do limite da consulta')
  }

  let consulta = db
    .collection(COLECAO_USUARIOS)
    .where('ids_setor', 'array-contains-any', executor.setores)
    .orderBy('nome_completo')
    .orderBy(FieldPath.documentId())
    .limit(limite + 1)

  if (entrada?.cursor) {
    const { nomeCompleto, idUsuario } = decodificarCursor(entrada.cursor)
    consulta = consulta.startAfter(nomeCompleto, idUsuario)
  }

  const { docs } = await consulta.get()
  const temProximaPagina = docs.length > limite
  const pagina = docs.slice(0, limite)
  const itens = pagina.map((snapshot) => resumirUsuario({ executor, snapshot }))
  const ultimo = pagina.at(-1)

  return {
    itens,
    proximo_cursor:
      temProximaPagina && ultimo
        ? codificarCursor({ nomeCompleto: ultimo.data().nome_completo, idUsuario: ultimo.id })
        : null,
  }
}

export async function detalharUsuario({ db, executor }, entrada) {
  const idUsuario = validarIdUsuario(entrada?.id_usuario)
  const snapshot = await referenciaUsuario(db, idUsuario).get()

  if (!snapshot.exists || !alvoDentroDoEscopo(executor.setores, snapshot.data().ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  const usuario = snapshot.data()

  return {
    id_usuario: idUsuario,
    nome_completo: usuario.nome_completo,
    email: usuario.email,
    celular: usuario.celular,
    comum_congregacao: usuario.comum_congregacao,
    cargo: usuario.cargo,
    ativo: usuario.ativo,
    ids_setor: usuario.ids_setor,
    capabilities: usuario.capabilities,
    versao: versaoDoDocumento(usuario),
    operacao_pendente: Boolean(usuario.operacao_pendente),
  }
}

export async function listarSetoresElegiveis({ db, executor }) {
  const snapshots = await Promise.all(
    executor.setores.map((idSetor) => referenciaSetor(db, idSetor).get()),
  )

  return snapshots
    .filter((snapshot) => snapshot.exists && snapshot.data().ativo === true)
    .map((snapshot) => ({ id_setor: snapshot.id, nome: snapshot.data().nome }))
}
