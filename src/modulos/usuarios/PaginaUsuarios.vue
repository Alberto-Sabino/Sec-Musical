<template>
  <ContainerPagina>
    <CabecalhoPagina titulo="Usuários" subtitulo="Todos os setores que você atua">
      <template v-if="podeGerenciarUsuarios" #acoes>
        <BotaoCriar rotulo="Novo usuário" rotulo-curto="Novo" @click="abrirCriacao" />
      </template>
    </CabecalhoPagina>

    <EstadoCarregando
      v-if="!lista.carregouAoMenosUmaVez.value && !lista.erro.value"
      texto="Carregando usuários..."
    />

    <template v-else>
      <!-- A busca fica fora dos estados de erro/vazio para o usuário sempre poder ajustá-la. -->
      <BuscaUsuarios v-if="!lista.erroDeSessao.value" @buscar="buscar" />

      <MensagemFeedback v-if="lista.erro.value" tipo="erro">
        <p class="erro__texto">{{ lista.erro.value.mensagem }}</p>
        <BaseBotao v-if="!lista.erroDeSessao.value" variante="secundario" @click="lista.carregar">
          Tentar novamente
        </BaseBotao>
      </MensagemFeedback>

      <EstadoVazio
        v-else-if="lista.itens.value.length === 0"
        titulo="Nenhum usuário encontrado"
        :descricao="
          lista.filtrando.value
            ? 'Nenhum usuário corresponde à pesquisa.'
            : 'Não há usuários na sua abrangência.'
        "
      />

      <template v-else>
        <TabelaUsuarios
          :itens="lista.itens.value"
          :ordenacao="lista.ordenacao.value"
          :pode-gerenciar="podeGerenciarUsuarios"
          :atualizando="lista.carregando.value"
          @ordenar="ordenar"
          @editar="abrirEdicao"
        />

        <p class="total" aria-live="polite">
          {{ lista.exibidosAteAgora.value }} de {{ lista.total.value }}
          {{ lista.total.value === 1 ? 'usuário' : 'usuários' }}
        </p>

        <nav
          v-if="lista.podeIrParaAnterior.value || lista.podeIrParaProxima.value"
          class="paginacao"
          aria-label="Paginação"
        >
          <BaseBotao
            v-if="lista.podeIrParaAnterior.value"
            class="paginacao__anterior"
            variante="secundario"
            :disabled="lista.carregando.value"
            @click="paginar(PARAMS_USUARIOS_PAGINACAO.ANTERIOR)"
          >
            Anterior
          </BaseBotao>
          <BaseBotao
            v-if="lista.podeIrParaProxima.value"
            class="paginacao__proxima"
            variante="secundario"
            :disabled="lista.carregando.value"
            @click="paginar(PARAMS_USUARIOS_PAGINACAO.PROXIMA)"
          >
            Próxima
          </BaseBotao>
        </nav>
      </template>
    </template>
  </ContainerPagina>
</template>

<script setup>
import { useRouter } from 'vue-router'
import ContainerPagina from '@/componentes/ContainerPagina.vue'
import CabecalhoPagina from '@/componentes/CabecalhoPagina.vue'
import BaseBotao from '@/componentes/BaseBotao.vue'
import BotaoCriar from '@/componentes/BotaoCriar.vue'
import EstadoCarregando from '@/componentes/EstadoCarregando.vue'
import EstadoVazio from '@/componentes/EstadoVazio.vue'
import MensagemFeedback from '@/componentes/MensagemFeedback.vue'
import BuscaUsuarios from '@/modulos/usuarios/BuscaUsuarios.vue'
import TabelaUsuarios from '@/modulos/usuarios/TabelaUsuarios.vue'
import { usarSessao } from '@/composables/usarSessao'
import { usarListaUsuarios } from '@/composables/usarListaUsuarios'
import { dispararEvento } from '@/servicos/firebase/analytics'
import { ACOES, PARAMS_USUARIOS_PAGINACAO } from '@/enums/eventosAnalytics'

const router = useRouter()
const { podeGerenciarUsuarios } = usarSessao()
const lista = usarListaUsuarios()

function abrirCriacao() {
  dispararEvento(ACOES.USUARIOS_NOVO)
  router.push({ name: 'usuario-novo' })
}

function abrirEdicao(idUsuario) {
  dispararEvento(ACOES.USUARIOS_EDITAR)
  router.push({ name: 'usuario-editar', params: { id: idUsuario } })
}

function ordenar(campo) {
  const carregamento = lista.ordenarPor(campo)
  const { direcao } = lista.ordenacao.value
  dispararEvento(ACOES.USUARIOS_ORDENAR, { campo, direcao })
  return carregamento
}

// Só o campo pesquisado vai para o analytics; o texto pode conter dado pessoal.
function buscar(busca) {
  if (busca.texto.trim()) {
    dispararEvento(ACOES.USUARIOS_BUSCAR, { campo: busca.campo })
  }
  return lista.buscar(busca)
}

function paginar(direcao) {
  dispararEvento(ACOES.USUARIOS_PAGINAR, { direcao })
  return direcao === PARAMS_USUARIOS_PAGINACAO.ANTERIOR
    ? lista.irParaAnterior()
    : lista.irParaProxima()
}
</script>

<style scoped>
.erro__texto {
  margin: 0 0 var(--espaco-sm);
}
.total {
  margin: var(--espaco-sm) 0 0;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.paginacao {
  display: flex;
  justify-content: space-between;
  gap: var(--espaco-sm);
  margin-top: var(--espaco-md);
}
/* Com só um botão visível, mantém cada um no seu lado. */
.paginacao__anterior {
  margin-right: auto;
}
.paginacao__proxima {
  margin-left: auto;
}
</style>
