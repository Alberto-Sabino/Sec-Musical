import { COLECAO_USUARIOS } from './executor.js'

export const referenciaUsuario = (db, idUsuario) => db.collection(COLECAO_USUARIOS).doc(idUsuario)
export const referenciaOperacao = (db, idOperacao) =>
  db.collection('usuarios_operacoes').doc(idOperacao)
export const referenciaGovernanca = (db) => db.collection('governanca').doc('usuarios')
export const referenciaSetor = (db, idSetor) => db.collection('setores').doc(idSetor)
