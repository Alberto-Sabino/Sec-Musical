<template>
  <Transition name="fade" appear>
    <div
      v-if="aberto"
      class="modal"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="idTitulo"
      @click.self="pedirFechamento"
    >
      <Transition name="modal-pop" appear>
        <div ref="caixa" class="modal__caixa" tabindex="-1">
          <header class="modal__cabecalho">
            <h2 :id="idTitulo" class="modal__titulo">{{ titulo }}</h2>
            <BaseBotao variante="secundario" :disabled="bloqueado" @click="pedirFechamento">
              Fechar
            </BaseBotao>
          </header>
          <div class="modal__corpo">
            <slot />
          </div>
          <footer v-if="$slots.rodape" class="modal__rodape acoes-responsivas">
            <slot name="rodape" />
          </footer>
        </div>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
import { ref, toRef, useId } from 'vue'
import BaseBotao from './BaseBotao.vue'
import { usarModalAcessivel } from '@/composables/usarModalAcessivel'

const props = defineProps({
  aberto: Boolean,
  titulo: { type: String, required: true },
  bloqueado: Boolean,
})
const emit = defineEmits(['fechar'])

const caixa = ref(null)
const idTitulo = useId()

function pedirFechamento() {
  if (!props.bloqueado) {
    emit('fechar')
  }
}

usarModalAcessivel(toRef(props, 'aberto'), caixa, pedirFechamento)
</script>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  background: rgba(28, 36, 48, 0.5);
  display: flex;
  align-items: flex-end;
  justify-content: center;
  padding: var(--espaco-md);
  z-index: 100;
}
.modal__caixa {
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 640px;
  max-height: 90dvh;
  background: var(--cor-superficie);
  border-radius: var(--raio-lg);
  overflow: hidden;
}
.modal__cabecalho {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--espaco-md);
  padding: var(--espaco-md) var(--espaco-lg);
  border-bottom: 1px solid var(--cor-borda);
}
.modal__titulo {
  margin: 0;
  font-size: var(--fonte-tamanho-lg);
}
.modal__corpo {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--espaco-md) var(--espaco-lg);
}
.modal__rodape {
  padding: var(--espaco-md) var(--espaco-lg);
  padding-bottom: calc(var(--espaco-md) + env(safe-area-inset-bottom));
  border-top: 1px solid var(--cor-borda);
}
@media (min-width: 600px) {
  .modal {
    align-items: center;
  }
}
</style>
