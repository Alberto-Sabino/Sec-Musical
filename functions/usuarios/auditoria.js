import { FieldValue } from 'firebase-admin/firestore'
import { COLECAO_USUARIOS } from './executor.js'

const VERSAO_ESQUEMA_AUDITORIA = 1

export const ACAO_AUDITORIA_USUARIO = Object.freeze({
  CRIADO: 'criado',
  APLICADA: 'aplicada',
  CONCLUIDA: 'concluida',
  ABANDONADA: 'abandonada',
  CADASTRO_EDITADO: 'cadastro_editado',
  CLAIMS_SINCRONIZADOS: 'claims_sincronizados',
})

export function registrarEventoNaTransacao({ transacao, db, evento }) {
  const referencia = db
    .collection(COLECAO_USUARIOS)
    .doc(evento.alvo_uid)
    .collection('auditoria')
    .doc()

  transacao.create(referencia, {
    ...evento,
    registrado_em: FieldValue.serverTimestamp(),
    versao_esquema: VERSAO_ESQUEMA_AUDITORIA,
  })
}

export async function registrarEvento({ db, evento }) {
  await db
    .collection(COLECAO_USUARIOS)
    .doc(evento.alvo_uid)
    .collection('auditoria')
    .add({
      ...evento,
      registrado_em: FieldValue.serverTimestamp(),
      versao_esquema: VERSAO_ESQUEMA_AUDITORIA,
    })
}
