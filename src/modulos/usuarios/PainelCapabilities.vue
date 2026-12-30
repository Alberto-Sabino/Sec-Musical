<template>
  <div class="painel">
    <fieldset
      v-for="grupo in GRUPOS_CAPABILITIES"
      :key="grupo.titulo"
      class="painel__grupo"
      :disabled="disabled"
    >
      <legend class="painel__titulo">{{ grupo.titulo }}</legend>
      <div v-for="capability in grupo.capabilities" :key="capability.chave" class="painel__item">
        <BaseSwitch
          :model-value="modelValue[capability.chave] === true"
          :rotulo="capability.rotulo"
          :descricao="capability.descricao"
          :disabled="disabled || estaBloqueada(capability.chave)"
          @update:model-value="alterar(capability.chave, $event)"
        />
        <p v-if="capability.impactoAdministrativo" class="painel__aviso">
          Impacto administrativo/global
        </p>
        <p v-if="estaBloqueada(capability.chave) && mensagemBloqueio" class="painel__bloqueio">
          {{ mensagemBloqueio }}
        </p>
      </div>
    </fieldset>
  </div>
</template>

<script setup>
import BaseSwitch from '../../componentes/BaseSwitch.vue'
import { CAP } from '../../enums/capabilities.js'
import { GRUPOS_CAPABILITIES } from '../../servicos/casos_de_uso/usuarios.js'

const props = defineProps({
  modelValue: { type: Object, required: true },
  disabled: Boolean,
  bloquearGestaoDeUsuarios: Boolean,
  mensagemBloqueio: String,
})
const emit = defineEmits(['update:modelValue'])

function estaBloqueada(chave) {
  return props.bloquearGestaoDeUsuarios && chave === CAP.USUARIOS_GERENCIAR
}

function alterar(chave, ativo) {
  emit('update:modelValue', { ...props.modelValue, [chave]: ativo })
}
</script>

<style scoped>
.painel {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-lg);
}
.painel__grupo {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-sm);
  min-width: 0;
  margin: 0;
  padding: 0;
  border: none;
}
.painel__titulo {
  padding: 0;
  margin-bottom: var(--espaco-sm);
  font-size: var(--fonte-tamanho-lg);
  font-weight: 600;
  color: var(--cor-texto);
}
.painel__item {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-xs);
  padding-bottom: var(--espaco-sm);
  border-bottom: 1px solid var(--cor-borda);
}
.painel__aviso {
  align-self: flex-start;
  margin: 0;
  padding: var(--espaco-xs) var(--espaco-sm);
  border-radius: var(--raio-sm);
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  color: var(--cor-texto);
  background: var(--cor-alerta-fundo);
}
.painel__bloqueio {
  margin: 0;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-info);
}
</style>
