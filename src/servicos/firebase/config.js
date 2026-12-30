export const MODOS_APP = {
  EMULADOR: 'emulador',
  PRODUCAO: 'producao',
}

const VALOR_EMULADOR_LOCAL = 'emulador-local'
const PROJETO_EMULADOR = 'sec-musical-mvp'
const BUCKET_EMULADOR = `${PROJETO_EMULADOR}.firebasestorage.app`

export const MODO_APP =
  import.meta.env.VITE_APP_MODE === MODOS_APP.PRODUCAO ? MODOS_APP.PRODUCAO : MODOS_APP.EMULADOR

export const usarEmuladores = MODO_APP === MODOS_APP.EMULADOR

const configuracaoEmulador = {
  apiKey: VALOR_EMULADOR_LOCAL,
  authDomain: VALOR_EMULADOR_LOCAL,
  projectId: PROJETO_EMULADOR,
  storageBucket: BUCKET_EMULADOR,
  messagingSenderId: VALOR_EMULADOR_LOCAL,
  appId: VALOR_EMULADOR_LOCAL,
  measurementId: VALOR_EMULADOR_LOCAL,
}

const configuracaoProducao = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
}

export const firebaseConfig = usarEmuladores ? configuracaoEmulador : configuracaoProducao

export const vapidKeyFcm = usarEmuladores
  ? undefined
  : import.meta.env.VITE_FIREBASE_VAPID_KEY || undefined
