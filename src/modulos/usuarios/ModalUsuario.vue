<template>
  <ModalFormulario :aberto="aberto" :titulo="titulo" :bloqueado="executando" @fechar="pedirFechar">
    <EstadoCarregando v-if="carregando" />

    <MensagemFeedback v-else-if="indisponivel" tipo="info">
      Detalhes indisponíveis para sua abrangência.
    </MensagemFeedback>

    <div v-else-if="erroCarga">
      <MensagemFeedback tipo="erro">{{ erroCarga }}</MensagemFeedback>
      <BaseBotao variante="secundario" @click="carregar">Tentar novamente</BaseBotao>
    </div>

    <form v-else-if="formulario" class="usuario" novalidate @submit.prevent>
      <dl v-if="!ehCriacao" class="usuario__info">
        <div>
          <dt>Situação</dt>
          <dd>{{ detalhe.ativo ? 'Ativo' : 'Inativo' }}</dd>
        </div>
        <div>
          <dt>Setores</dt>
          <dd>{{ nomesDosSetoresDoUsuario }}</dd>
        </div>
        <div>
          <dt>Identificador</dt>
          <dd class="usuario__identificador">{{ idUsuario }}</dd>
        </div>
      </dl>

      <p v-if="ehProprio" class="usuario__texto">Você não pode desativar a própria conta.</p>

      <p v-else-if="!ehCriacao && haAlteracoes" class="usuario__texto">
        Salve as alterações antes de mudar a situação.
      </p>

      <p v-if="ehCriacao" class="usuario__texto">
        A conta terá acesso provisório e exigirá a troca da senha no primeiro acesso.
      </p>

      <MensagemFeedback v-if="detalhe?.operacao_pendente" tipo="alerta">
        Há uma operação em andamento para este usuário. As alterações ficam indisponíveis até ela
        ser concluída.
      </MensagemFeedback>

      <MensagemFeedback v-if="falha" :tipo="tipoDaFalha">{{ falha.mensagem }}</MensagemFeedback>

      <div v-if="incerta" class="usuario__incerto">
        <MensagemFeedback tipo="alerta">
          <p class="usuario__paragrafo">{{ incerta.mensagem }}</p>
          <p class="usuario__paragrafo">
            Identificador da operação: <strong>{{ incerta.idOperacao }}</strong>
          </p>
        </MensagemFeedback>
        <div class="acoes-responsivas">
          <BaseBotao
            variante="secundario"
            :disabled="executando"
            @click="acompanhar(consultarEstado)"
          >
            Consultar estado
          </BaseBotao>
          <BaseBotao :carregando="executando" @click="acompanhar(tentarConcluir)">
            Tentar concluir
          </BaseBotao>
        </div>
      </div>

      <BaseBotao
        v-if="falha?.categoria === 'conflito' && !ehCriacao"
        variante="secundario"
        :disabled="executando"
        @click="pedirRecarga"
      >
        Recarregar dados
      </BaseBotao>

      <CamposUsuario
        :model-value="formulario"
        :erros="erros"
        :escolher-setores="ehCriacao"
        :opcoes-setor="opcoesSetor"
        :disabled="acoesBloqueadas"
        @update:model-value="atualizarFormulario"
      />

      <section class="usuario__secao">
        <h3 class="usuario__subtitulo">Permissões</h3>
        <ChipsSelecao
          v-if="ehCriacao"
          :model-value="formulario.presetSelecionado"
          :opcoes="OPCOES_CHIP_PRESET"
          rotulo-grupo="Modelo de permissões"
          :disabled="acoesBloqueadas"
          @update:model-value="selecionarPreset"
        />
        <PainelCapabilities
          :model-value="formulario.capabilities"
          :disabled="acoesBloqueadas"
          :bloquear-gestao-de-usuarios="ehProprio"
          mensagem-bloqueio="Você não pode remover a própria gestão de usuários."
          @update:model-value="atualizarCapabilities"
        />
      </section>
    </form>

    <template v-if="formulario && !carregando" #rodape>
      <template v-if="ehCriacao">
        <BaseBotao :disabled="acoesBloqueadas" @click="pedirCriacao">Criar usuário</BaseBotao>
      </template>
      <template v-else>
        <BaseBotao
          v-if="detalhe.ativo"
          variante="destrutivo"
          :disabled="acoesBloqueadas || ehProprio || haAlteracoes"
          @click="abrirConfirmacao('desativar')"
        >
          Desativar usuário
        </BaseBotao>
        <BaseBotao
          v-else
          variante="secundario"
          :disabled="acoesBloqueadas || haAlteracoes"
          @click="abrirConfirmacao('reativar')"
        >
          Reativar usuário
        </BaseBotao>
        <BaseBotao :disabled="acoesBloqueadas || !haAlteracoes" @click="pedirSalvamento">
          Salvar alterações
        </BaseBotao>
      </template>
    </template>
  </ModalFormulario>

  <ModalConfirmacao
    :aberto="confirmacaoAberta"
    :titulo="confirmacao.titulo"
    :mensagem="confirmacao.mensagem"
    :rotulo-confirmar="confirmacao.rotuloConfirmar"
    :rotulo-cancelar="confirmacao.rotuloCancelar"
    :destrutivo="confirmacao.destrutivo"
    :carregando="executando"
    @confirmar="confirmar"
    @cancelar="cancelarConfirmacao"
  >
    <div v-if="tipoConfirmacao === 'salvar' && resumoDaEdicao" class="resumo">
      <p class="resumo__titulo">Alterações:</p>
      <ul class="resumo__lista">
        <li v-for="campo in resumoDaEdicao.campos" :key="campo">{{ campo }}</li>
      </ul>
      <p v-if="resumoDaEdicao.permissoes.ligadas.length" class="resumo__linha">
        Permissões ativadas: {{ resumoDaEdicao.permissoes.ligadas.join(', ') }}
      </p>
      <p v-if="resumoDaEdicao.permissoes.desligadas.length" class="resumo__linha">
        Permissões desativadas: {{ resumoDaEdicao.permissoes.desligadas.join(', ') }}
      </p>
    </div>

    <div v-if="tipoConfirmacao === 'criar' && resumoDaCriacao" class="resumo">
      <ul class="resumo__lista">
        <li v-for="linha in resumoDaCriacao.dados" :key="linha">{{ linha }}</li>
      </ul>
      <p class="resumo__linha">Setores: {{ resumoDaCriacao.setores.join(', ') }}</p>
      <p class="resumo__linha">
        Permissões:
        {{ resumoDaCriacao.permissoes.length ? resumoDaCriacao.permissoes.join(', ') : 'nenhuma' }}
      </p>
    </div>
    <MensagemFeedback v-for="texto in avisosDaConfirmacao.reforcados" :key="texto" tipo="erro">
      <strong>{{ texto }}</strong>
    </MensagemFeedback>
    <MensagemFeedback v-for="texto in avisosDaConfirmacao.avisos" :key="texto" tipo="alerta">
      {{ texto }}
    </MensagemFeedback>
  </ModalConfirmacao>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import BaseBotao from '@/componentes/BaseBotao.vue'
