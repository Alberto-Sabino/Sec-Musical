<template>
  <ContainerPagina>
    <CabecalhoPagina titulo="Detalhe administrativo" />

    <EstadoCarregando v-if="carregandoInicial" texto="Carregando solicitação..." />

    <MensagemFeedback v-else-if="erro" tipo="erro">{{ erro }}</MensagemFeedback>

    <template v-else-if="solicitacao">
      <!-- 1. Identificação da solicitação -->
      <BaseCard>
        <div class="topo">
          <component :is="iconeTipoSolicitacao(solicitacao.tipo)" class="topo__icone" />
          <h2 class="topo__tipo">{{ rotuloTipo(solicitacao.tipo) }}</h2>
          <BadgeStatus :status="solicitacao.status" />
        </div>

        <dl class="dados">
          <div>
            <dt>Pessoa afetada</dt>
            <dd>{{ solicitacao.nome_beneficiario || '—' }}</dd>
          </div>
          <div>
            <dt>Solicitante</dt>
            <dd>{{ solicitacao.nome_solicitante || '—' }}</dd>
          </div>
          <div>
            <dt>Comum Congregação</dt>
            <dd>{{ solicitacao.comum_congregacao || '—' }}</dd>
          </div>
          <div>
            <dt>Responsável</dt>
            <dd>{{ solicitacao.nome_responsavel || '—' }}</dd>
          </div>
          <div>
            <dt>Aberta em</dt>
            <dd>{{ formatarData(solicitacao.data_solicitacao) }}</dd>
          </div>
          <div>
            <dt>Última atualização</dt>
            <dd>{{ formatarData(solicitacao.data_atualizacao) }}</dd>
          </div>
        </dl>

        <div v-if="solicitacao.descricao" class="mensagem">
          <span class="mensagem__autor">Solicitante</span>
          <p class="mensagem__texto">{{ solicitacao.descricao }}</p>
        </div>
      </BaseCard>

      <!-- Somente leitura (Spec 26): sem solicitacoes_agir_setor, nenhum controle de
           gestão é renderizado. A proteção real está nas Rules; isto é defesa em profundidade. -->
      <BaseCard v-if="!podeAgirSolicitacoesSetor && solicitacao.conclusao">
        <h3 class="secao__titulo">Comentário / resposta</h3>
        <p class="mensagem__texto">{{ solicitacao.conclusao }}</p>
      </BaseCard>

      <template v-if="podeAgirSolicitacoesSetor">
      <!-- 2. Assumir solicitação pendente -->
      <BaseCard>
        <h3 class="secao__titulo">Assumir solicitação</h3>
        <p class="secao__ajuda">
          A solicitação ficará sob sua responsabilidade, nenhum outro secretário poderá modificá-la
          depois disso.
        </p>
        <MensagemFeedback v-if="msgAssumir" :tipo="msgAssumir.tipo">{{
          msgAssumir.texto
        }}</MensagemFeedback>
        <div class="secao__acoes acoes-responsivas">
          <BaseBotao :disabled="!emAberto" :carregando="assumindo" @click="assumir">
            Assumir solicitação
          </BaseBotao>
          <BaseBotao
            v-if="emAberto || emAndamento"
            variante="destrutivo"
            @click="pedirCancelamento"
          >
            Cancelar solicitação
          </BaseBotao>
        </div>
      </BaseCard>

      <!-- 3. Anexar um arquivo -->
      <BaseCard>
        <h3 class="secao__titulo">Anexar um arquivo</h3>
        <UploaderArquivo
          rotulo="Arquivo de resposta"
          :texto-padrao="temAnexo ? 'Substituir anexo' : 'Selecionar arquivo'"
          :accept="acceptAnexo"
          :hint="hintAnexo"
          :erro="erroAnexo"
          :disabled="!podeTratar"
          @selecionar="aoSelecionarArquivo"
        />
        <MensagemFeedback v-if="msgAnexo" :tipo="msgAnexo.tipo">{{
          msgAnexo.texto
        }}</MensagemFeedback>
        <div class="secao__acoes acoes-responsivas">
          <BaseBotao
            v-if="temAnexo"
            variante="secundario"
            :disabled="!podeTratar || !arquivoSelecionado || !!erroAnexo"
            :carregando="anexando"
            @click="anexar"
          >
            Substituir anexo
          </BaseBotao>
          <BaseBotao
            v-else
            :disabled="!podeTratar || !arquivoSelecionado || !!erroAnexo"
            :carregando="anexando"
            @click="anexar"
          >
            Anexar arquivo
          </BaseBotao>
        </div>
      </BaseCard>

      <!-- 4. Adicionar um comentário -->
      <BaseCard>
        <h3 class="secao__titulo">Adicionar um comentário</h3>
        <BaseTextarea
          v-model="comentario"
          placeholder="Resposta visível ao solicitante quando a solicitação for concluída"
          :rows="4"
          :disabled="!podeTratar"
        />
        <MensagemFeedback v-if="msgComentario" :tipo="msgComentario.tipo">{{
          msgComentario.texto
        }}</MensagemFeedback>
        <div class="secao__acoes acoes-responsivas">
          <BaseBotao
            :variante="temComentario ? 'secundario' : 'primario'"
            :disabled="!podeTratar"
            :carregando="salvandoComentario"
            @click="salvarComentario"
          >
            Salvar comentário
          </BaseBotao>
        </div>
      </BaseCard>

      <!-- 5. Concluir -->
      <BaseCard>
        <h3 class="secao__titulo">Concluir</h3>
        <p class="secao__ajuda">
          Antes de concluir, confira se a solicitação foi realmente resolvida tendo os comentários e
          anexos necessários.
        </p>
        <MensagemFeedback v-if="msgConcluir" :tipo="msgConcluir.tipo">{{
          msgConcluir.texto
        }}</MensagemFeedback>
        <div class="secao__acoes acoes-responsivas">
          <BaseBotao :disabled="!emAndamento" :carregando="concluindo" @click="concluir">
            Concluir solicitação
          </BaseBotao>
        </div>
      </BaseCard>
      </template>

      <!-- 6. Histórico -->
      <BaseCard>
        <h3 class="secao__titulo">Histórico</h3>
        <EstadoVazio v-if="historico.length === 0" titulo="Sem histórico" />
        <ul v-else class="historico">
          <li v-for="h in historico" :key="h.id" class="historico__item">
            <span>{{ rotuloAcao(h) }}</span>
            <span class="historico__data">{{ formatarDataHora(h.data) }}</span>
          </li>
        </ul>
      </BaseCard>
    </template>

    <ModalConfirmacao
      :aberto="confirmarCancelamento"
      titulo="Cancelar solicitação"
      :mensagem="mensagemCancelamento"
      rotulo-confirmar="Cancelar solicitação"
      rotulo-cancelar="Voltar"
      destrutivo
      :carregando="cancelando"
      @confirmar="confirmarCancelar"
      @cancelar="confirmarCancelamento = false"
    />
  </ContainerPagina>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import ContainerPagina from '@/componentes/ContainerPagina.vue'
