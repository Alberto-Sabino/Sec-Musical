<template>
  <form class="busca" role="search" aria-label="Pesquisar usuários" @submit.prevent="buscarAgora">
    <div ref="seletor" class="busca__seletor">
      <button
        :id="idGatilho"
        ref="gatilho"
        type="button"
        class="busca__gatilho"
        aria-haspopup="listbox"
        :aria-expanded="menuAberto ? 'true' : 'false'"
        :aria-controls="idLista"
        :aria-label="`Pesquisar por: ${rotuloDoCampo}`"
        :disabled="disabled"
        @click="alternarMenu"
        @keydown="aoTeclarGatilho"
      >
        <span class="busca__gatilho-texto">{{ rotuloDoCampo }}</span>
        <IconeSetaBaixo class="busca__seta" :class="{ 'busca__seta--aberta': menuAberto }" />
      </button>

      <Transition name="fade-slide-up">
        <ul
          v-if="menuAberto"
          :id="idLista"
          ref="lista"
          class="busca__menu"
          role="listbox"
          tabindex="-1"
          aria-label="Pesquisar por"
          :aria-activedescendant="idDaOpcao(indiceAtivo)"
          @keydown="aoTeclarMenu"
        >
          <li
            v-for="(opcao, indice) in OPCOES_BUSCA"
            :id="idDaOpcao(indice)"
            :key="opcao.valor"
            class="busca__opcao"
            :class="{ 'busca__opcao--ativa': indice === indiceAtivo }"
            role="option"
            :aria-selected="opcao.valor === campo ? 'true' : 'false'"
            @mousemove="indiceAtivo = indice"
            @click="escolher(opcao.valor)"
          >
            <span class="busca__opcao-texto">
              <span class="busca__opcao-rotulo">{{ opcao.rotulo }}</span>
              <span class="busca__opcao-descricao">{{ opcao.descricao }}</span>
            </span>
            <span v-if="opcao.valor === campo" class="busca__marca" aria-hidden="true">✓</span>
          </li>
        </ul>
      </Transition>
    </div>

    <label class="busca__campo-texto">
      <span class="busca__oculto">Texto da pesquisa</span>
      <input
        v-model="texto"
        class="busca__texto"
        type="search"
        enterkeyhint="search"
        :placeholder="`Pesquisar ${rotuloDoCampo.toLowerCase()}`"
        maxlength="80"
        autocomplete="off"
        :disabled="disabled"
        @input="agendarBusca"
      />
    </label>

    <button type="submit" class="busca__botao" aria-label="Pesquisar" :disabled="disabled">
      <IconePesquisa class="busca__icone" />
    </button>
  </form>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'
import IconePesquisa from '@/componentes/icones/IconePesquisa.vue'
import IconeSetaBaixo from '@/componentes/icones/IconeSetaBaixo.vue'

defineProps({ disabled: Boolean })
const emit = defineEmits(['buscar'])

const OPCOES_BUSCA = [
  { valor: 'nome_completo', rotulo: 'Nome', descricao: 'Nome completo do usuário' },
  { valor: 'cargo', rotulo: 'Cargo', descricao: 'Cargo ou função' },
]

// Espera o usuário parar de digitar antes de consultar, para não chamar a function a cada tecla.
const ATRASO_DA_BUSCA_MS = 400

const idGatilho = useId()
const idLista = useId()
const idDaOpcao = (indice) => `${idLista}-${indice}`

const seletor = ref(null)
const gatilho = ref(null)
const lista = ref(null)
const menuAberto = ref(false)
const indiceAtivo = ref(0)
const campo = ref('nome_completo')
const texto = ref('')

let temporizador = null
// Última busca enviada, para não repetir a mesma consulta.
let ultimaEnviada = { campo: campo.value, texto: '' }

const rotuloDoCampo = computed(() => OPCOES_BUSCA.find((o) => o.valor === campo.value).rotulo)

function buscarAgora() {
  clearTimeout(temporizador)
  const proxima = { campo: campo.value, texto: texto.value.trim() }

  if (proxima.campo === ultimaEnviada.campo && proxima.texto === ultimaEnviada.texto) {
    return
  }

  ultimaEnviada = proxima
  emit('buscar', proxima)
}

function agendarBusca() {
  clearTimeout(temporizador)
  temporizador = setTimeout(buscarAgora, ATRASO_DA_BUSCA_MS)
}

async function abrirMenu() {
  indiceAtivo.value = Math.max(
    0,
    OPCOES_BUSCA.findIndex((o) => o.valor === campo.value),
  )
  menuAberto.value = true
  await nextTick()
  lista.value?.focus()
}

function fecharMenu({ devolverFoco = true } = {}) {
  if (!menuAberto.value) {
    return
  }
  menuAberto.value = false
  if (devolverFoco) {
    gatilho.value?.focus()
  }
}

function alternarMenu() {
  if (menuAberto.value) {
    fecharMenu()
  } else {
    abrirMenu()
  }
}

function escolher(valor) {
  campo.value = valor
  fecharMenu()
  // Trocar o campo com texto preenchido refaz a busca no novo campo.
  if (texto.value.trim()) {
    buscarAgora()
  } else {
    ultimaEnviada = { campo: valor, texto: '' }
  }
}

function aoTeclarGatilho(evento) {
  if (['ArrowDown', 'ArrowUp'].includes(evento.key)) {
    evento.preventDefault()
    abrirMenu()
  }
}

