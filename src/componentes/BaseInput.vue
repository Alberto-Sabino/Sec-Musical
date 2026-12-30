<template>
  <label class="campo">
    <span v-if="rotulo" class="campo__rotulo"
      >{{ rotulo
      }}<span v-if="obrigatorio" class="campo__obrigatorio" aria-hidden="true"> *</span></span
    >
    <input
      class="campo__controle"
      :class="{ 'campo__controle--erro': erro }"
      :type="type"
      :value="modelValue"
      :placeholder="placeholder"
      :autocomplete="autocomplete"
      :disabled="disabled"
      :inputmode="inputmode"
      :aria-required="obrigatorio ? 'true' : undefined"
      :aria-invalid="erro ? 'true' : undefined"
      @input="aoDigitar"
      @blur="$emit('blur')"
    />
    <span v-if="erro" class="campo__erro">{{ erro }}</span>
  </label>
</template>

<script setup>
import { nextTick } from 'vue'

const props = defineProps({
  modelValue: { type: [String, Number], default: '' },
  rotulo: String,
  placeholder: String,
  autocomplete: String,
  type: { type: String, default: 'text' },
  erro: String,
  disabled: Boolean,
  // Marca o campo como obrigatório (asterisco na label + aria-required).
  obrigatorio: Boolean,
  inputmode: String,
})
const emit = defineEmits(['update:modelValue', 'blur'])

// Se o pai reformatar o valor (ex.: máscara) e o resultado for igual ao anterior,
// o Vue não reescreve o DOM; este ajuste devolve ao input o valor do modelo.
function aoDigitar(evento) {
  const elemento = evento.target
  emit('update:modelValue', elemento.value)
  nextTick(() => {
    const esperado = String(props.modelValue ?? '')
    if (elemento.value !== esperado) {
      elemento.value = esperado
    }
  })
}
</script>

<style scoped>
.campo {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-xs);
}
.campo__rotulo {
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  color: var(--cor-texto-suave);
}
.campo__controle {
  min-height: 44px;
  padding: 0 var(--espaco-md);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  font-size: var(--fonte-tamanho-md);
  background: var(--cor-superficie);
  color: var(--cor-texto);
}
.campo__controle:focus {
  outline: none;
  border-color: var(--cor-primaria);
}
.campo__controle:disabled {
  background: var(--cor-desabilitado-fundo);
  color: var(--cor-desabilitado-texto);
  border-color: var(--cor-desabilitado-borda);
  border-style: dashed;
  cursor: not-allowed;
  opacity: 0.85;
}
.campo__controle--erro {
  border-color: var(--cor-erro);
}
.campo__obrigatorio {
  color: var(--cor-erro);
}
.campo__erro {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-erro);
}
</style>
