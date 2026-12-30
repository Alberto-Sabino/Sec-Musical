<template>
  <div class="filtros">
    <div class="filtros__grupo">
      <span class="filtros__rotulo">Status</span>
      <div class="filtros__status">
        <button
          v-for="opcao in opcoesStatus"
          :key="opcao.valor"
          type="button"
          class="chip"
          :class="{ 'chip--ativo': status.includes(opcao.valor) }"
          :aria-pressed="status.includes(opcao.valor)"
          @click="alternarStatus(opcao.valor)"
        >
          {{ opcao.rotulo }}
        </button>
      </div>
    </div>

    <div class="filtros__grupo">
      <BaseSelect
        :model-value="tipo"
        rotulo="Tipo"
        placeholder="Todos os tipos"
        :opcoes="opcoesTipo"
        @update:modelValue="aoMudarTipo"
      />
    </div>
  </div>
</template>

<script setup>
import BaseSelect from '@/componentes/BaseSelect.vue'
import { STATUS_OPCOES, TIPOS_SOLICITACAO } from '@/servicos/casos_de_uso/solicitacoes'
import { dispararEvento } from '@/servicos/firebase/analytics'
import { ACOES, PARAMS_SOLICITACOES_FILTRO } from '@/enums/eventosAnalytics'

// Filtros controlados: status é array (multiseleção); tipo é string única ('' = todos).
const props = defineProps({
  status: { type: Array, required: true },
  tipo: { type: String, default: '' },
})
const emit = defineEmits(['update:status', 'update:tipo'])

const opcoesStatus = STATUS_OPCOES
const opcoesTipo = TIPOS_SOLICITACAO

function alternarStatus(valor) {
  dispararEvento(ACOES.SOLICITACOES_FILTRAR, { filtro: PARAMS_SOLICITACOES_FILTRO.STATUS, valor })
  const atual = props.status
  const novo = atual.includes(valor) ? atual.filter((s) => s !== valor) : [...atual, valor]
  emit('update:status', novo)
}

function aoMudarTipo(valor) {
  dispararEvento(ACOES.SOLICITACOES_FILTRAR, {
    filtro: PARAMS_SOLICITACOES_FILTRO.TIPO,
    valor: valor || 'todos',
  })
  emit('update:tipo', valor || '')
}
</script>

<style scoped>
.filtros {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
  margin-bottom: var(--espaco-md);
}
.filtros__rotulo {
  display: block;
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  color: var(--cor-texto-suave);
  margin-bottom: var(--espaco-xs);
}
.filtros__status {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espaco-sm);
}
.chip {
  flex-shrink: 0;
  white-space: nowrap;
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: 999px;
  padding: var(--espaco-sm) var(--espaco-md);
  font-size: var(--fonte-tamanho-md);
  font-weight: 600;
  color: var(--cor-texto-suave);
  cursor: pointer;
}
.chip--ativo {
  color: var(--cor-primaria);
  border-color: var(--cor-primaria);
  background: var(--cor-primaria-clara);
}

/* Celular: status numa linha só, com rolagem horizontal. A faixa vai até as bordas
   da tela (compensa o padding do ContainerPagina) e o chip cortado na borda indica
   que há mais opções. */
@media (max-width: 599px) {
  .filtros__status {
    flex-wrap: nowrap;
    overflow-x: auto;
    margin: 0 calc(-1 * var(--espaco-md));
    padding: 2px var(--espaco-md);
    scroll-padding: 0 var(--espaco-md);
    scrollbar-width: none;
    -webkit-overflow-scrolling: touch;
  }
  .filtros__status::-webkit-scrollbar {
    display: none;
  }
}
</style>
