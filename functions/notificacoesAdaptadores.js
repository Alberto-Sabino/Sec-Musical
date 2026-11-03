// Adaptadores das portas de `processarEvento` sobre o Firestore e o Admin SDK. `db` e
// `messaging` são injetados para os testes verificarem as consultas sem emulador.
// Nenhuma varredura global; a única escrita é remover o documento de um FID inválido.
import { CAP } from './claims.js'

const COLECAO_USUARIOS = 'usuarios'
const SUBCOLECAO_FCM_IDS = 'fcm_ids'
const COLECAO_SETORES = 'setores'

// Administrador elegível = ativo, com solicitacoes_agir_setor e o setor em ids_setor,
// independentemente do setor ativo na interface (Spec 25 §6).
export function criarAdaptadores({ db, messaging }) {
  return {
    async listarAdminsElegiveis(idSetor, limite) {
      const snap = await db
        .collection(COLECAO_USUARIOS)
        .where('ids_setor', 'array-contains', idSetor)
        .where('ativo', '==', true)
        .where(`capabilities.${CAP.SOLICITACOES_AGIR_SETOR}`, '==', true)
        .select()
        .limit(limite + 1)
        .get()
      const todos = snap.docs.map((d) => d.id)
      return { uids: todos.slice(0, limite), truncado: todos.length > limite }
    },

    async listarFids(uid, limite) {
      const snap = await db
        .collection(COLECAO_USUARIOS)
        .doc(uid)
        .collection(SUBCOLECAO_FCM_IDS)
        .orderBy('data_atualizacao', 'desc')
        .select()
        .limit(limite + 1)
        .get()
      const todos = snap.docs.map((d) => d.id)
      return { fids: todos.slice(0, limite), truncado: todos.length > limite }
    },

    async obterNomeSetor(idSetor) {
      const snap = await db.collection(COLECAO_SETORES).doc(idSetor).get()
      return snap.exists ? snap.data()?.nome || null : null
    },

    // Converte BatchResponse do Admin SDK em [{ ok, codigo? }] alinhado à entrada.
    async enviarLote(mensagens) {
      const resposta = await messaging.sendEach(mensagens)
      return resposta.responses.map((r) => ({
        ok: r.success === true,
        codigo: r.success ? undefined : r.error?.code,
      }))
    },

    async removerFid(uid, fid) {
      await db
        .collection(COLECAO_USUARIOS)
        .doc(uid)
        .collection(SUBCOLECAO_FCM_IDS)
        .doc(fid)
        .delete()
    },
  }
}
