<template>
  <ContainerPagina>
    <CabecalhoPagina titulo="Início" :subtitulo="saudacao">
      <template #acoes>
        <button type="button" class="conta" aria-label="Abrir minhas informações" @click="irPerfil">
          <IconeConta class="conta__icone" />
        </button>
      </template>
    </CabecalhoPagina>

    <div class="home">
      <BaseCard>
        <dl class="contexto">
          <div class="contexto__item">
            <dt>Nome</dt>
            <dd>{{ estado.contexto?.nome_completo || '—' }}</dd>
          </div>
          <div class="contexto__item">
            <dt>Perfil</dt>
            <dd>{{ rotuloPerfil }}</dd>
          </div>
          <div class="contexto__item">
            <dt>Setor atual</dt>
            <dd>{{ nomeSetorAtivo }}</dd>
          </div>
          <div class="contexto__item">
            <dt>Comum congregação</dt>
            <dd>{{ estado.contexto?.comum_congregacao || '—' }}</dd>
          </div>
        </dl>
      </BaseCard>

      <BaseCard v-if="podeAlternarSetor">
        <BaseSelect
          v-model="setorSelecionado"
          rotulo="Setor ativo"
          :opcoes="opcoesSetor"
          @update:modelValue="trocarSetor"
        />
      </BaseCard>

      <!-- Convite para ativar notificações (só aparece se o browser suporta e a permissão está pendente). -->
      <AtivarNotificacoes />

      <BaseCard v-for="mod in modulos" :key="mod.chave">
        <button class="modulo__botao" :aria-label="`Abrir ${mod.titulo}`" @click="mod.abrir()">
          <component :is="mod.icone" class="modulo__icone" />
          <span class="modulo__texto">
            <span class="modulo__titulo">{{ mod.titulo }}</span>
            <span class="modulo__descricao">{{ mod.descricao }}</span>
          </span>
        </button>
      </BaseCard>
    </div>
  </ContainerPagina>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import ContainerPagina from '@/componentes/ContainerPagina.vue'
import CabecalhoPagina from '@/componentes/CabecalhoPagina.vue'
import BaseCard from '@/componentes/BaseCard.vue'
import BaseSelect from '@/componentes/BaseSelect.vue'
import AtivarNotificacoes from '@/componentes/AtivarNotificacoes.vue'
import IconeConta from '@/componentes/icones/IconeConta.vue'
import IconeBiblioteca from '@/componentes/icones/IconeBiblioteca.vue'
import IconeSolicitacoes from '@/componentes/icones/IconeSolicitacoes.vue'
import IconeUsuarios from '@/componentes/icones/IconeUsuarios.vue'
import { usarSessao } from '@/composables/usarSessao'
import { MODULO, destinoDoModulo, atalhosDeSolicitacoes } from '@/composables/usarNavegacaoModulos'
import { dispararEvento } from '@/servicos/firebase/analytics'
import { ACOES } from '@/enums/eventosAnalytics'

const router = useRouter()
const {
  estado,
  cargo,
  podeAlternarSetor,
  podeVerSolicitacoesSetor,
  podeVerSolicitacoesProprias,
  podeAcessarUsuarios,
  podeGerenciarUsuarios,
  opcoesSetor,
  nomeSetorAtivo,
  definirSetorAtivo,
} = usarSessao()

const setorSelecionado = ref(estado.setorAtivo)

const saudacao = computed(() => {
  const nome = estado.contexto?.nome_completo
  return nome ? `A paz de Deus, ${nome}.` : 'Sessão ativa'
})

const rotuloPerfil = computed(() => cargo.value || '—')

const cardUsuarios = computed(() => {
  if (!podeAcessarUsuarios.value) {
    return []
  }

  return [
    {
      chave: MODULO.USUARIOS,
      titulo: 'Usuários',
      descricao: podeGerenciarUsuarios.value
        ? 'Consulte e gerencie os usuários dos seus setores.'
        : 'Consulte os usuários dos seus setores.',
      icone: IconeUsuarios,
      abrir: () => abrirModulo(MODULO.USUARIOS),
    },
  ]
})

