import { FieldPath } from 'firebase-admin/firestore'
import { CODIGO, ErroUsuarios } from './erros.js'
import { atendeBusca, TETO_DE_DOCUMENTOS_NA_BUSCA, validarBusca } from './busca.js'
import { compartilhaSetor } from './escopo.js'
import { codificarCursor, decodificarCursor } from './cursor.js'
import { COLECAO_USUARIOS } from './executor.js'
import { validarOrdenacao } from './ordenacao.js'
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

function resumirUsuario(snapshot) {
  const usuario = snapshot.data()

  return {
    id_usuario: snapshot.id,
    nome_completo: usuario.nome_completo,
    cargo: usuario.cargo,
    ativo: usuario.ativo,
  }
}

function aplicarCursor({ consulta, cursor, ordenacao }) {
  const { campo, direcao, valor, idUsuario } = decodificarCursor(cursor)

  if (campo !== ordenacao.campo || direcao !== ordenacao.direcao) {
    throw new ErroUsuarios(CODIGO.VALIDACAO, 'cursor não corresponde à ordenação')
  }

  return consulta.startAfter(valor, idUsuario)
}

export async function listarUsuarios({ db, executor }, entrada) {
  const limite = normalizarLimite(entrada?.limite)
  const ordenacao = validarOrdenacao({
    ordenarPor: entrada?.ordenar_por,
    direcao: entrada?.direcao,
  })

  if (executor.setores.length > MAXIMO_DE_SETORES_NA_CONSULTA) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO, 'setores acima do limite da consulta')
  }

  const busca = validarBusca(entrada)
  const escopo = db
    .collection(COLECAO_USUARIOS)
    .where('ids_setor', 'array-contains-any', executor.setores)
  const ordenada = escopo
    .orderBy(ordenacao.campo, ordenacao.direcao)
    .orderBy(FieldPath.documentId(), ordenacao.direcao)

  const montarProximoCursor = (ultimo) =>
    codificarCursor({
      campo: ordenacao.campo,
      direcao: ordenacao.direcao,
      valor: ultimo.data()[ordenacao.campo],
      idUsuario: ultimo.id,
    })

  if (busca) {
    const { docs } = await ordenada.limit(TETO_DE_DOCUMENTOS_NA_BUSCA + 1).get()

    if (docs.length > TETO_DE_DOCUMENTOS_NA_BUSCA) {
      throw new ErroUsuarios(
        CODIGO.VALIDACAO,
        'busca abrange usuários demais; use a listagem sem busca',
      )
    }

    const filtrados = docs.filter((doc) => atendeBusca(doc, busca))
    let inicio = 0

    if (entrada?.cursor) {
      const { campo, direcao, idUsuario } = decodificarCursor(entrada.cursor)

      if (campo !== ordenacao.campo || direcao !== ordenacao.direcao) {
        throw new ErroUsuarios(CODIGO.VALIDACAO, 'cursor não corresponde à ordenação')
      }

      const posicao = docs.findIndex((doc) => doc.id === idUsuario)

      if (posicao === -1) {
        throw new ErroUsuarios(CODIGO.VALIDACAO, 'cursor inválido')
      }

      // O cursor aponta para um item da lista completa; retoma no primeiro filtrado depois dele.
      inicio = filtrados.findIndex((doc) => docs.indexOf(doc) > posicao)
      if (inicio === -1) {
        inicio = filtrados.length
      }
    }

    const pagina = filtrados.slice(inicio, inicio + limite)
    const temProximaPagina = inicio + limite < filtrados.length

    return {
      itens: pagina.map(resumirUsuario),
      proximo_cursor: temProximaPagina ? montarProximoCursor(pagina.at(-1)) : null,
      total: filtrados.length,
    }
  }

  let consulta = ordenada.limit(limite + 1)

  if (entrada?.cursor) {
    consulta = aplicarCursor({ consulta, cursor: entrada.cursor, ordenacao })
  }

  const [{ docs }, contagem] = await Promise.all([consulta.get(), escopo.count().get()])
  const temProximaPagina = docs.length > limite
  const pagina = docs.slice(0, limite)
  const ultimo = pagina.at(-1)

  return {
    itens: pagina.map(resumirUsuario),
    proximo_cursor: temProximaPagina && ultimo ? montarProximoCursor(ultimo) : null,
    total: contagem.data().count,
  }
}

async function nomearSetores({ db, idsSetor }) {
  const snapshots = await Promise.all(idsSetor.map((idSetor) => referenciaSetor(db, idSetor).get()))

  return snapshots.map((snapshot) => ({
    id_setor: snapshot.id,
    nome: snapshot.exists ? snapshot.data().nome : snapshot.id,
  }))
}

export async function detalharUsuario({ db, executor }, entrada) {
  const idUsuario = validarIdUsuario(entrada?.id_usuario)
  const snapshot = await referenciaUsuario(db, idUsuario).get()

  if (!snapshot.exists || !compartilhaSetor(executor.setores, snapshot.data().ids_setor)) {
    throw new ErroUsuarios(CODIGO.ESCOPO_NEGADO)
  }

  const usuario = snapshot.data()
  const setores = await nomearSetores({ db, idsSetor: usuario.ids_setor })

  return {
    id_usuario: idUsuario,
    nome_completo: usuario.nome_completo,
    email: usuario.email,
    celular: usuario.celular,
    comum_congregacao: usuario.comum_congregacao,
    cargo: usuario.cargo,
    ativo: usuario.ativo,
    setores,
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
