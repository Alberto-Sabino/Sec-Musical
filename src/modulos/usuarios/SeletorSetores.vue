<template>
  <div ref="raiz" class="setores" :class="{ 'setores--desabilitado': disabled }">
    <label :id="idRotulo" class="setores__legenda" :for="idEntrada">
      Setores<span class="setores__obrigatorio" aria-hidden="true"> *</span>
    </label>

    <div
      class="setores__caixa"
      :class="{ 'setores__caixa--erro': erro, 'setores__caixa--aberta': aberto }"
      @click="focarEntrada"
    >
      <span v-for="opcao in selecionadas" :key="opcao.valor" class="setores__chip">
        <span class="setores__chip-texto">{{ opcao.rotulo }}</span>
        <button
          type="button"
          class="setores__chip-remover"
          :aria-label="`Remover ${opcao.rotulo}`"
          :disabled="disabled"
          @click.stop="alternar(opcao.valor)"
        >
          ×
        </button>
      </span>
      <input
        :id="idEntrada"
        ref="entrada"
        v-model="filtro"
        class="setores__entrada"
        type="text"
        role="combobox"
        autocomplete="off"
        :placeholder="selecionadas.length ? '' : 'Buscar setor'"
        :disabled="disabled"
        :aria-expanded="aberto ? 'true' : 'false'"
        :aria-controls="idLista"
        :aria-activedescendant="idOpcaoAtiva"
        :aria-describedby="erro ? idErro : undefined"
        :aria-invalid="erro ? 'true' : undefined"
        :aria-required="'true'"
        aria-autocomplete="list"
        @focus="abrir"
        @input="abrirComFiltro"
        @keydown="aoTeclar"
      />
    </div>

    <div v-if="aberto" ref="popup" class="setores__popup">
      <div class="setores__acoes">
        <button
          type="button"
          class="setores__acao"
          :disabled="filtradas.length === 0"
          @click="selecionarTodos"
        >
          Selecionar todos
        </button>
        <button
          type="button"
          class="setores__acao"
          :disabled="modelValue.length === 0"
          @click="desmarcarTodos"
        >
          Desmarcar todos
        </button>
      </div>
      <ul
        :id="idLista"
        class="setores__lista"
        role="listbox"
        aria-multiselectable="true"
        :aria-labelledby="idRotulo"
      >
        <li
          v-for="(opcao, indice) in filtradas"
          :id="idDaOpcao(indice)"
          :key="opcao.valor"
          class="setores__opcao"
          :class="{ 'setores__opcao--ativa': indice === indiceAtivo }"
          role="option"
          :aria-selected="modelValue.includes(opcao.valor) ? 'true' : 'false'"
          @mousedown.prevent
          @click="alternar(opcao.valor)"
        >
          <span class="setores__marca" aria-hidden="true">
            {{ modelValue.includes(opcao.valor) ? '✓' : '' }}
          </span>
          <span class="setores__rotulo">{{ opcao.rotulo }}</span>
        </li>
        <li v-if="!filtradas.length" class="setores__vazio">
          {{ opcoes.length ? 'Nenhum setor encontrado' : 'Nenhum setor disponível' }}
        </li>
      </ul>
    </div>

    <p v-if="erro" :id="idErro" class="setores__erro">{{ erro }}</p>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  opcoes: { type: Array, default: () => [] },
  erro: String,
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue', 'tocar'])

const idRotulo = useId()
const idEntrada = useId()
const idLista = useId()
const idErro = useId()

const raiz = ref(null)
const entrada = ref(null)
const popup = ref(null)
const aberto = ref(false)
const filtro = ref('')
const indiceAtivo = ref(-1)

function normalizar(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
}

const selecionadas = computed(() =>
  props.modelValue
    .map((valor) => props.opcoes.find((opcao) => opcao.valor === valor))
    .filter(Boolean),
)

const filtradas = computed(() => {
  const termo = normalizar(filtro.value).trim()
  return termo
    ? props.opcoes.filter((opcao) => normalizar(opcao.rotulo).includes(termo))
    : props.opcoes
})

const idDaOpcao = (indice) => `${idLista}-${indice}`
const idOpcaoAtiva = computed(() =>
  aberto.value && indiceAtivo.value >= 0 ? idDaOpcao(indiceAtivo.value) : undefined,
)

watch(filtradas, () => {
  indiceAtivo.value = filtradas.value.length
    ? Math.min(indiceAtivo.value, filtradas.value.length - 1)
    : -1
})

// No celular a lista costuma abrir perto do rodapé; rola só o necessário para
// ela ficar visível acima da barra inferior (scroll-margin-bottom no CSS).
async function abrir() {
  if (props.disabled || aberto.value) {
    return
  }
  aberto.value = true
  await nextTick()
  const reduzirMovimento = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  popup.value?.scrollIntoView({ block: 'nearest', behavior: reduzirMovimento ? 'auto' : 'smooth' })
}

function fechar() {
  if (aberto.value) {
    aberto.value = false
    indiceAtivo.value = -1
    filtro.value = ''
    emit('tocar')
  }
}

function abrirComFiltro() {
  abrir()
  indiceAtivo.value = filtradas.value.length ? 0 : -1
}

function focarEntrada() {
  if (!props.disabled) {
    entrada.value?.focus()
    abrir()
  }
}