const cardsSolicitacoes = computed(() => {
  const atalhos = atalhosDeSolicitacoes({
    podeVerFila: podeVerSolicitacoesSetor.value,
    podeVerProprias: podeVerSolicitacoesProprias.value,
  })

  if (atalhos.length === 2) {
    return [
      {
        chave: 'fila-solicitacoes',
        titulo: 'Fila de solicitações',
        descricao: 'Acompanhe e trate solicitações do setor.',
        icone: IconeSolicitacoes,
        abrir: () => abrirRota('fila-solicitacoes', ACOES.INICIO_ABRIR_FILA),
      },
      {
        chave: 'minhas-solicitacoes',
        titulo: 'Minhas solicitações',
        descricao: 'Abra e acompanhe as solicitações que você criou.',
        icone: IconeSolicitacoes,
        abrir: () => abrirRota('minhas-solicitacoes', ACOES.INICIO_ABRIR_MINHAS_SOLICITACOES),
      },
    ]
  }

  return [
    {
      chave: MODULO.SOLICITACOES,
      titulo: 'Solicitações',
      descricao: podeVerSolicitacoesSetor.value
        ? 'Acompanhe e trate solicitações do setor.'
        : 'Abra e acompanhe solicitações do seu setor.',
      icone: IconeSolicitacoes,
      abrir: () => abrirModulo(MODULO.SOLICITACOES),
    },
  ]
})

// Cards de módulos da home. Descrições curtas e funcionais.
const modulos = computed(() => [
  {
    chave: MODULO.BIBLIOTECA,
    titulo: 'Biblioteca',
    descricao: 'Consulte documentos e materiais do setor por tipo.',
    icone: IconeBiblioteca,
    abrir: () => abrirModulo(MODULO.BIBLIOTECA),
  },
  ...cardsSolicitacoes.value,
  ...cardUsuarios.value,
])

// Mantém o select em sincronia com o setor ativo resolvido na sessão.
watch(
  () => estado.setorAtivo,
  (novo) => {
    setorSelecionado.value = novo
  },
)

function trocarSetor(idSetor) {
  definirSetorAtivo(idSetor)
}

const EVENTO_POR_MODULO = {
  [MODULO.BIBLIOTECA]: ACOES.INICIO_ABRIR_BIBLIOTECA,
  [MODULO.SOLICITACOES]: ACOES.INICIO_ABRIR_SOLICITACOES,
  [MODULO.USUARIOS]: ACOES.INICIO_ABRIR_USUARIOS,
}

// Home e barra compartilham o mesmo destino por módulo (respeitando o perfil).
function abrirModulo(modulo) {
  dispararEvento(EVENTO_POR_MODULO[modulo])
  router.push(destinoDoModulo(modulo, podeVerSolicitacoesSetor.value))
}

function abrirRota(nome, evento) {
  dispararEvento(evento)
  router.push({ name: nome })
}

function irPerfil() {
  dispararEvento(ACOES.INICIO_ABRIR_PERFIL)
  router.push({ name: 'perfil' })
}
</script>

<style scoped>
/* Espaçamento único e consistente entre os blocos da home. */
.home {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
}
/* Neutraliza a margem própria do BaseCard: o gap do wrapper controla o espaçamento. */
.home > * {
  margin-bottom: 0;
}
.contexto {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--espaco-md);
  margin: 0;
}
.contexto__item dt {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.contexto__item dd {
  margin: var(--espaco-xs) 0 0;
  font-weight: 600;
  word-break: break-word;
  overflow-wrap: anywhere;
}
.modulo__botao {
  width: 100%;
  text-align: left;
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: var(--espaco-md);
  color: var(--cor-texto);
}
.modulo__icone {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  color: var(--cor-primaria);
}
.modulo__texto {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-xs);
}
.modulo__titulo {
  font-weight: 600;
  font-size: var(--fonte-tamanho-lg);
}
.modulo__descricao {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.conta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: var(--espaco-xs);
  background: none;
  border: none;
  cursor: pointer;
  color: var(--cor-texto);
}
.conta__icone {
  width: 26px;
  height: 26px;
}
@media (min-width: 600px) {
  .contexto {
    grid-template-columns: 1fr 1fr;
    gap: var(--espaco-md) var(--espaco-lg);
  }
}
</style>
