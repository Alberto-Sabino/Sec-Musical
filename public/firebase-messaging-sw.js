/* Service Worker do FCM: arquivo estático servido na raiz do site (Spec 25 §4 e §1.4).
 *
 * Carrega o SDK compat por importScripts porque um Service Worker sem bundler não tem
 * outra opção e o Firefox não suporta Service Worker em módulo. O app em src/ é modular.
 *
 * Manter em sincronia (tests/unit/serviceWorkerFcm.test.js falha se divergir):
 *   - a versão do SDK abaixo e a de `firebase` no package-lock.json;
 *   - a configuração pública abaixo e a do .env.prod.
 */
importScripts('https://www.gstatic.com/firebasejs/13.1.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/13.1.0/firebase-messaging-compat.js')

firebase.initializeApp({
  apiKey: 'AIzaSyAZJ08Ct-k8Gf9tHEaBxkQCAf_j1bsfIxU',
  authDomain: 'sec-musical-mvp.firebaseapp.com',
  projectId: 'sec-musical-mvp',
  storageBucket: 'sec-musical-mvp.firebasestorage.app',
  messagingSenderId: '875957445341',
  appId: '1:875957445341:web:8969930ba6d61a5ba07134',
})
;(function () {
  'use strict'

  var EVENTOS = ['criada', 'assumida', 'concluida']
  var PADRAO_ID_SOLICITACAO = /^[A-Za-z0-9]{1,64}$/
  // Contrato com a página (src/servicos/casos_de_uso/destinoNotificacao.js).
  var TIPO_MENSAGEM_ABRIR = 'portal-musical:abrir-solicitacao'
  var PARAM_ABRIR_SOLICITACAO = 'abrir_solicitacao'

  function lerNotificacao(data) {
    if (!data || typeof data !== 'object') {
      return null
    }
    if (EVENTOS.indexOf(data.evento) === -1) {
      return null
    }
    if (
      typeof data.id_solicitacao !== 'string' ||
      !PADRAO_ID_SOLICITACAO.test(data.id_solicitacao)
    ) {
      return null
    }
    if (typeof data.titulo !== 'string' || data.titulo.length === 0) {
      return null
    }
    return {
      evento: data.evento,
      idSolicitacao: data.id_solicitacao,
      titulo: data.titulo.slice(0, 120),
      corpo: typeof data.corpo === 'string' ? data.corpo.slice(0, 400) : '',
    }
  }

  // Atualização imediata do próprio worker.
  self.addEventListener('install', function () {
    self.skipWaiting()
  })
  self.addEventListener('activate', function (event) {
    event.waitUntil(self.clients.claim())
  })

  // Mensagem recebida com o app em segundo plano (com o app em primeiro plano, o SDK
  // entrega à página e o componente NotificacaoFcm.vue a exibe).
  var messaging = firebase.messaging()
  messaging.onBackgroundMessage(function (payload) {
    var n = lerNotificacao(payload && payload.data)
    if (!n) {
      return undefined
    }
    return self.registration.showNotification(n.titulo, {
      body: n.corpo,
      tag: n.evento + ':' + n.idSolicitacao,
      data: { id_solicitacao: n.idSolicitacao, evento: n.evento },
    })
  })

  // Clique: foca uma janela do app já aberta e pede a ela que abra a solicitação
  // (respeita guards, perda de formulário e troca de setor); sem janela aberta, abre
  // uma nova com o id na URL. O destino real é decidido pela página, a partir do
  // documento da solicitação — nunca pelo payload.
  self.addEventListener('notificationclick', function (event) {
    event.notification.close()
    var dados = event.notification.data || {}
    var id = dados.id_solicitacao
    if (typeof id !== 'string' || !PADRAO_ID_SOLICITACAO.test(id)) {
      return
    }

    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (lista) {
        var origem = self.location.origin
        for (var i = 0; i < lista.length; i += 1) {
          var janela = lista[i]
          if (janela.url.indexOf(origem) === 0) {
            janela.postMessage({ tipo: TIPO_MENSAGEM_ABRIR, id_solicitacao: id })
            return janela.focus()
          }
        }
        return self.clients.openWindow(
          '/?' + PARAM_ABRIR_SOLICITACAO + '=' + encodeURIComponent(id),
        )
      }),
    )
  })
})()