import CabecalhoPagina from '@/componentes/CabecalhoPagina.vue'
import BaseCard from '@/componentes/BaseCard.vue'
import BaseBotao from '@/componentes/BaseBotao.vue'
import BaseTextarea from '@/componentes/BaseTextarea.vue'
import BadgeStatus from '@/componentes/BadgeStatus.vue'
import UploaderArquivo from '@/componentes/UploaderArquivo.vue'
import EstadoCarregando from '@/componentes/EstadoCarregando.vue'
import EstadoVazio from '@/componentes/EstadoVazio.vue'
import MensagemFeedback from '@/componentes/MensagemFeedback.vue'
import ModalConfirmacao from '@/componentes/ModalConfirmacao.vue'
import { usarSessao } from '@/composables/usarSessao'
import {
  STATUS,
  rotuloTipo,
  rotuloAcaoAuditoria,
  obterSolicitacao,
  listarHistorico,
} from '@/servicos/casos_de_uso/solicitacoes'
import {
  assumirSolicitacao,
  responder,
  anexarFinal,
  concluirSolicitacao,
  cancelarSolicitacaoAdmin,
} from '@/servicos/casos_de_uso/solicitacoesAdmin'
import { formatarData, formatarDataHora } from '@/servicos/casos_de_uso/formato'
import {
  acceptSolicitacoes,
  hintSolicitacoes,
  validarAnexoSolicitacao,
} from '@/servicos/casos_de_uso/regrasUpload'
import { iconeTipoSolicitacao } from '@/modulos/solicitacoes/apresentacaoTipos'
import { dispararEvento } from '@/servicos/firebase/analytics'
import { ACOES, ERROS, PARAMS_ERRO_FORMULARIO } from '@/enums/eventosAnalytics'

const route = useRoute()
const { estado, podeAgirSolicitacoesSetor } = usarSessao()

const solicitacao = ref(null)
const historico = ref([])
const carregandoInicial = ref(true)
const erro = ref('')

