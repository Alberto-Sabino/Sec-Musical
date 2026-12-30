<template>
  <div class="campos">
    <BaseInput
      :model-value="modelValue.nome_completo"
      rotulo="Nome completo"
      obrigatorio
      :erro="erros.nome_completo"
      :disabled="disabled"
      @update:model-value="alterar('nome_completo', $event)"
      @blur="emit('tocar', 'nome_completo')"
    />
    <BaseInput
      :model-value="modelValue.email"
      type="email"
      rotulo="E-mail"
      obrigatorio
      :erro="erros.email"
      :disabled="disabled"
      @update:model-value="alterar('email', $event)"
      @blur="emit('tocar', 'email')"
    />
    <BaseInput
      :model-value="modelValue.celular"
      type="tel"
      inputmode="numeric"
      placeholder="(11) 91234-5678"
      rotulo="Celular"
      obrigatorio
      :erro="erros.celular"
      :disabled="disabled"
      @update:model-value="alterar('celular', formatarCelular($event))"
      @blur="emit('tocar', 'celular')"
    />
    <BaseInput
      :model-value="modelValue.comum_congregacao"
      rotulo="Comum congregação"
      obrigatorio
      :erro="erros.comum_congregacao"
      :disabled="disabled"
      @update:model-value="alterar('comum_congregacao', $event)"
      @blur="emit('tocar', 'comum_congregacao')"
    />
    <BaseInput
      :model-value="modelValue.cargo"
      rotulo="Cargo"
      obrigatorio
      :erro="erros.cargo"
      :disabled="disabled"
      @update:model-value="alterar('cargo', $event)"
      @blur="emit('tocar', 'cargo')"
    />
    <SeletorSetores
      v-if="escolherSetores"
      :model-value="modelValue.ids_setor"
      :opcoes="opcoesSetor"
      :erro="erros.ids_setor"
      :disabled="disabled"
      @update:model-value="alterar('ids_setor', $event)"
      @tocar="emit('tocar', 'ids_setor')"
    />
  </div>
</template>

<script setup>
import BaseInput from '../../componentes/BaseInput.vue'
import { formatarCelular } from '@/servicos/casos_de_uso/usuarios'
import SeletorSetores from './SeletorSetores.vue'

const props = defineProps({
  modelValue: { type: Object, required: true },
  erros: { type: Object, default: () => ({}) },
  escolherSetores: Boolean,
  opcoesSetor: { type: Array, default: () => [] },
  disabled: Boolean,
})
// `tocar` avisa o pai que o campo foi visitado (blur). A partir daí o erro do campo
// acompanha a digitação em tempo real.
const emit = defineEmits(['update:modelValue', 'tocar'])

function alterar(campo, valor) {
  emit('update:modelValue', { ...props.modelValue, [campo]: valor })
}
</script>

<style scoped>
.campos {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
}
</style>
