// Repositório da subcoleção `usuarios/{uid}/fcm_ids/{fid}` (Spec 25 §3).
// Um documento por instalação de browser; o ID do documento é o próprio FID e o
// único campo é `data_atualizacao`. O cliente só grava e remove (sem leitura nem
// listener: a Cloud Function lê via Admin SDK).
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore'
import { db } from '@/servicos/firebase'

function referenciaFid(idUsuario, fid) {
  return doc(db, 'usuarios', idUsuario, 'fcm_ids', fid)
}

// Cria ou atualiza o registro da instalação (uma escrita por sincronização).
export async function gravarFid(idUsuario, fid) {
  await setDoc(referenciaFid(idUsuario, fid), { data_atualizacao: serverTimestamp() })
}

export async function removerFid(idUsuario, fid) {
  await deleteDoc(referenciaFid(idUsuario, fid))
}