const comentario = ref('')
const arquivoSelecionado = ref(null)
const erroAnexo = ref('')

// Regras do anexo final (PDF, 2 MB) — fonte única em regrasUpload.js.
const acceptAnexo = acceptSolicitacoes()
const hintAnexo = hintSolicitacoes()

const assumindo = ref(false)
const salvandoComentario = ref(false)
const anexando = ref(false)
const concluindo = ref(false)
const cancelando = ref(false)
const confirmarCancelamento = ref(false)

// Mensagens por seção (cada card exibe o próprio feedback).
const msgAssumir = ref(null) // { texto, tipo }
const msgAnexo = ref(null)
const msgComentario = ref(null)
const msgConcluir = ref(null)

function fb(texto, tipo) {
  return { texto, tipo }
}

const emAberto = computed(() => solicitacao.value?.status === STATUS.EM_ABERTO)
const emAndamento = computed(() => solicitacao.value?.status === STATUS.EM_ANDAMENTO)
// Tratamento (comentário/anexo) só faz sentido enquanto em andamento.
const podeTratar = computed(() => emAndamento.value)

// Estado dos dados (base para a variante dos botões).
const temAnexo = computed(() => !!solicitacao.value?.id_nuvem)
const temComentario = computed(() => !!solicitacao.value?.conclusao)

// Mensagem de confirmação citando o item (tipo + pessoa afetada).
const mensagemCancelamento = computed(() => {
  const s = solicitacao.value
  if (!s) {
    return 'Esta ação não pode ser desfeita.'
  }
  const pessoa = s.nome_beneficiario ? ` de ${s.nome_beneficiario}` : ''
  return `Cancelar a solicitação de ${rotuloTipo(s.tipo)}${pessoa}? Esta ação não pode ser desfeita.`
})

function rotuloAcao(h) {
  return rotuloAcaoAuditoria(h.acao)
}

async function carregar() {
  erro.value = ''

  try {
    const sol = await obterSolicitacao(route.params.id)

    if (!sol) {
      erro.value = 'Solicitação não encontrada.'
      return
    }

    if (sol.id_setor !== estado.setorAtivo) {
      erro.value = 'Esta solicitação não pertence ao seu setor ativo.'
      return
    }

    solicitacao.value = sol
    // `conclusao` é o campo persistido; "Comentário" é só o rótulo de UI.
    comentario.value = sol.conclusao || ''
    historico.value = await listarHistorico(sol.id_solicitacao)
  } catch {
    erro.value = 'Não foi possível carregar a solicitação.'
  } finally {
    carregandoInicial.value = false
  }
}

function aoSelecionarArquivo(file) {
  arquivoSelecionado.value = file

  if (!file) {
    erroAnexo.value = ''
    return
  }

  dispararEvento(ACOES.SOLICITACOES_SELECIONAR_ANEXO)
  const { ok, erro } = validarAnexoSolicitacao(file)
  erroAnexo.value = ok ? '' : erro
}

async function assumir() {
  msgAssumir.value = null
  assumindo.value = true
  dispararEvento(ACOES.SOLICITACOES_ASSUMIR, { tipo: solicitacao.value?.tipo })

  try {
    const resultado = await assumirSolicitacao(
      solicitacao.value,
      estado.contexto.id_usuario,
      estado.contexto.nome_completo,
    )
    aplicarResultadoAssumir(resultado)
    await carregar()
  } catch {
    msgAssumir.value = fb('Não foi possível assumir.', 'erro')
  } finally {
    assumindo.value = false
  }
}

function aplicarResultadoAssumir(resultado) {
  if (resultado.ok) {
    msgAssumir.value = fb('Solicitação assumida.', 'sucesso')
    return
  }

  const jaAssumida = resultado.motivo === 'nao_em_aberto'
  const texto = jaAssumida
    ? 'Esta solicitação já foi assumida ou não está mais em aberto.'
    : 'Solicitação indisponível.'

  msgAssumir.value = fb(texto, 'erro')
}

async function salvarComentario() {
  msgComentario.value = null
  salvandoComentario.value = true
  dispararEvento(ACOES.SOLICITACOES_SALVAR_COMENTARIO)

  try {
    await responder(solicitacao.value, comentario.value, estado.contexto.id_usuario)
    msgComentario.value = fb('Comentário salvo.', 'sucesso')
    await carregar()
  } catch (e) {
    dispararEvento(ERROS.ERRO_INTEGRACAO_FIREBASE, { operacao: 'salvar_comentario' })
    msgComentario.value = fb(e?.message || 'Não foi possível salvar o comentário.', 'erro')
  } finally {
    salvandoComentario.value = false
  }
}