function aoTeclarMenu(evento) {
  const total = OPCOES_BUSCA.length
  const acoes = {
    ArrowDown: () => (indiceAtivo.value = (indiceAtivo.value + 1) % total),
    ArrowUp: () => (indiceAtivo.value = (indiceAtivo.value - 1 + total) % total),
    Home: () => (indiceAtivo.value = 0),
    End: () => (indiceAtivo.value = total - 1),
    Enter: () => escolher(OPCOES_BUSCA[indiceAtivo.value].valor),
    ' ': () => escolher(OPCOES_BUSCA[indiceAtivo.value].valor),
    Escape: () => fecharMenu(),
    Tab: () => fecharMenu({ devolverFoco: false }),
  }

  const acao = acoes[evento.key]
  if (!acao) {
    return
  }
  if (evento.key !== 'Tab') {
    evento.preventDefault()
  }
  acao()
}

function aoPressionarFora(evento) {
  if (seletor.value && !seletor.value.contains(evento.target)) {
    fecharMenu({ devolverFoco: false })
  }
}

onMounted(() => document.addEventListener('pointerdown', aoPressionarFora))
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', aoPressionarFora)
  clearTimeout(temporizador)
})
</script>

<style scoped>
/* Um único controle: seletor + texto + lupa dividem a mesma borda. */
.busca {
  position: relative;
  display: flex;
  align-items: stretch;
  margin-bottom: var(--espaco-md);
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  box-shadow: var(--sombra-card);
  transition: border-color var(--dur-2) var(--ease-standard);
}
.busca:focus-within {
  border-color: var(--cor-primaria);
}
.busca__oculto {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* Seletor do campo de busca */
.busca__seletor {
  position: relative;
  flex-shrink: 0;
  display: flex;
  border-right: 1px solid var(--cor-borda);
}
.busca__gatilho {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--espaco-sm);
  min-width: 7.5rem;
  min-height: 48px;
  padding: 0 var(--espaco-md);
  background: var(--cor-fundo);
  border: none;
  border-radius: var(--raio-md) 0 0 var(--raio-md);
  color: var(--cor-texto);
  font: inherit;
  font-size: var(--fonte-tamanho-md);
  font-weight: 600;
  cursor: pointer;
  transition: background-color var(--dur-1) var(--ease-standard);
}
.busca__gatilho:hover:not(:disabled),
.busca__gatilho[aria-expanded='true'] {
  background: var(--cor-primaria-clara);
  color: var(--cor-primaria);
}
.busca__seta {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  color: var(--cor-texto-suave);
  transition: transform var(--dur-2) var(--ease-standard);
}
.busca__gatilho:hover:not(:disabled) .busca__seta,
.busca__gatilho[aria-expanded='true'] .busca__seta {
  color: var(--cor-primaria);
}
.busca__seta--aberta {
  transform: rotate(180deg);
}

/* Menu suspenso */
.busca__menu {
  position: absolute;
  top: calc(100% + var(--espaco-xs));
  left: 0;
  z-index: 20;
  min-width: 15rem;
  margin: 0;
  padding: var(--espaco-xs);
  list-style: none;
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  box-shadow: var(--sombra-card);
}
.busca__menu:focus {
  outline: none;
}
.busca__opcao {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--espaco-md);
  min-height: 44px;
  padding: var(--espaco-sm) var(--espaco-md);
  border-radius: var(--raio-sm);
  color: var(--cor-texto);
  cursor: pointer;
  transition: background-color var(--dur-1) var(--ease-standard);
}
.busca__opcao + .busca__opcao {
  margin-top: 2px;
}
.busca__opcao--ativa {
  background: var(--cor-fundo);
}
.busca__opcao[aria-selected='true'] {
  background: var(--cor-primaria-clara);
  color: var(--cor-primaria);
}
.busca__menu:focus-visible .busca__opcao--ativa {
  outline: 2px solid var(--cor-primaria);
  outline-offset: -2px;
}
.busca__opcao-texto {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.busca__opcao-rotulo {
  font-weight: 600;
}
.busca__opcao-descricao {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.busca__marca {
  flex-shrink: 0;
  font-weight: 700;
}

/* Texto e botão */
.busca__campo-texto {
  display: flex;
  flex: 1;
  min-width: 0;
}
.busca__texto {
  flex: 1;
  min-width: 0;
  min-height: 48px;
  padding: 0 var(--espaco-md);
  background: transparent;
  border: none;
  color: var(--cor-texto);
  font: inherit;
  font-size: var(--fonte-tamanho-md);
}
.busca__texto:focus {
  outline: none;
}
.busca__botao {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 44px;
  /* 48px da barra − 2×2px de margem = alvo de 44px. */
  margin: 2px;
  /* Visual secundário (mesmo do BaseBotao secundario): a busca já é automática,
     então a lupa não deve competir como CTA. */
  background: var(--cor-superficie);
  color: var(--cor-primaria);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-sm);
  cursor: pointer;
  transition: border-color var(--dur-1) var(--ease-standard);
}
.busca__botao:hover:not(:disabled) {
  border-color: var(--cor-primaria);
}
.busca__icone {
  width: 20px;
  height: 20px;
}
.busca__gatilho:disabled,
.busca__texto:disabled,
.busca__botao:disabled {
  background: var(--cor-desabilitado-fundo);
  color: var(--cor-desabilitado-texto);
  cursor: not-allowed;
}

@media (max-width: 599px) {
  .busca__gatilho {
    min-width: 6.5rem;
    padding: 0 var(--espaco-sm) 0 var(--espaco-md);
  }
}
</style>
