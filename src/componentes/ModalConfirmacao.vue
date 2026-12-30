<template>
  <Transition name="fade" appear>
    <div
      v-if="aberto"
      class="modal"
      role="dialog"
      aria-modal="true"
      :aria-labelledby="idTitulo"
      @click.self="$emit('cancelar')"
    >
      <Transition name="modal-pop" appear>
        <div ref="caixa" class="modal__caixa" tabindex="-1">
          <h2 :id="idTitulo" class="modal__titulo">{{ titulo }}</h2>
          <p v-if="mensagem" class="modal__mensagem">{{ mensagem }}</p>
          <slot />
          <div class="modal__acoes acoes-responsivas">
            <BaseBotao variante="secundario" @click="$emit('cancelar')">
              {{ rotuloCancelar }}
            </BaseBotao>
            <BaseBotao
              :variante="destrutivo ? 'destrutivo' : 'primario'"
              :carregando="carregando"
              @click="$emit('confirmar')"
            >
              {{ rotuloConfirmar }}
            </BaseBotao>
          </div>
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
  titulo: { type: String, default: 'Confirmar ação' },
  mensagem: String,
  rotuloConfirmar: { type: String, default: 'Confirmar' },
  rotuloCancelar: { type: String, default: 'Cancelar' },
  destrutivo: Boolean,
  carregando: Boolean,
})
const emit = defineEmits(['confirmar', 'cancelar'])

const caixa = ref(null)
const idTitulo = useId()
usarModalAcessivel(toRef(props, 'aberto'), caixa, () => emit('cancelar'))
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
  background: var(--cor-superficie);
  border-radius: var(--raio-lg);
  padding: var(--espaco-lg);
  width: 100%;
  max-width: 420px;
}
.modal__titulo {
  margin: 0 0 var(--espaco-sm);
  font-size: var(--fonte-tamanho-lg);
}
.modal__mensagem {
  margin: 0 0 var(--espaco-lg);
  color: var(--cor-texto-suave);
  font-size: var(--fonte-tamanho-md);
}
@media (min-width: 600px) {
  .modal {
    align-items: center;
  }
}
</style>