async function anexar() {
  msgAnexo.value = null

  const { ok, erro } = validarAnexoSolicitacao(arquivoSelecionado.value)

  if (!ok) {
    erroAnexo.value = erro
    return
  }

  erroAnexo.value = ''
  anexando.value = true
  dispararEvento(ACOES.SOLICITACOES_ANEXAR_ARQUIVO)

  try {
    await anexarFinal(solicitacao.value, arquivoSelecionado.value, estado.contexto.id_usuario)
    arquivoSelecionado.value = null
    msgAnexo.value = fb('Anexo vinculado.', 'sucesso')
    await carregar()
  } catch (e) {
    dispararEvento(ERROS.ERRO_INTEGRACAO_FIREBASE, { operacao: 'anexar_final' })
    msgAnexo.value = fb(e?.message || 'Não foi possível anexar.', 'erro')
  } finally {
    anexando.value = false
  }
}

async function concluir() {
  msgConcluir.value = null
  concluindo.value = true
  dispararEvento(ACOES.SOLICITACOES_CONCLUIR, { tipo: solicitacao.value?.tipo })

  try {
    await concluirSolicitacao(solicitacao.value, estado.contexto.id_usuario)
    msgConcluir.value = fb('Solicitação concluída.', 'sucesso')
    await carregar()
  } catch (e) {
    dispararEvento(ERROS.ERRO_FORMULARIO, { formulario: PARAMS_ERRO_FORMULARIO.SOLICITACAO_CONCLUIR })
    msgConcluir.value = fb(e?.message || 'Não foi possível concluir.', 'erro')
  } finally {
    concluindo.value = false
  }
}

function pedirCancelamento() {
  dispararEvento(ACOES.SOLICITACOES_CANCELAR, { tipo: solicitacao.value?.tipo })
  confirmarCancelamento.value = true
}

async function confirmarCancelar() {
  cancelando.value = true
  dispararEvento(ACOES.SOLICITACOES_CONFIRMAR_CANCELAR, { tipo: solicitacao.value?.tipo })

  try {
    await cancelarSolicitacaoAdmin(solicitacao.value, estado.contexto.id_usuario)
    confirmarCancelamento.value = false
    msgAssumir.value = fb('Solicitação cancelada.', 'sucesso')
    await carregar()
  } catch (e) {
    confirmarCancelamento.value = false
    msgAssumir.value = fb(e?.message || 'Não foi possível cancelar.', 'erro')
  } finally {
    cancelando.value = false
  }
}

onMounted(carregar)
</script>

<style scoped>
.topo {
  display: flex;
  align-items: center;
  gap: var(--espaco-sm);
  margin-bottom: var(--espaco-md);
  flex-wrap: wrap;
}
.topo__icone {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  color: var(--cor-primaria);
}
.secao__ajuda {
  margin: 0 0 var(--espaco-md);
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.topo__tipo {
  margin: 0;
  flex: 1;
  font-size: var(--fonte-tamanho-lg);
  word-break: break-word;
  overflow-wrap: anywhere;
}
.dados {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--espaco-md);
  margin: 0 0 var(--espaco-md);
}
.dados dt {
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}
.dados dd {
  margin: var(--espaco-xs) 0 0;
  font-weight: 600;
  word-break: break-word;
  overflow-wrap: anywhere;
}
.mensagem {
  padding: var(--espaco-sm) var(--espaco-md);
  border-radius: var(--raio-md);
  background: var(--cor-primaria-clara);
  margin-bottom: var(--espaco-md);
}
.mensagem__autor {
  font-size: var(--fonte-tamanho-sm);
  font-weight: 600;
  color: var(--cor-texto-suave);
}
.mensagem__texto {
  margin: var(--espaco-xs) 0 0;
  white-space: pre-wrap;
}
.secao__titulo {
  margin: 0 0 var(--espaco-md);
  font-size: var(--fonte-tamanho-md);
}
.secao__acoes {
  margin-top: var(--espaco-sm);
}
.historico {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--espaco-sm);
}
.historico__item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--espaco-sm);
  font-size: var(--fonte-tamanho-sm);
}
.historico__data {
  color: var(--cor-texto-suave);
}
@media (min-width: 600px) {
  .dados {
    grid-template-columns: 1fr 1fr;
    gap: var(--espaco-md) var(--espaco-lg);
  }
  .topo {
    align-items: center;
    flex-wrap: nowrap;
  }
}
</style>
