<template>
  <div class="switch" :class="{ 'switch--desabilitado': disabled }">
    <button
      type="button"
      role="switch"
      class="switch__botao"
      :aria-checked="modelValue ? 'true' : 'false'"
      :aria-describedby="descricao ? idDescricao : undefined"
      :disabled="disabled"
      @click="alternar"
    >
      <span class="switch__textos">
        <span class="switch__rotulo">{{ rotulo }}</span>
        <span v-if="descricao" :id="idDescricao" class="switch__descricao">{{ descricao }}</span>
      </span>
      <span class="switch__estado">
        <span
          class="switch__trilho"
          :class="{ 'switch__trilho--ativo': modelValue }"
          aria-hidden="true"
        >
          <span class="switch__indicador"></span>
        </span>
        <span class="switch__texto">{{ modelValue ? textoAtivado : textoDesativado }}</span>
      </span>
    </button>
  </div>
</template>

<script setup>
import { useId } from 'vue'

const props = defineProps({
  modelValue: Boolean,
  rotulo: { type: String, required: true },
  descricao: String,
  disabled: Boolean,
  textoAtivado: { type: String, default: 'Ativado' },
  textoDesativado: { type: String, default: 'Desativado' },
})
const emit = defineEmits(['update:modelValue'])

const idDescricao = useId()

function alternar() {
  emit('update:modelValue', !props.modelValue)
}
</script>

<style scoped>
.switch__botao {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--espaco-md);
  width: 100%;
  min-height: 44px;
  padding: var(--espaco-sm) 0;
  border: none;
  background: none;
  font: inherit;
  color: var(--cor-texto);
  text-align: left;
  cursor: pointer;
}
.switch__textos {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-xs);
  min-width: 0;
}
.switch__rotulo {
  font-size: var(--fonte-tamanho-md);
  font-weight: 600;
}
.switch__descricao {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.switch__estado {
  display: flex;
  align-items: center;
  gap: var(--espaco-sm);
  flex-shrink: 0;
}
.switch__texto {
  min-width: 5.5em;
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  color: var(--cor-texto-suave);
}
.switch__trilho {
  display: inline-flex;
  align-items: center;
  width: 44px;
  height: 24px;
  padding: 2px;
  border: 1px solid var(--cor-borda);
  border-radius: 999px;
  background: var(--cor-superficie);
}
.switch__trilho--ativo {
  background: var(--cor-primaria);
  border-color: var(--cor-primaria);
}
.switch__indicador {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--cor-texto-suave);
  transition: transform var(--dur-2) var(--ease-standard);
}
.switch__trilho--ativo .switch__indicador {
  background: var(--cor-superficie);
  transform: translateX(20px);
}
.switch--desabilitado .switch__botao {
  cursor: not-allowed;
  opacity: 0.85;
}
.switch--desabilitado .switch__rotulo,
.switch--desabilitado .switch__descricao,
.switch--desabilitado .switch__texto {
  color: var(--cor-desabilitado-texto);
}
.switch--desabilitado .switch__trilho {
  background: var(--cor-desabilitado-fundo);
  border-color: var(--cor-desabilitado-borda);
  border-style: dashed;
}
.switch--desabilitado .switch__indicador {
  background: var(--cor-desabilitado-texto);
}
</style>