import ChipsSelecao from '@/componentes/ChipsSelecao.vue'
import EstadoCarregando from '@/componentes/EstadoCarregando.vue'
import MensagemFeedback from '@/componentes/MensagemFeedback.vue'
import ModalConfirmacao from '@/componentes/ModalConfirmacao.vue'
import ModalFormulario from '@/componentes/ModalFormulario.vue'
import { registrarGuardaFormulario } from '@/composables/usarGuardaFormulario'
import { usarOperacaoUsuario } from '@/composables/usarOperacaoUsuario'
import { usarSessao } from '@/composables/usarSessao'
import {
  OPCOES_CHIP_PRESET,
  aplicarPreset,
  calcularAlteracoes,
  validarCamposAlterados,
  descreverEfeitosDasAlteracoes,
  ehProprioUsuario,
  formularioDoDetalhe,
  formularioVazio,
  interpretarErro,
  montarPayloadCriacao,
  montarPayloadEdicao,
  montarPayloadStatus,
  resumirCapabilitiesAtivas,
  validarFormulario,
} from '@/servicos/casos_de_uso/usuarios'
import {
  MENSAGENS_DE_SUCESSO,
  criacaoTemAlteracoes,
  criarOpcoesDeSetor,
  diferencaDePermissoes,
  haAlteracaoManualDePermissoes,
  listarCamposAlterados,
  montarAvisosDaCriacao,
  montarAvisosDaEdicao,
  nomesDosSetores,
} from '@/servicos/casos_de_uso/operacaoUsuario'
import {
  alterarStatusUsuario,
  criarUsuario,
  detalharUsuario,
  editarUsuario,
  listarSetoresElegiveis,
} from '@/servicos/repositorios/repositorioUsuarios'
import CamposUsuario from './CamposUsuario.vue'
import PainelCapabilities from './PainelCapabilities.vue'

const props = defineProps({
  aberto: Boolean,
  modo: { type: String, default: 'detalhes' },
  idUsuario: { type: String, default: null },
})

