<template>
  <div class="chips" role="radiogroup" :aria-label="rotuloGrupo">
    <button
      v-for="(opcao, indice) in opcoes"
      :key="opcao.valor"
      ref="botoes"
      type="button"
      role="radio"
      class="chips__chip"
      :class="{ 'chips__chip--selecionado': opcao.valor === modelValue }"
      :aria-checked="opcao.valor === modelValue ? 'true' : 'false'"
      :tabindex="indice === indiceFocavel ? 0 : -1"
      :disabled="disabled"
      @click="selecionar(opcao.valor)"
      @keydown="aoTeclar($event, indice)"
    >
      {{ opcao.rotulo }}
    </button>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  modelValue: { type: String, default: '' },
  opcoes: { type: Array, default: () => [] },
  rotuloGrupo: String,
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue'])

const botoes = ref([])

const indiceFocavel = computed(() => {
  const indiceSelecionado = props.opcoes.findIndex((opcao) => opcao.valor === props.modelValue)

  return indiceSelecionado === -1 ? 0 : indiceSelecionado
})

function selecionar(valor) {
  if (valor !== props.modelValue) {
    emit('update:modelValue', valor)
  }
}

function indiceDestino(tecla, indiceAtual) {
  const total = props.opcoes.length

  if (tecla === 'ArrowRight' || tecla === 'ArrowDown') {
    return (indiceAtual + 1) % total
  }

  if (tecla === 'ArrowLeft' || tecla === 'ArrowUp') {
    return (indiceAtual - 1 + total) % total
  }

  if (tecla === 'Home') {
    return 0
  }

  if (tecla === 'End') {
    return total - 1
  }

  return -1
}

function aoTeclar(evento, indiceAtual) {
  const destino = indiceDestino(evento.key, indiceAtual)

  if (destino === -1) {
    return
  }

  evento.preventDefault()
  selecionar(props.opcoes[destino].valor)
  botoes.value[destino]?.focus()
}
</script>

<style scoped>
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espaco-sm);
}
.chips__chip {
  min-height: 44px;
  padding: 0 var(--espaco-md);
  border: 1px solid var(--cor-borda);
  border-radius: 999px;
  background: var(--cor-superficie);
  color: var(--cor-texto);
  font: inherit;
  font-size: var(--fonte-tamanho-md);
  cursor: pointer;
}
.chips__chip:not(:disabled):hover {
  border-color: var(--cor-primaria);
}
.chips__chip--selecionado {
  background: var(--cor-primaria-clara);
  border-color: var(--cor-primaria);
  color: var(--cor-primaria);
  font-weight: 600;
}
.chips__chip:disabled {
  background: var(--cor-desabilitado-fundo);
  color: var(--cor-desabilitado-texto);
  border-color: var(--cor-desabilitado-borda);
  border-style: dashed;
  cursor: not-allowed;
  opacity: 0.85;
}
</style>
