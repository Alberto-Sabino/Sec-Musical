<template>
  <div class="fcm" aria-live="polite">
    <Transition name="fade-slide-up">
      <section v-if="notificacao" :key="notificacao.chave" class="fcm__card" role="status">
        <button
          type="button"
          class="fcm__corpo"
          :aria-label="`Abrir solicitação: ${notificacao.titulo}`"
          @click="emit('abrir', notificacao)"
        >
          <component :is="icone" class="fcm__icone" aria-hidden="true" />
          <span class="fcm__texto">
            <span class="fcm__titulo">{{ notificacao.titulo }}</span>
            <span v-for="(linha, i) in notificacao.linhas" :key="i" class="fcm__linha">{{
              linha
            }}</span>
          </span>
        </button>
        <button
          type="button"
          class="fcm__fechar"
          aria-label="Fechar notificação"
          @click="emit('fechar')"
        >
          ×
        </button>
      </section>
    </Transition>

    <Transition name="fade-slide-up">
      <div v-if="aviso" class="fcm__aviso" role="alert">
        <span>{{ aviso }}</span>
        <button
          type="button"
          class="fcm__fechar"
          aria-label="Fechar aviso"
          @click="emit('fechar-aviso')"
        >
          ×
        </button>
      </div>
    </Transition>
  </div>
</template>

<script setup>
// Notificação FCM recebida com o app em primeiro plano (Spec 25 §7). Componente
// próprio e apresentacional, distinto de MensagemFeedback: recebe o conteúdo já
// pronto (título e linhas vêm do servidor, o mesmo texto do Service Worker) e emite
// eventos. Quem navega é o App.vue, para respeitar guards e troca de setor.
import { computed, watch, onBeforeUnmount } from 'vue'
import { iconeTipoSolicitacao } from '@/modulos/solicitacoes/apresentacaoTipos'

const DURACAO_MS = 10000

const props = defineProps({
  // { chave, evento, idSolicitacao, tipo, titulo, linhas[] } ou null
  notificacao: { type: Object, default: null },
  aviso: { type: String, default: '' },
})
const emit = defineEmits(['abrir', 'fechar', 'fechar-aviso'])

const icone = computed(() => iconeTipoSolicitacao(props.notificacao?.tipo))

let temporizador = null

function limpar() {
  if (temporizador !== null) {
    window.clearTimeout(temporizador)
    temporizador = null
  }
}

watch(
  () => props.notificacao?.chave,
  (chave) => {
    limpar()
    if (chave) {
      temporizador = window.setTimeout(() => emit('fechar'), DURACAO_MS)
    }
  },
  { immediate: true },
)

onBeforeUnmount(limpar)
</script>

<style scoped>
.fcm {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + var(--espaco-sm));
  left: 0;
  right: 0;
  z-index: 150;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--espaco-sm);
  padding: 0 var(--espaco-md);
  pointer-events: none; /* só os cartões capturam toque */
}
.fcm__card,
.fcm__aviso {
  pointer-events: auto;
  display: flex;
  align-items: stretch;
  width: 100%;
  max-width: 420px;
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-lg);
  box-shadow: 0 6px 20px rgba(28, 36, 48, 0.18);
}
.fcm__corpo {
  flex: 1;
  display: flex;
  align-items: flex-start;
  gap: var(--espaco-md);
  min-height: 44px;
  padding: var(--espaco-md);
  background: none;
  border: none;
  border-radius: var(--raio-lg);
  text-align: left;
  color: var(--cor-texto);
  cursor: pointer;
}
.fcm__icone {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  color: var(--cor-primaria);
}
.fcm__texto {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-xs);
  min-width: 0;
}
.fcm__titulo {
  font-weight: 600;
  font-size: var(--fonte-tamanho-md);
}
.fcm__linha {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
  overflow-wrap: anywhere;
}
.fcm__fechar {
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
  background: none;
  border: none;
  font-size: 1.5rem;
  line-height: 1;
  color: var(--cor-texto-suave);
  cursor: pointer;
}
.fcm__aviso {
  align-items: center;
  padding-left: var(--espaco-md);
  color: var(--cor-erro);
  background: var(--cor-erro-fundo);
  font-size: var(--fonte-tamanho-sm);
}
.fcm__aviso span {
  flex: 1;
}
</style>