const emit = defineEmits(['fechar', 'alterado'])

const MENSAGEM_ERRO_DE_CARGA = 'Não foi possível carregar os dados. Tente novamente.'

const CONFIRMACAO_NENHUMA = {
  titulo: 'Confirmar ação',
  mensagem: '',
  rotuloConfirmar: 'Confirmar',
  rotuloCancelar: 'Cancelar',
  destrutivo: false,
}

const { estado } = usarSessao()
const {
  executando,
  falha,
  incerta,
  enviar,
  consultarEstado,
  tentarConcluir,
  limparFalha,
  reiniciar,
} = usarOperacaoUsuario()

const detalhe = ref(null)
const formulario = ref(null)
const opcoesSetor = ref([])
const carregando = ref(false)
const indisponivel = ref(false)
const erroCarga = ref('')
const erros = ref({})
const ultimoMapaAplicado = ref(null)
const presetPendente = ref('')
const tipoConfirmacao = ref('')
const confirmacaoAberta = ref(false)
const acaoEmAndamento = ref('')

let contadorRequisicao = 0

const ehCriacao = computed(() => props.modo === 'criar')

const titulo = computed(() => (ehCriacao.value ? 'Novo usuário' : 'Detalhes do usuário'))

const ehProprio = computed(
  () => !ehCriacao.value && ehProprioUsuario(estado.contexto?.id_usuario, props.idUsuario),
)

const alteracoes = computed(() =>
  detalhe.value && formulario.value ? calcularAlteracoes(detalhe.value, formulario.value) : {},
)

const haAlteracoes = computed(() => Object.keys(alteracoes.value).length > 0)

const formularioSujo = computed(() => {
  if (!formulario.value) {
    return false
  }
  return ehCriacao.value ? criacaoTemAlteracoes(formulario.value) : haAlteracoes.value
})

const acoesBloqueadas = computed(
  () => executando.value || Boolean(incerta.value) || detalhe.value?.operacao_pendente === true,
)

const tipoDaFalha = computed(() => (falha.value?.categoria === 'conflito' ? 'alerta' : 'erro'))

const nomesDosSetoresDoUsuario = computed(() =>
  (detalhe.value?.setores ?? []).map(({ nome }) => nome).join(', '),
)

const resumoDaEdicao = computed(() => {
  if (!detalhe.value || !formulario.value) {
    return null
  }

  const efeitos = descreverEfeitosDasAlteracoes(detalhe.value, alteracoes.value)
  return {
    campos: listarCamposAlterados(alteracoes.value),
    permissoes: diferencaDePermissoes(detalhe.value.capabilities, formulario.value.capabilities),
    ...montarAvisosDaEdicao(efeitos),
  }
})

const resumoDaCriacao = computed(() => {
  if (!formulario.value) {
    return null
  }

  const { nome_completo, email, celular, comum_congregacao, cargo } = formulario.value

  return {
    dados: [
      `Nome: ${nome_completo.trim()}`,
      `E-mail: ${email.trim()}`,
      `Celular: ${celular.trim()}`,
      `Comum congregação: ${comum_congregacao.trim()}`,
      `Cargo: ${cargo.trim()}`,
    ],
    setores: nomesDosSetores(formulario.value.ids_setor, opcoesSetor.value),
    permissoes: resumirCapabilitiesAtivas(formulario.value.capabilities),
    ...montarAvisosDaCriacao(formulario.value.capabilities),
  }
})

const avisosDaConfirmacao = computed(() => {
  const resumo = { salvar: resumoDaEdicao.value, criar: resumoDaCriacao.value }[
    tipoConfirmacao.value
  ]
  return { avisos: resumo?.avisos ?? [], reforcados: resumo?.reforcados ?? [] }
})

