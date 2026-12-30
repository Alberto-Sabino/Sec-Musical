<template>
  <button type="button" class="alternar" :aria-label="rotulo" :title="rotulo" @click="alternar">
    <IconeAlternarVisao class="alternar__icone" />
  </button>
</template>

<script setup>
import { useRouter } from 'vue-router'
import IconeAlternarVisao from '@/componentes/icones/IconeAlternarVisao.vue'

// Alterna entre duas visões do mesmo módulo (ex.: Fila de solicitações ⇄ Minhas
// solicitações). Fica no slot `acoes` do CabecalhoPagina. Só ícone; `rotulo` é o
// nome acessível e o `title` e diz o destino.
const props = defineProps({
  rotulo: { type: String, required: true },
  para: { type: Object, required: true },
})
const emit = defineEmits(['alternar'])

const router = useRouter()

function alternar() {
  emit('alternar')
  router.push(props.para)
}
</script>

<style scoped>
/* Visual de ícone, não de botão: sem borda nem fundo; destaque pela cor primária
   e um fundo circular suave só no hover. Alvo de toque de 44px. */
.alternar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  background: none;
  border: none;
  border-radius: 999px;
  color: var(--cor-primaria);
  cursor: pointer;
  transition: background-color var(--dur-1) var(--ease-standard);
}
.alternar:hover {
  background: var(--cor-primaria-clara);
}
.alternar__icone {
  flex-shrink: 0;
  width: 22px;
  height: 22px;
}
</style>
