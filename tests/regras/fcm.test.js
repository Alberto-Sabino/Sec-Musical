// Testes das regras do Firestore para `usuarios/{uid}/fcm_ids/{fid}` (Spec 25).
// Executar com o emulador: `npm run test:rules` (via Docker, ver docs/guias/setup-local.md).
import { test, before, after, beforeEach } from 'node:test'
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing'
import { readFileSync } from 'node:fs'
import {
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  doc,
  collection,
  serverTimestamp,
} from 'firebase/firestore'
import { contextoAutenticado } from './contexto.js'

const PROJETO = 'sec-musical-mvp'
const UID_A = 'user_a'
const UID_B = 'user_b'
const UID_INATIVO = 'user_inativo'
const FID = 'cXuBq7dDQhKjlWAtP2oPZ-'

let testEnv

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  })
})

after(async () => {
  await testEnv.cleanup()
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const [uid, ativo] of [
      [UID_A, true],
      [UID_B, true],
      [UID_INATIVO, false],
    ]) {
      await setDoc(doc(db, 'usuarios', uid), {
        sessao_valida_desde: 0,
        ativo,
        ids_setor: ['setorA'],
        nome_completo: uid,
        capabilities: { solicitacoes_criar: true },
      })
    }
  })
})

function dbDe(uid) {
  return contextoAutenticado(testEnv, uid).firestore()
}

function refFid(db, uid, fid = FID) {
  return doc(db, 'usuarios', uid, 'fcm_ids', fid)
}

test('dono ativo cria o próprio FID com data_atualizacao = serverTimestamp', async () => {
  await assertSucceeds(setDoc(refFid(dbDe(UID_A), UID_A), { data_atualizacao: serverTimestamp() }))
})

test('dono ativo atualiza o próprio FID (nova sincronização)', async () => {
  const db = dbDe(UID_A)
  await assertSucceeds(setDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp() }))
  await assertSucceeds(setDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp() }))
  await assertSucceeds(updateDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp() }))
})

test('dono remove o próprio FID', async () => {
  const db = dbDe(UID_A)
  await assertSucceeds(setDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp() }))
  await assertSucceeds(deleteDoc(refFid(db, UID_A)))
})

test('usuário inativo não cria FID, mas pode remover o seu', async () => {
  const db = dbDe(UID_INATIVO)
  await assertFails(setDoc(refFid(db, UID_INATIVO), { data_atualizacao: serverTimestamp() }))
  await assertSucceeds(deleteDoc(refFid(db, UID_INATIVO)))
})

test('não autenticado não escreve nem remove FID', async () => {
  const db = testEnv.unauthenticatedContext().firestore()
  await assertFails(setDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp() }))
  await assertFails(deleteDoc(refFid(db, UID_A)))
})

test('usuário não cria, atualiza nem remove FID de outro usuário', async () => {
  const dbB = dbDe(UID_B)
  await assertFails(setDoc(refFid(dbB, UID_A), { data_atualizacao: serverTimestamp() }))

  await assertSucceeds(setDoc(refFid(dbDe(UID_A), UID_A), { data_atualizacao: serverTimestamp() }))
  await assertFails(updateDoc(refFid(dbB, UID_A), { data_atualizacao: serverTimestamp() }))
  await assertFails(deleteDoc(refFid(dbB, UID_A)))
})

test('campos estritos: sem campo extra, sem campo ausente, sem timestamp de cliente', async () => {
  const db = dbDe(UID_A)
  await assertFails(setDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp(), fid: FID }))
  await assertFails(setDoc(refFid(db, UID_A), { data_atualizacao: serverTimestamp(), token: 'x' }))
  await assertFails(setDoc(refFid(db, UID_A), {}))
  await assertFails(setDoc(refFid(db, UID_A), { outro_campo: serverTimestamp() }))
  await assertFails(setDoc(refFid(db, UID_A), { data_atualizacao: new Date() }))
  await assertFails(setDoc(refFid(db, UID_A), { data_atualizacao: 'agora' }))
})

test('formato do FID: rejeita caracteres inválidos e tamanho acima de 128', async () => {
  const db = dbDe(UID_A)
  await assertFails(
    setDoc(refFid(db, UID_A, 'fid.invalido'), { data_atualizacao: serverTimestamp() }),
  )
  await assertFails(
    setDoc(refFid(db, UID_A, 'fid com espaco'), { data_atualizacao: serverTimestamp() }),
  )
  await assertFails(
    setDoc(refFid(db, UID_A, 'a'.repeat(129)), { data_atualizacao: serverTimestamp() }),
  )
  await assertSucceeds(
    setDoc(refFid(db, UID_A, 'a'.repeat(128)), { data_atualizacao: serverTimestamp() }),
  )
})

test('cliente não lê FIDs, nem os próprios (a Function lê via Admin SDK)', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(refFid(ctx.firestore(), UID_A), { data_atualizacao: new Date() })
  })
  const db = dbDe(UID_A)
  await assertFails(getDoc(refFid(db, UID_A)))
  await assertFails(getDocs(collection(db, 'usuarios', UID_A, 'fcm_ids')))
})

test('a subcoleção não abre escrita no documento principal usuarios/{uid}', async () => {
  const db = dbDe(UID_A)
  await assertFails(updateDoc(doc(db, 'usuarios', UID_A), { ativo: false }))
  await assertFails(updateDoc(doc(db, 'usuarios', UID_A), { fcm: 'x' }))
  await assertFails(setDoc(doc(db, 'usuarios', 'novo_usuario'), { ativo: true }))
  await assertFails(deleteDoc(doc(db, 'usuarios', UID_A)))
})
