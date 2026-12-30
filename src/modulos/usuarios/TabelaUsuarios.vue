<template>
  <table class="tabela" role="table" :aria-busy="atualizando">
    <caption class="tabela__legenda">
      Lista de usuários
    </caption>
    <thead role="rowgroup">
      <tr role="row" class="tabela__linha-cabecalho">
        <th
          v-for="coluna in COLUNAS_ORDENAVEIS"
          :key="coluna.campo"
          role="columnheader"
          scope="col"
          :class="{ tabela__centro: coluna.campo === 'ativo' }"
          :aria-sort="ariaSort(coluna.campo)"
        >
          <button
            type="button"
            class="tabela__ordenar"
            :aria-label="`Ordenar por ${coluna.rotulo}`"
            @click="emit('ordenar', coluna.campo)"
          >
            {{ coluna.rotulo }}
            <IconeOrdenacao class="tabela__icone" :direcao="direcaoDaColuna(coluna.campo)" />
          </button>
        </th>
        <th
          v-if="podeGerenciar"
          role="columnheader"
          scope="col"
          class="tabela__cabecalho-acoes tabela__centro"
        >
          Ações
        </th>
      </tr>
    </thead>
    <tbody role="rowgroup">
      <tr v-for="usuario in itens" :key="usuario.id_usuario" role="row" class="tabela__linha">
        <td role="cell" data-label="Nome" class="tabela__nome">{{ usuario.nome_completo }}</td>
        <td role="cell" data-label="Cargo" class="tabela__cargo">{{ usuario.cargo }}</td>
        <td role="cell" data-label="Situação" class="tabela__situacao tabela__centro">
          <span class="situacao" :class="usuario.ativo ? 'situacao--ativo' : 'situacao--inativo'">
            {{ usuario.ativo ? 'Ativo' : 'Inativo' }}
          </span>
        </td>
        <td
          v-if="podeGerenciar"
          role="cell"
          data-label="Ações"
          class="tabela__acoes tabela__centro"
        >
          <button
            type="button"
            class="tabela__detalhes"
            :aria-label="`Editar ${usuario.nome_completo}`"
            @click="emit('editar', usuario.id_usuario)"
          >
            <IconeEditarUsuario class="tabela__icone" />
          </button>
        </td>
      </tr>
    </tbody>
  </table>
</template>

<script setup>
import IconeEditarUsuario from '@/componentes/icones/IconeEditarUsuario.vue'
import IconeOrdenacao from '@/componentes/icones/IconeOrdenacao.vue'
import { COLUNAS_ORDENAVEIS } from '@/servicos/casos_de_uso/usuarios'

const props = defineProps({
  itens: { type: Array, required: true },
  ordenacao: { type: Object, required: true },
  podeGerenciar: { type: Boolean, default: false },
  atualizando: { type: Boolean, default: false },
})

const emit = defineEmits(['ordenar', 'editar'])

function direcaoDaColuna(campo) {
  return props.ordenacao.campo === campo ? props.ordenacao.direcao : null
}

function ariaSort(campo) {
  const direcao = direcaoDaColuna(campo)

  if (!direcao) {
    return 'none'
  }

  return direcao === 'asc' ? 'ascending' : 'descending'
}
</script>

<style scoped>
.tabela {
  width: 100%;
  display: block;
  border-collapse: collapse;
  background: var(--cor-superficie);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
  box-shadow: var(--sombra-card);
  overflow: hidden;
  transition: opacity var(--dur-2) var(--ease-standard);
}
.tabela[aria-busy='true'] {
  opacity: 0.6;
}
.tabela__legenda {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.tabela thead,
.tabela tbody {
  display: block;
}
.tabela__linha-cabecalho {
  display: flex;
  flex-wrap: wrap;
  gap: 0;
  padding: 0 var(--espaco-xs);
  background: var(--cor-fundo);
  border-bottom: 1px solid var(--cor-borda);
}
.tabela th {
  display: block;
  text-align: left;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.tabela__cabecalho-acoes {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.tabela__ordenar,
.tabela__detalhes {
  display: inline-flex;
  align-items: center;
  gap: var(--espaco-xs);
  min-height: 44px;
  min-width: 44px;
  padding: 0 var(--espaco-sm);
  background: none;
  border: none;
  border-radius: var(--raio-sm);
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
/* No celular os três botões de ordenação cabem numa linha até 320px. */
.tabela__ordenar {
  padding: 0 var(--espaco-xs);
}
.tabela__detalhes {
  justify-content: center;
  color: var(--cor-primaria);
}
.tabela__detalhes:hover {
  background: var(--cor-primaria-clara);
}
.tabela__icone {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}
/* Mobile: cada linha vira um item compacto, no padrão das listas de solicitações.
   Nome em destaque, cargo e situação abaixo, e o botão de editar à direita,
   centralizado na altura do item. Os cabeçalhos da tabela seguem associados às
   células para leitores de tela (role="cell"). */
.tabela__linha {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    'nome acoes'
    'cargo acoes'
    'situacao acoes';
  align-items: center;
  column-gap: var(--espaco-md);
  row-gap: 2px;
  padding: var(--espaco-sm) var(--espaco-sm) var(--espaco-sm) var(--espaco-md);
  border-bottom: 1px solid var(--cor-borda);
}
.tabela__linha:last-child {
  border-bottom: none;
}
.tabela td {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--espaco-sm);
  min-width: 0;
  overflow-wrap: anywhere;
}
.tabela__nome {
  grid-area: nome;
  font-weight: 600;
}
.tabela__cargo {
  grid-area: cargo;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.tabela__situacao {
  grid-area: situacao;
  margin-top: var(--espaco-xs);
}
.tabela__acoes {
  grid-area: acoes;
}
.situacao {
  display: inline-block;
  padding: 2px var(--espaco-sm);
  border-radius: 999px;
  font-size: var(--fonte-tamanho-sm);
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
  .tabela {
    display: table;
  }
  .tabela thead {
    display: table-header-group;
  }
  .tabela tbody {
    display: table-row-group;
  }
  .tabela__linha-cabecalho,
  .tabela__linha {
    display: table-row;
    padding: 0;
  }
  .tabela th,
  .tabela td {
    display: table-cell;
    padding: var(--espaco-sm) var(--espaco-md);
    vertical-align: middle;
  }
  .tabela th {
    padding: var(--espaco-xs) var(--espaco-sm);
  }
  .tabela__ordenar {
    padding: 0 var(--espaco-sm);
  }
  .tabela__cargo {
    font-size: var(--fonte-tamanho-md);
    color: var(--cor-texto);
  }
  .tabela__situacao {
    margin-top: 0;
  }
  .tabela th.tabela__centro,
  .tabela td.tabela__centro {
    text-align: center;
  }
  .tabela__cabecalho-acoes {
    position: static;
    width: auto;
    height: auto;
    clip-path: none;
  }
  .tabela__linha {
    border-bottom: none;
  }
  .tabela tbody tr + tr td {
    border-top: 1px solid var(--cor-borda);
  }
}
</style>
