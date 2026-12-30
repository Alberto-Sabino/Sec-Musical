// Adaptador do FCM Web para o ciclo de vida de notificações (casos_de_uso/notificacoesFcm.js).
// Usa o fluxo por FID (register, onRegistered, onUnregistered, unregister), nunca getToken.
// `firebase/messaging` é importado sob demanda para não pesar o bundle inicial nem quebrar
// browsers sem suporte.
import { app } from './index'
import { vapidKeyFcm, usarEmuladores } from './config'

let moduloPromise = null
let sdkPromise = null

function carregarModulo() {
  if (!moduloPromise) {
    moduloPromise = import('firebase/messaging')
    moduloPromise.catch(() => {
      moduloPromise = null
    })
  }
  return moduloPromise
}

// getMessaging falha em browsers sem suporte; só chamar depois de `suportado()` ser verdadeiro.
function carregarSdk() {
  if (!sdkPromise) {
    sdkPromise = carregarModulo().then((m) => ({ m, messaging: m.getMessaging(app) }))
    sdkPromise.catch(() => {
      sdkPromise = null
    })
  }
  return sdkPromise
}

function temApisDoBrowser() {
  return (
    typeof window !== 'undefined' &&
    window.isSecureContext === true &&
    'Notification' in window &&
    'serviceWorker' in window.navigator &&
    'PushManager' in window
  )
}

export function criarPortasMensageria() {
  return {
    async suportado() {
      if (usarEmuladores || !temApisDoBrowser()) {
        return false
      }
      const m = await carregarModulo()
      return m.isSupported()
    },

    permissao() {
      return typeof window !== 'undefined' && 'Notification' in window
        ? window.Notification.permission
        : 'indisponivel'
    },

    solicitarPermissao() {
      return window.Notification.requestPermission()
    },

    async registrar() {
      const { m, messaging } = await carregarSdk()
      await m.register(messaging, vapidKeyFcm ? { vapidKey: vapidKeyFcm } : undefined)
    },

    async desregistrar() {
      const { m, messaging } = await carregarSdk()
      await m.unregister(messaging)
    },

    async aoRegistrar(callback) {
      const { m, messaging } = await carregarSdk()
      return m.onRegistered(messaging, callback)
    },

    async aoDesregistrar(callback) {
      const { m, messaging } = await carregarSdk()
      return m.onUnregistered(messaging, callback)
    },

    async aoReceberMensagem(callback) {
      const { m, messaging } = await carregarSdk()
      return m.onMessage(messaging, callback)
    },
  }
}