function alternar(valor) {
  const proximos = props.modelValue.includes(valor)
    ? props.modelValue.filter((id) => id !== valor)
    : [...props.modelValue, valor]
  emit('update:modelValue', proximos)
  emit('tocar')
}

// Com filtro ativo, "Selecionar todos" age só nos setores listados.
function selecionarTodos() {
  const novos = filtradas.value.map((opcao) => opcao.valor)
  emit('update:modelValue', [...new Set([...props.modelValue, ...novos])])
  emit('tocar')
}

function desmarcarTodos() {
  emit('update:modelValue', [])
  emit('tocar')
}

function aoTeclar(evento) {
  const total = filtradas.value.length

  if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
    evento.preventDefault()
    abrir()
    if (total) {
      const passo = evento.key === 'ArrowDown' ? 1 : -1
      indiceAtivo.value = (indiceAtivo.value + passo + total) % total
    }
  } else if (evento.key === 'Enter') {
    if (aberto.value) {
      evento.preventDefault()
      if (indiceAtivo.value >= 0) {
        alternar(filtradas.value[indiceAtivo.value].valor)
      }
    }
  } else if (evento.key === 'Escape') {
    if (aberto.value) {
      // Escape fecha só a lista de setores.
      fechar()
    }
  } else if (evento.key === 'Backspace' && !filtro.value && props.modelValue.length) {
    alternar(props.modelValue[props.modelValue.length - 1])
  }
}

function aoPressionarFora(evento) {
  if (raiz.value && !raiz.value.contains(evento.target)) {
    fechar()
  }
}

function aoPerderFoco(evento) {
  const destino = evento.relatedTarget
  if (destino && raiz.value && !raiz.value.contains(destino)) {
    fechar()
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', aoPressionarFora)
  raiz.value?.addEventListener('focusout', aoPerderFoco)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', aoPressionarFora)
  raiz.value?.removeEventListener('focusout', aoPerderFoco)
})
</script>

<style scoped>
.setores {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--espaco-xs);
  min-width: 0;
}
.setores__legenda {
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  color: var(--cor-texto-suave);
}
.setores__obrigatorio {
  color: var(--cor-erro);
}
.setores__caixa {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--espaco-xs);
  min-height: 44px;
  max-height: 8.5rem;
  overflow-y: auto;
  padding: var(--espaco-xs) var(--espaco-sm);
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  cursor: text;
}
.setores__caixa:focus-within,
.setores__caixa--aberta {
  border-color: var(--cor-primaria);
}
.setores__caixa--erro {
  border-color: var(--cor-erro);
}
.setores__chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  gap: var(--espaco-xs);
  padding: 2px var(--espaco-sm);
  background: var(--cor-primaria-clara);
  color: var(--cor-primaria);
  border: 1px solid var(--cor-primaria);
  border-radius: 999px;
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
}
.setores__chip-texto {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.setores__chip-remover {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  background: none;
  border: none;
  border-radius: 999px;
  color: inherit;
  font-size: var(--fonte-tamanho-md);
  line-height: 1;
  cursor: pointer;
}
.setores__chip-remover:hover {
  background: var(--cor-superficie);
}
.setores__entrada {
  flex: 1;
  min-width: 8ch;
  min-height: 32px;
  padding: 0 var(--espaco-xs);
  background: transparent;
  border: none;
  color: var(--cor-texto);
  font: inherit;
  font-size: var(--fonte-tamanho-md);
}
.setores__entrada:focus {
  outline: none;
}
.setores__popup {
  /* Altura da BarraInferior (56px + respiro) para o scrollIntoView não escondê-la atrás da barra. */
  scroll-margin-bottom: calc(56px + var(--espaco-lg));
  position: absolute;
  top: 100%;
  left: 0;
  right: 0;
  z-index: 10;
  margin-top: var(--espaco-xs);
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  box-shadow: var(--sombra-card);
  overflow: hidden;
}
.setores__acoes {
  display: flex;
  justify-content: space-between;
  gap: var(--espaco-sm);
  padding: var(--espaco-xs) var(--espaco-sm);
  background: var(--cor-fundo);
  border-bottom: 1px solid var(--cor-borda);
}
.setores__acao {
  min-height: 36px;
  padding: 0 var(--espaco-xs);
  background: none;
  border: none;
  color: var(--cor-primaria);
  font: inherit;
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  cursor: pointer;
}
.setores__acao:disabled {
  color: var(--cor-desabilitado-texto);
  cursor: not-allowed;
}
.setores__lista {
  max-height: 14rem;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}
.setores__opcao {
  display: flex;
  align-items: center;
  gap: var(--espaco-sm);
  min-height: 44px;
  padding: 0 var(--espaco-md);
  cursor: pointer;
}
.setores__opcao:hover,
.setores__opcao--ativa {
  background: var(--cor-primaria-clara);
}
.setores__opcao[aria-selected='true'] {
  font-weight: 600;
}
.setores__marca {
  flex: 0 0 1rem;
  color: var(--cor-primaria);
}
.setores__rotulo {
  min-width: 0;
  overflow-wrap: anywhere;
}
.setores__vazio {
  padding: var(--espaco-md);
  color: var(--cor-texto-suave);
}
.setores--desabilitado .setores__caixa {
  background: var(--cor-desabilitado-fundo);
  border-color: var(--cor-desabilitado-borda);
  border-style: dashed;
  cursor: not-allowed;
}
.setores__erro {
  margin: 0;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-erro);
}
</style>
