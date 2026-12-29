import { setDoc, doc } from 'firebase/firestore'

export const AUTH_TIME_PADRAO = 1

export function contextoAutenticado(testEnv, uid, claims = {}) {
  return testEnv.authenticatedContext(uid, { auth_time: AUTH_TIME_PADRAO, ...claims })
}

export async function semearUsuariosParaStorage(testEnv, ativosPorUid) {
  await testEnv.clearFirestore()
  await testEnv.withSecurityRulesDisabled(async (contexto) => {
    const db = contexto.firestore()
    for (const [uid, ativo] of Object.entries(ativosPorUid)) {
      await setDoc(doc(db, 'usuarios', uid), { ativo, sessao_valida_desde: 0 })
    }
  })
}