const confirmacao = computed(() => {
  const nomeDoAlvo = detalhe.value?.nome_completo ?? ''

  const confirmacoes = {
    salvar: {
      titulo: 'Salvar alterações',
      mensagem: `Confirme as alterações de ${nomeDoAlvo}.`,
      rotuloConfirmar: 'Salvar',
    },
    criar: {
      titulo: 'Criar usuário',
      mensagem: 'Confirme os dados do novo usuário.',
      rotuloConfirmar: 'Criar usuário',
    },
    desativar: {
      titulo: 'Desativar usuário',
      mensagem: `${nomeDoAlvo} perderá o acesso ao portal e precisará entrar novamente. A conta não é excluída: o histórico é preservado e o usuário pode ser reativado.`,
      rotuloConfirmar: 'Desativar usuário',
      destrutivo: true,
    },
    reativar: {
      titulo: 'Reativar usuário',
      mensagem: `${nomeDoAlvo} voltará a ter acesso. A senha não é redefinida e o usuário precisará entrar novamente.`,
      rotuloConfirmar: 'Reativar usuário',
    },
    preset: {
      titulo: 'Substituir permissões',
      mensagem: 'Aplicar este modelo substitui as permissões escolhidas até agora.',
      rotuloConfirmar: 'Substituir',
    },
    descartar: {
      titulo: 'Descartar alterações',
      mensagem: 'Há alterações não salvas. Deseja descartá-las e fechar?',
      rotuloConfirmar: 'Descartar',
      rotuloCancelar: 'Continuar editando',
      destrutivo: true,
    },
    recarregar: {
      titulo: 'Recarregar dados',
      mensagem: 'As alterações feitas aqui serão descartadas e os dados atuais serão carregados.',
      rotuloConfirmar: 'Recarregar',
      destrutivo: true,
    },
  }

  return { ...CONFIRMACAO_NENHUMA, ...confirmacoes[tipoConfirmacao.value] }
})

registrarGuardaFormulario(() => props.aberto && formularioSujo.value)

function limparTudo() {
  contadorRequisicao += 1
  reiniciar()
  detalhe.value = null
  formulario.value = null
  opcoesSetor.value = []
  carregando.value = false
  indisponivel.value = false
  erroCarga.value = ''
  erros.value = {}
  ultimoMapaAplicado.value = null
  presetPendente.value = ''
  confirmacaoAberta.value = false
}

function encerrarPorSessao() {
  limparTudo()
  emit('fechar')
}

function tratarErroDeCarga(erro) {
  const { codigo, categoria } = interpretarErro(erro)

  if (codigo === 'escopo-negado') {
    indisponivel.value = true
  } else if (categoria === 'sessao') {
    encerrarPorSessao()
  } else {
    erroCarga.value = MENSAGEM_ERRO_DE_CARGA
  }
}

function buscarDetalhe() {
  return ehCriacao.value ? Promise.resolve(null) : detalharUsuario(props.idUsuario)
}

async function carregar() {
  limparTudo()
  const requisicao = contadorRequisicao
  carregando.value = true

  try {
    const [detalheRecebido, setores] = await Promise.all([
      buscarDetalhe(),
      ehCriacao.value ? listarSetoresElegiveis() : [],
    ])

    if (requisicao !== contadorRequisicao) {
      return
    }

    detalhe.value = detalheRecebido
    opcoesSetor.value = criarOpcoesDeSetor(setores)
    formulario.value = ehCriacao.value ? formularioVazio() : formularioDoDetalhe(detalheRecebido)
  } catch (erro) {
    if (requisicao === contadorRequisicao) {
      tratarErroDeCarga(erro)
    }
  } finally {
    if (requisicao === contadorRequisicao) {
      carregando.value = false
    }
  }
}

function atualizarFormulario(novoFormulario) {
  formulario.value = novoFormulario

  if (falha.value?.categoria === 'sem_efeito') {
    limparFalha()
  }

  if (Object.keys(erros.value).length > 0) {
    erros.value = validarAtual(novoFormulario).erros
  }
}

function atualizarCapabilities(novasCapabilities) {
  const novoFormulario = { ...formulario.value, capabilities: novasCapabilities }

  if (ehCriacao.value) {
    novoFormulario.presetSelecionado = 'personalizado'
  }

  atualizarFormulario(novoFormulario)
}

function aplicarPresetEscolhido(idPreset) {
  const mapa = aplicarPreset(idPreset)
  ultimoMapaAplicado.value = { ...mapa }
  atualizarFormulario({
    ...formulario.value,
    capabilities: { ...mapa },
    presetSelecionado: idPreset,
  })
}

function selecionarPreset(idPreset) {
  if (idPreset === 'personalizado') {
    formulario.value = { ...formulario.value, presetSelecionado: idPreset }
    return
  }

  if (haAlteracaoManualDePermissoes(formulario.value.capabilities, ultimoMapaAplicado.value)) {
    presetPendente.value = idPreset
    abrirConfirmacao('preset')
    return
  }

  aplicarPresetEscolhido(idPreset)
}

function abrirConfirmacao(tipo) {
  tipoConfirmacao.value = tipo
  confirmacaoAberta.value = true
}

function cancelarConfirmacao() {
  if (executando.value) {
    return
  }
  confirmacaoAberta.value = false
  presetPendente.value = ''
}

function pedirFechar() {
  if (executando.value) {
    return
  }

  if (formularioSujo.value) {
    abrirConfirmacao('descartar')
    return
  }

  emit('fechar')
}

