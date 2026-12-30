<template>
  <section class="resumo" aria-label="Resumo do usuário">
    <dl class="resumo__linha resumo__linha--dupla">
      <div>
        <dt>Identificador</dt>
        <dd class="resumo__identificador">{{ idUsuario }}</dd>
      </div>
      <div>
        <dt>Situação</dt>
        <dd>
          <span class="situacao" :class="ativo ? 'situacao--ativo' : 'situacao--inativo'">
            {{ ativo ? 'Ativo' : 'Inativo' }}
          </span>
        </dd>
      </div>
    </dl>

    <div>
      <p class="resumo__titulo">Setores</p>
      <ul class="resumo__linha resumo__setores">
        <li v-for="setor in setoresVisiveis" :key="setor.id_setor">{{ setor.nome }}</li>
        <li v-if="setoresOcultos > 0">
          <button type="button" class="resumo__ver-mais" @click="abrirSetores">
            ver outros {{ setoresOcultos }} setores
          </button>
        </li>
      </ul>
    </div>

    <ModalFormulario
      :aberto="modalAberta"
      titulo="Setores do usuário"
      @fechar="modalAberta = false"
    >
      <ul class="resumo__todos">
        <li v-for="setor in setores" :key="setor.id_setor">{{ setor.nome }}</li>
      </ul>
    </ModalFormulario>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import ModalFormulario from '@/componentes/ModalFormulario.vue'
import { dispararEvento } from '@/servicos/firebase/analytics'
import { ACOES } from '@/enums/eventosAnalytics'

const MAXIMO_DE_COLUNAS = 3

const props = defineProps({
  idUsuario: { type: String, required: true },
  ativo: Boolean,
  // [{ id_setor, nome }]
  setores: { type: Array, default: () => [] },
})

const modalAberta = ref(false)

function abrirSetores() {
  dispararEvento(ACOES.USUARIOS_VER_SETORES)
  modalAberta.value = true
}

// Até 3 colunas. Com mais de 3 setores, a última coluna vira "ver outros X setores".
const excede = computed(() => props.setores.length > MAXIMO_DE_COLUNAS)
const setoresVisiveis = computed(() =>
  excede.value ? props.setores.slice(0, MAXIMO_DE_COLUNAS - 1) : props.setores,
)
const setoresOcultos = computed(() =>
  excede.value ? props.setores.length - (MAXIMO_DE_COLUNAS - 1) : 0,
)
</script>

<style scoped>
.resumo {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
  padding: var(--espaco-md);
  background: var(--cor-fundo);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  font-size: var(--fonte-tamanho-sm);
}
.resumo dl,
.resumo ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.resumo dt,
.resumo__titulo {
  margin: 0 0 var(--espaco-xs);
  font-weight: 600;
  color: var(--cor-texto-suave);
}
.resumo dd {
  margin: 0;
}
.resumo__linha {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--espaco-sm);
}
/* Identificador | Situação lado a lado também no celular: a situação é curta. */
.resumo__linha--dupla {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--espaco-md);
}
.resumo dd {
  color: var(--cor-texto);
}
.resumo__identificador {
  overflow-wrap: anywhere;
}
.resumo__setores {
  gap: var(--espaco-xs) var(--espaco-md);
}
.resumo__setores li {
  display: flex;
  align-items: center;
  min-width: 0;
  overflow-wrap: anywhere;
}
.resumo__ver-mais {
  /* Alvo de toque de 44px sem abrir espaço visual extra na lista. */
  min-height: 44px;
  margin: calc(-1 * var(--espaco-sm)) 0;
  padding: 0;
  background: none;
  border: none;
  color: var(--cor-primaria);
  font: inherit;
  font-weight: 600;
  text-decoration: underline;
  cursor: pointer;
}
.resumo__todos {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}
.resumo__todos li {
  padding: var(--espaco-sm) 0;
  border-bottom: 1px solid var(--cor-borda);
  overflow-wrap: anywhere;
}
.resumo__todos li:last-child {
  border-bottom: none;
}
.situacao {
  display: inline-block;
  padding: 2px var(--espaco-sm);
  border-radius: 999px;
  font-weight: 600;
  line-height: 1.6;
}
.situacao--ativo {
  color: var(--cor-sucesso);
  background: var(--cor-sucesso-fundo);
}
.situacao--inativo {
  color: var(--status-cancelada);
  background: var(--status-cancelada-fundo);
}

@media (min-width: 600px) {
  .resumo__linha--dupla {
    grid-template-columns: 1fr 1fr;
  }
  .resumo__setores {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
