<template>
  <div class="app" :class="{ 'app--com-barra': mostrarBarra }">
    <router-view v-slot="{ Component }">
      <Transition name="route-fade" mode="out-in">
        <component :is="Component" />
      </Transition>
    </router-view>
    <BarraInferior v-if="mostrarBarra" />

    <!-- Notificação FCM em primeiro plano (Spec 25): componente próprio, montado uma vez. -->
    <NotificacaoFcm
      v-if="uidFcm"
      :notificacao="fcm.estado.notificacao"
      :aviso="fcm.estado.avisoDeFalhaAoAbrir"
      @abrir="abrirNotificacao"
      @fechar="fcm.dispensarNotificacao"
      @fechar-aviso="fcm.dispensarAviso"
    />

    <!-- Confirmação de saída de formulário com alterações não salvas (dirty-guard). -->
    <Transition name="fade" appear>
      <div
        v-if="confirmacaoSaida.aberta"
        class="saida"
        role="dialog"
        aria-modal="true"
        @click.self="responder(false)"
      >
        <Transition name="modal-pop" appear>
          <div
            ref="caixaSaida"
            class="saida__caixa"
            tabindex="-1"
            aria-label="Deseja mesmo sair dessa tela?"
          >
            <h2 class="saida__titulo">Deseja sair dessa tela?</h2>
            <p class="saida__mensagem">
              Existem alterações não salvas nesse formulário. Se você sair agora, elas serão
              descartadas.
            </p>
            <div class="saida__acoes acoes-responsivas">
              <BaseBotao variante="secundario" @click="responder(false)">Continuar aqui</BaseBotao>
              <BaseBotao variante="destrutivo" @click="responder(true)">Sair mesmo assim</BaseBotao>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BarraInferior from '@/componentes/BarraInferior.vue'
import BaseBotao from '@/componentes/BaseBotao.vue'
import NotificacaoFcm from '@/componentes/NotificacaoFcm.vue'
import { usarSessao } from '@/composables/usarSessao'
import { usarNotificacoesFcm } from '@/composables/usarNotificacoesFcm'
import { confirmacaoSaida, responderConfirmacaoSaida } from '@/composables/usarGuardaFormulario'
import { usarModalAcessivel } from '@/composables/usarModalAcessivel'

const route = useRoute()
const router = useRouter()
const { estado, definirSetorAtivo } = usarSessao()
const fcm = usarNotificacoesFcm()

// A barra aparece em toda a área autenticada; nunca na tela de login nem
// durante o primeiro acesso (Spec 20), em que a navegação global é bloqueada.
const mostrarBarra = computed(
  () =>
    estado.autenticado &&
    route.name !== 'login' &&
    route.meta?.requerAuth === true &&
    estado.contexto?.primeiro_acesso !== true,
)

// --- Notificações FCM (Spec 25 §2.1) ---------------------------------------
// O ciclo é dirigido por UM valor derivado: o UID quando há sessão com contexto
// válido e fora do primeiro acesso. Como é uma string, o watcher só dispara quando
// o valor muda (login, logout, troca de usuário). Refresh de token, navegação e
// re-render não o alteram, então não geram novo registro nem escritas.
const uidFcm = computed(() =>
  estado.autenticado && estado.usuarioAuth && estado.contexto?.primeiro_acesso !== true
    ? estado.usuarioAuth.uid
    : null,
)

watch(
  uidFcm,
  (uid, anterior) => {
    if (uid) {
      fcm.iniciar(uid)
    } else if (anterior) {
      fcm.encerrar({ remoto: false }) // sessão já encerrada: só limpeza local
    }
  },
  { immediate: true },
)

watch(
  () => estado.autenticado,
  (autenticado, anterior) => {
    if (anterior && !autenticado && route.meta?.requerAuth === true) {
      router.replace({ name: 'login' })
    }
  },
)

function abrirSolicitacaoPorId(idSolicitacao) {
  return fcm.abrirSolicitacao(idSolicitacao, {
    router,
    idUsuario: estado.contexto?.id_usuario,
    contexto: estado.contexto,
    setorAtivo: estado.setorAtivo,
    definirSetorAtivo,
  })
}

// Toque na notificação em primeiro plano.
function abrirNotificacao(notificacao) {
  fcm.dispensarNotificacao()
  abrirSolicitacaoPorId(notificacao.idSolicitacao)
}

// Clique em notificação em segundo plano: janela nova (id na URL, guardado até a
// sessão ficar pronta) ou janela já aberta (mensagem do Service Worker).
watch(
  () => uidFcm.value !== null,
  (pronto) => {
    if (pronto) {
      const id = fcm.consumirSolicitacaoPendente()
      if (id) {
        abrirSolicitacaoPorId(id)
      }
    }
  },
  { immediate: true },
)

const pararOuvinteSw = fcm.ouvirAberturasDoServiceWorker((id) => {
  if (uidFcm.value) {
    abrirSolicitacaoPorId(id)
  } else {
    fcm.guardarSolicitacaoPendente(id)
  }
})
onBeforeUnmount(pararOuvinteSw)

function responder(sair) {
  responderConfirmacaoSaida(sair)
}

// Acessibilidade da modal de saída: Esc equivale a "Continuar aqui" (ação segura).
const caixaSaida = ref(null)
usarModalAcessivel(
  computed(() => confirmacaoSaida.aberta),
  caixaSaida,
  () => responder(false),
)
</script>

<style scoped>
.app {
  min-height: 100vh;
}
/* Espaço para o conteúdo não ficar sob a barra fixa. */
.app--com-barra {
  padding-bottom: 84px;
}
/* Modal centralizada de confirmação de saída. */
.saida {
  position: fixed;
  inset: 0;
  background: rgba(28, 36, 48, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--espaco-md);
  z-index: 200;
}
.saida__caixa {
  background: var(--cor-superficie);
  border-radius: var(--raio-lg);
  padding: var(--espaco-lg);
  width: 100%;
  max-width: 420px;
}
.saida__titulo {
  margin: 0 0 var(--espaco-sm);
  font-size: var(--fonte-tamanho-lg);
}
.saida__mensagem {
  margin: 0 0 var(--espaco-lg);
  color: var(--cor-texto-suave);
  font-size: var(--fonte-tamanho-md);
}
/* Ordem: dispensar (secundária) à esquerda; destrutiva à direita. Layout responsivo via .acoes-responsivas. */
</style>