function pedirRecarga() {
  if (formularioSujo.value) {
    abrirConfirmacao('recarregar')
    return
  }

  carregar()
}

function validarAtual(formularioAtual) {
  return ehCriacao.value
    ? validarFormulario(formularioAtual)
    : validarCamposAlterados(detalhe.value, formularioAtual)
}

function validarAntesDeConfirmar() {
  const validacao = validarAtual(formulario.value)
  erros.value = validacao.erros
  return validacao.ok
}

function pedirSalvamento() {
  if (validarAntesDeConfirmar()) {
    abrirConfirmacao('salvar')
  }
}

function pedirCriacao() {
  if (validarAntesDeConfirmar()) {
    abrirConfirmacao('criar')
  }
}

function concluirComSucesso() {
  const mensagem = MENSAGENS_DE_SUCESSO[acaoEmAndamento.value]
  limparTudo()
  emit('alterado', mensagem)
  emit('fechar')
}

function tratarResultado(resultado) {
  if (resultado.categoria === 'obsoleto') {
    return
  }

  confirmacaoAberta.value = false

  if (resultado.ok) {
    concluirComSucesso()
  } else if (resultado.categoria === 'sessao') {
    encerrarPorSessao()
  }
}

async function executar(acao, conteudo, chamar) {
  acaoEmAndamento.value = acao
  tratarResultado(await enviar(conteudo, chamar))
}

async function acompanhar(operacao) {
  tratarResultado(await operacao())
}

function criar() {
  const formularioEnviado = formulario.value

  return executar('criar', montarPayloadCriacao('', formularioEnviado), (idOperacao) =>
    criarUsuario(montarPayloadCriacao(idOperacao, formularioEnviado)),
  )
}

function salvar() {
  const dados = { idUsuario: props.idUsuario, versao: detalhe.value.versao }
  const alteracoesEnviadas = alteracoes.value

  return executar(
    'editar',
    montarPayloadEdicao({ idOperacao: '', ...dados, alteracoes: alteracoesEnviadas }),
    (idOperacao) =>
      editarUsuario(montarPayloadEdicao({ idOperacao, ...dados, alteracoes: alteracoesEnviadas })),
  )
}

function alterarSituacao(ativo) {
  const dados = { idUsuario: props.idUsuario, versao: detalhe.value.versao, ativo }

  return executar(
    ativo ? 'reativar' : 'desativar',
    montarPayloadStatus({ idOperacao: '', ...dados }),
    (idOperacao) => alterarStatusUsuario(montarPayloadStatus({ idOperacao, ...dados })),
  )
}

const ACOES_DE_CONFIRMACAO = {
  salvar: salvar,
  criar: criar,
  desativar: () => alterarSituacao(false),
  reativar: () => alterarSituacao(true),
  preset: () => {
    confirmacaoAberta.value = false
    aplicarPresetEscolhido(presetPendente.value)
    presetPendente.value = ''
  },
  descartar: () => {
    confirmacaoAberta.value = false
    emit('fechar')
  },
  recarregar: carregar,
}

function confirmar() {
  if (!executando.value) {
    ACOES_DE_CONFIRMACAO[tipoConfirmacao.value]?.()
  }
}

watch(
  () => [props.aberto, props.modo, props.idUsuario],
  ([aberto]) => {
    if (aberto) {
      carregar()
    } else {
      limparTudo()
    }
  },
  { immediate: true },
)

watch(
  () => estado.contexto?.id_usuario,
  () => {
    limparTudo()
    if (props.aberto) {
      emit('fechar')
    }
  },
)
</script>

<style scoped>
.usuario {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
}

.usuario__info {
  display: grid;
  gap: var(--espaco-sm);
  margin: 0;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}

.usuario__info dt {
  font-weight: 600;
}

.usuario__info dd {
  margin: 0;
}

.usuario__identificador {
  overflow-wrap: anywhere;
}

.usuario__texto {
  margin: 0;
  color: var(--cor-texto-suave);
}

.usuario__paragrafo {
  margin: 0 0 var(--espaco-xs);
  overflow-wrap: anywhere;
}

.usuario__secao {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
}

.usuario__subtitulo {
  margin: 0;
  font-size: var(--fonte-tamanho-md);
}

.resumo {
  margin-bottom: var(--espaco-md);
  font-size: var(--fonte-tamanho-sm);
}

.resumo__titulo,
.resumo__linha {
  margin: var(--espaco-xs) 0;
}

.resumo__lista {
  margin: var(--espaco-xs) 0;
  padding-left: var(--espaco-lg);
}
</style>
