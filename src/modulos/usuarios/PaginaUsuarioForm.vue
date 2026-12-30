<template>
  <ContainerPagina>
    <CabecalhoPagina
      :titulo="ehCriacao ? 'Novo usuário' : 'Editar usuário'"
      :subtitulo="detalhe?.nome_completo"
    />

    <Transition name="form-estado" mode="out-in">
      <EstadoCarregando v-if="carregando" key="carregando" texto="Carregando usuário..." />

      <MensagemFeedback v-else-if="indisponivel" key="indisponivel" tipo="info">
        Detalhes indisponíveis para sua abrangência.
      </MensagemFeedback>

      <div v-else-if="erroCarga" key="erro-carga">
        <MensagemFeedback tipo="erro">{{ erroCarga }}</MensagemFeedback>
        <BaseBotao variante="secundario" @click="carregar">Tentar novamente</BaseBotao>
      </div>

      <BaseCard v-else-if="formulario" key="form">
        <form class="usuario" novalidate @submit.prevent>
          <ResumoUsuario
            v-if="!ehCriacao"
            :id-usuario="idUsuario"
            :ativo="detalhe.ativo"
            :setores="detalhe.setores ?? []"
          />

          <p v-if="ehProprio" class="usuario__texto">Você não pode desativar a própria conta.</p>

          <p v-else-if="!ehCriacao && haAlteracoes" class="usuario__texto">
            Salve as alterações antes de mudar a situação.
          </p>

          <p v-if="ehCriacao" class="usuario__texto">
            A conta terá acesso provisório e exigirá a troca da senha no primeiro acesso.
          </p>

          <MensagemFeedback v-if="detalhe?.operacao_pendente" tipo="alerta">
            Há uma operação em andamento para este usuário. As alterações ficam indisponíveis até
            ela ser concluída.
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
                @click="acompanhar(consultarEstado, PARAMS_USUARIOS_OPERACAO.CONSULTAR)"
              >
                Consultar estado
              </BaseBotao>
              <BaseBotao
                :carregando="executando"
                @click="acompanhar(tentarConcluir, PARAMS_USUARIOS_OPERACAO.CONCLUIR)"
              >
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
            @tocar="tocar"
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

          <MensagemFeedback v-if="mensagemSucesso" tipo="sucesso">
            {{ mensagemSucesso }}
          </MensagemFeedback>

          <div class="usuario__acoes acoes-responsivas">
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
          </div>
        </form>
      </BaseCard>
    </Transition>

    <!-- Dentro do ContainerPagina: a página precisa de raiz única para a route-fade. -->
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
      <div v-if="tipoConfirmacao === 'salvar' && resumoDaEdicao" class="confirmacao">
        <dl class="confirmacao__dados">
          <div
            v-for="item in resumoDaEdicao.dados"
            :key="item.rotulo"
            class="confirmacao__item confirmacao__item--largo"
          >
            <dt>{{ item.rotulo }}</dt>
            <dd>
              <span class="confirmacao__anterior">
                <span class="confirmacao__oculto">Antes: </span>{{ item.anterior || '—' }}
              </span>
              <span class="confirmacao__seta" aria-hidden="true">→</span>
              <span><span class="confirmacao__oculto">Depois: </span>{{ item.novo }}</span>
            </dd>
          </div>
          <div
            v-if="resumoDaEdicao.permissoes.ligadas.length"
            class="confirmacao__item confirmacao__item--largo"
          >
            <dt>Permissões ativadas</dt>
            <dd>
              <ul class="confirmacao__chips">
                <li
                  v-for="permissao in resumoDaEdicao.permissoes.ligadas"
                  :key="permissao"
                  class="confirmacao__chip--ligada"
                >
                  {{ permissao }}
                </li>
              </ul>
            </dd>
          </div>
          <div
            v-if="resumoDaEdicao.permissoes.desligadas.length"
            class="confirmacao__item confirmacao__item--largo"
          >
            <dt>Permissões desativadas</dt>
            <dd>
              <ul class="confirmacao__chips">
                <li
                  v-for="permissao in resumoDaEdicao.permissoes.desligadas"
                  :key="permissao"
                  class="confirmacao__chip--desligada"
                >
                  {{ permissao }}
                </li>
              </ul>
            </dd>
          </div>
        </dl>
      </div>

      <div v-if="tipoConfirmacao === 'criar' && resumoDaCriacao" class="confirmacao">
        <dl class="confirmacao__dados">
          <div
            v-for="item in resumoDaCriacao.dados"
            :key="item.rotulo"
            class="confirmacao__item"
            :class="{ 'confirmacao__item--largo': item.largo }"
          >
            <dt>{{ item.rotulo }}</dt>
            <dd>{{ item.valor }}</dd>
          </div>
          <div class="confirmacao__item confirmacao__item--largo">
            <dt>{{ resumoDaCriacao.setores.length === 1 ? 'Setor' : 'Setores' }}</dt>
            <dd>
              <ul class="confirmacao__chips">
                <li v-for="setor in resumoDaCriacao.setores" :key="setor">{{ setor }}</li>
              </ul>
            </dd>
          </div>
        </dl>
      </div>
      <MensagemFeedback v-if="avisosDaConfirmacao.todos.length" tipo="alerta">
        <ul class="confirmacao__avisos">
          <li v-for="texto in avisosDaConfirmacao.todos" :key="texto">{{ texto }}</li>
        </ul>
      </MensagemFeedback>
    </ModalConfirmacao>
  </ContainerPagina>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BaseBotao from '@/componentes/BaseBotao.vue'
import BaseCard from '@/componentes/BaseCard.vue'
import CabecalhoPagina from '@/componentes/CabecalhoPagina.vue'
import ChipsSelecao from '@/componentes/ChipsSelecao.vue'
import ContainerPagina from '@/componentes/ContainerPagina.vue'
import EstadoCarregando from '@/componentes/EstadoCarregando.vue'
import MensagemFeedback from '@/componentes/MensagemFeedback.vue'
import ModalConfirmacao from '@/componentes/ModalConfirmacao.vue'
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
  formatarCelular,
  formularioDoDetalhe,
  formularioVazio,
  interpretarErro,
  montarPayloadCriacao,
  montarPayloadEdicao,
  montarPayloadStatus,
  validarFormulario,
} from '@/servicos/casos_de_uso/usuarios'
import {
  MENSAGENS_DE_SUCESSO,
  criacaoTemAlteracoes,
  criarOpcoesDeSetor,
  diferencaDePermissoes,
  haAlteracaoManualDePermissoes,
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
import ResumoUsuario from './ResumoUsuario.vue'
import { dispararEvento } from '@/servicos/firebase/analytics'
import {
  ACOES,
  ERROS,
  PARAMS_ERRO_FORMULARIO,
  PARAMS_OPERACAO_USUARIOS,
  PARAMS_USUARIOS_ACAO,
  PARAMS_USUARIOS_ALTERACAO,
  PARAMS_USUARIOS_OPERACAO,
} from '@/enums/eventosAnalytics'

const route = useRoute()
const router = useRouter()

const MENSAGEM_ERRO_DE_CARGA = 'Não foi possível carregar os dados. Tente novamente.'
const ATRASO_REDIRECIONAMENTO_MS = 600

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

const idUsuario = computed(() => route.params.id ?? null)
const ehCriacao = computed(() => !idUsuario.value)

const detalhe = ref(null)
const formulario = ref(null)
const opcoesSetor = ref([])
// Em edição já nasce "carregando" para não exibir o formulário vazio por um frame.
const carregando = ref(!ehCriacao.value)
const indisponivel = ref(false)
const erroCarga = ref('')
const tocados = ref({})
const mensagemSucesso = ref('')
const concluido = ref(false)
const ultimoMapaAplicado = ref(null)
const presetPendente = ref('')
const tipoConfirmacao = ref('')
const confirmacaoAberta = ref(false)
const acaoEmAndamento = ref('')

let contadorRequisicao = 0
let temporizadorRedirecionamento = null

const ehProprio = computed(
  () => !ehCriacao.value && ehProprioUsuario(estado.contexto?.id_usuario, idUsuario.value),
)

const alteracoes = computed(() =>
  detalhe.value && formulario.value ? calcularAlteracoes(detalhe.value, formulario.value) : {},
)

const haAlteracoes = computed(() => Object.keys(alteracoes.value).length > 0)

const formularioSujo = computed(() => {
  if (!formulario.value || concluido.value) {
    return false
  }
  return ehCriacao.value ? criacaoTemAlteracoes(formulario.value) : haAlteracoes.value
})

// Validação em tempo real: o erro de um campo aparece assim que ele é editado ou visitado.
const errosCompletos = computed(() =>
  formulario.value ? validarAtual(formulario.value).erros : {},
)

const erros = computed(() =>
  Object.fromEntries(
    Object.entries(errosCompletos.value).filter(([campo]) => tocados.value[campo]),
  ),
)

const acoesBloqueadas = computed(
  () =>
    executando.value ||
    concluido.value ||
    Boolean(incerta.value) ||
    detalhe.value?.operacao_pendente === true,
)

const tipoDaFalha = computed(() => (falha.value?.categoria === 'conflito' ? 'alerta' : 'erro'))

const CAMPOS_CADASTRAIS = [
  { campo: 'nome_completo', rotulo: 'Nome completo' },
  { campo: 'email', rotulo: 'E-mail' },
  { campo: 'celular', rotulo: 'Celular' },
  { campo: 'cargo', rotulo: 'Cargo' },
  { campo: 'comum_congregacao', rotulo: 'Comum congregação' },
]

const resumoDaEdicao = computed(() => {
  if (!detalhe.value || !formulario.value) {
    return null
  }

  const efeitos = descreverEfeitosDasAlteracoes(detalhe.value, alteracoes.value)
  const exibir = (campo, valor) => (campo === 'celular' ? formatarCelular(valor) : valor)

  return {
    dados: CAMPOS_CADASTRAIS.filter(({ campo }) => campo in alteracoes.value).map(
      ({ campo, rotulo }) => ({
        rotulo,
        anterior: exibir(campo, String(detalhe.value[campo] ?? '').trim()),
        novo: exibir(campo, alteracoes.value[campo]),
      }),
    ),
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
    // Só dados cadastrais e setores: permissões e avisos não entram nesta confirmação.
    dados: [
      { rotulo: 'Nome completo', valor: nome_completo.trim(), largo: true },
      { rotulo: 'E-mail', valor: email.trim(), largo: true },
      { rotulo: 'Celular', valor: celular.trim() },
      { rotulo: 'Cargo', valor: cargo.trim() },
      { rotulo: 'Comum congregação', valor: comum_congregacao.trim(), largo: true },
    ],
    setores: nomesDosSetores(formulario.value.ids_setor, opcoesSetor.value),
  }
})

const avisosDaConfirmacao = computed(() => {
  const resumo = tipoConfirmacao.value === 'salvar' ? resumoDaEdicao.value : null
  // Avisos importantes (reforçados) primeiro, num único bloco de alerta.
  return { todos: [...(resumo?.reforcados ?? []), ...(resumo?.avisos ?? [])] }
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
      mensagem: `${nomeDoAlvo} perderá o acesso ao portal: será desconectado e não conseguirá entrar até ser reativado. A conta não é excluída e o histórico é preservado.`,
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
    recarregar: {
      titulo: 'Recarregar dados',
      mensagem: 'As alterações feitas aqui serão descartadas e os dados atuais serão carregados.',
      rotuloConfirmar: 'Recarregar',
      destrutivo: true,
    },
  }

  return { ...CONFIRMACAO_NENHUMA, ...confirmacoes[tipoConfirmacao.value] }
})

registrarGuardaFormulario(() => formularioSujo.value)

function validarAtual(formularioAtual) {
  return ehCriacao.value
    ? validarFormulario(formularioAtual)
    : validarCamposAlterados(detalhe.value, formularioAtual)
}

function tocar(campo) {
  tocados.value = { ...tocados.value, [campo]: true }
}

function limparTudo() {
  contadorRequisicao += 1
  reiniciar()
  detalhe.value = null
  formulario.value = null
  opcoesSetor.value = []
  carregando.value = false
  indisponivel.value = false
  erroCarga.value = ''
  tocados.value = {}
  mensagemSucesso.value = ''
  concluido.value = false
  ultimoMapaAplicado.value = null
  presetPendente.value = ''
  confirmacaoAberta.value = false
}

function voltarParaLista() {
  router.push({ name: 'usuarios' })
}

function encerrarPorSessao() {
  limparTudo()
  router.replace({ name: 'usuarios' })
}

function tratarErroDeCarga(erro) {
  const { codigo, categoria } = interpretarErro(erro)

  dispararEvento(ERROS.ERRO_INTEGRACAO_FIREBASE, {
    operacao: ehCriacao.value
      ? PARAMS_OPERACAO_USUARIOS.CARREGAR_SETORES
      : PARAMS_OPERACAO_USUARIOS.CARREGAR,
    codigo: codigo ?? categoria,
  })

  if (codigo === 'escopo-negado') {
    indisponivel.value = true
  } else if (categoria === 'sessao') {
    encerrarPorSessao()
  } else {
    erroCarga.value = MENSAGEM_ERRO_DE_CARGA
  }
}

function buscarDetalhe() {
  return ehCriacao.value ? Promise.resolve(null) : detalharUsuario(idUsuario.value)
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
}

function atualizarCapabilities(novasCapabilities) {
  const novoFormulario = { ...formulario.value, capabilities: novasCapabilities }

  if (ehCriacao.value) {
    novoFormulario.presetSelecionado = 'personalizado'
  }

  atualizarFormulario(novoFormulario)
}

function aplicarPresetEscolhido(idPreset) {
  dispararEvento(ACOES.USUARIOS_APLICAR_PRESET, { preset: idPreset })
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

// Confirmações de operação (não as de preset/recarga). Comparado com os eventos de
// sucesso, mede a desistência em cada etapa.
const ACAO_ANALYTICS_DA_CONFIRMACAO = {
  criar: PARAMS_USUARIOS_ACAO.CRIAR,
  salvar: PARAMS_USUARIOS_ACAO.SALVAR,
  desativar: PARAMS_USUARIOS_ACAO.DESATIVAR,
  reativar: PARAMS_USUARIOS_ACAO.REATIVAR,
}

function abrirConfirmacao(tipo) {
  if (ACAO_ANALYTICS_DA_CONFIRMACAO[tipo]) {
    dispararEvento(ACOES.USUARIOS_ABRIR_CONFIRMACAO, { acao: ACAO_ANALYTICS_DA_CONFIRMACAO[tipo] })
  }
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

function pedirRecarga() {
  if (formularioSujo.value) {
    abrirConfirmacao('recarregar')
    return
  }

  carregar()
}

// Ao tentar salvar/criar, revela os erros de todos os campos antes de confirmar.
const formularioAnalytics = computed(() =>
  ehCriacao.value ? PARAMS_ERRO_FORMULARIO.USUARIO_NOVO : PARAMS_ERRO_FORMULARIO.USUARIO_EDITAR,
)

function validarAntesDeConfirmar() {
  const campos = Object.keys(validarFormulario(formulario.value).erros)
  tocados.value = { ...tocados.value, ...Object.fromEntries(campos.map((campo) => [campo, true])) }
  const { ok } = validarAtual(formulario.value)

  if (!ok) {
    dispararEvento(ERROS.ERRO_FORMULARIO, {
      formulario: formularioAnalytics.value,
      motivo: 'validacao',
    })
  }

  return ok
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

function registrarSucesso(acao) {
  if (acao === 'criar') {
    dispararEvento(ACOES.USUARIOS_CRIAR, { preset: formulario.value?.presetSelecionado })
  } else if (acao === 'editar') {
    const { exigeNovoLogin } = descreverEfeitosDasAlteracoes(detalhe.value, alteracoes.value)
    dispararEvento(ACOES.USUARIOS_SALVAR_EDICAO, {
      alteracao: exigeNovoLogin
        ? PARAMS_USUARIOS_ALTERACAO.ACESSO
        : PARAMS_USUARIOS_ALTERACAO.CADASTRO,
    })
  } else {
    dispararEvento(ACOES.USUARIOS_ALTERAR_SITUACAO, { acao })
  }
}

// Falhas do servidor: criar/editar contam como erro de formulário (integração);
// desativar/reativar, como erro de integração. `codigo` é o código estável do
// servidor (ex.: email-em-uso) ou a categoria quando não há código.
function registrarFalha(acao, { categoria, codigo }) {
  if (['ocupado', 'obsoleto'].includes(categoria)) {
    return
  }

  const parametros = { codigo: codigo ?? categoria }

  if (acao === 'criar' || acao === 'editar') {
    dispararEvento(ERROS.ERRO_FORMULARIO, {
      formulario: formularioAnalytics.value,
      motivo: 'integracao',
      ...parametros,
    })
  } else {
    dispararEvento(ERROS.ERRO_INTEGRACAO_FIREBASE, {
      operacao: PARAMS_OPERACAO_USUARIOS.ALTERAR_SITUACAO,
      ...parametros,
    })
  }
}

function concluirComSucesso() {
  registrarSucesso(acaoEmAndamento.value)
  const mensagem = MENSAGENS_DE_SUCESSO[acaoEmAndamento.value]
  concluido.value = true
  mensagemSucesso.value = mensagem
  temporizadorRedirecionamento = setTimeout(voltarParaLista, ATRASO_REDIRECIONAMENTO_MS)
}

function tratarResultado(resultado) {
  if (resultado.categoria === 'obsoleto') {
    return
  }

  confirmacaoAberta.value = false

  if (!resultado.ok) {
    registrarFalha(acaoEmAndamento.value, resultado)
  }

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

async function acompanhar(operacao, acao) {
  dispararEvento(ACOES.USUARIOS_ACOMPANHAR_OPERACAO, { acao })
  tratarResultado(await operacao())
}

function criar() {
  const formularioEnviado = formulario.value

  return executar('criar', montarPayloadCriacao('', formularioEnviado), (idOperacao) =>
    criarUsuario(montarPayloadCriacao(idOperacao, formularioEnviado)),
  )
}

function salvar() {
  const dados = { idUsuario: idUsuario.value, versao: detalhe.value.versao }
  const alteracoesEnviadas = alteracoes.value

  return executar(
    'editar',
    montarPayloadEdicao({ idOperacao: '', ...dados, alteracoes: alteracoesEnviadas }),
    (idOperacao) =>
      editarUsuario(montarPayloadEdicao({ idOperacao, ...dados, alteracoes: alteracoesEnviadas })),
  )
}

function alterarSituacao(ativo) {
  const dados = { idUsuario: idUsuario.value, versao: detalhe.value.versao, ativo }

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
  recarregar: carregar,
}

function confirmar() {
  if (!executando.value) {
    ACOES_DE_CONFIRMACAO[tipoConfirmacao.value]?.()
  }
}

onMounted(carregar)

onBeforeUnmount(() => {
  clearTimeout(temporizadorRedirecionamento)
  contadorRequisicao += 1
})

// Trocar de usuário editado sem sair da página recarrega os dados.
watch(idUsuario, (novo, antigo) => {
  if (novo && novo !== antigo && route.name === 'usuario-editar') {
    carregar()
  }
})

watch(
  () => estado.contexto?.id_usuario,
  (novo, antigo) => {
    if (antigo && novo !== antigo) {
      encerrarPorSessao()
    }
  },
)
</script>

<style scoped>
.usuario__acoes {
  margin-top: var(--espaco-sm);
}

.form-estado-enter-active,
.form-estado-leave-active {
  transition:
    opacity var(--dur-2) var(--ease-standard),
    transform var(--dur-2) var(--ease-standard);
}
.form-estado-enter-from,
.form-estado-leave-to {
  opacity: 0;
  transform: translateY(var(--motion-y));
}

.usuario {
  display: flex;
  flex-direction: column;
  gap: var(--espaco-md);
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

.confirmacao {
  margin-bottom: var(--espaco-md);
  padding: var(--espaco-md);
  background: var(--cor-fundo);
  border: 1px solid var(--cor-borda);
  border-radius: var(--raio-md);
}

.confirmacao__dados {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--espaco-md);
  margin: 0;
}

.confirmacao__item {
  min-width: 0;
}

.confirmacao__item dt {
  margin-bottom: 2px;
  font-size: var(--fonte-tamanho-sm);
  color: var(--cor-texto-suave);
}

.confirmacao__item dd {
  margin: 0;
  font-weight: 600;
  color: var(--cor-texto);
  overflow-wrap: anywhere;
}

.confirmacao__chips {
  display: flex;
  flex-wrap: wrap;
  gap: var(--espaco-xs);
  margin: var(--espaco-xs) 0 0;
  padding: 0;
  list-style: none;
}

.confirmacao__chips li {
  padding: 2px var(--espaco-sm);
  background: var(--cor-primaria-clara);
  color: var(--cor-primaria);
  border-radius: 999px;
  font-size: var(--fonte-tamanho-sm);
}

.confirmacao__item dd:has(.confirmacao__seta) {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: var(--espaco-xs) var(--espaco-sm);
}

.confirmacao__anterior {
  font-weight: 400;
  color: var(--cor-texto-suave);
  text-decoration: line-through;
}

.confirmacao__seta {
  color: var(--cor-texto-suave);
}

.confirmacao__oculto {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

.confirmacao__chips li.confirmacao__chip--ligada {
  background: var(--cor-sucesso-fundo);
  color: var(--cor-sucesso);
}

.confirmacao__chips li.confirmacao__chip--desligada {
  background: var(--status-cancelada-fundo);
  color: var(--status-cancelada);
}

.confirmacao__avisos {
  margin: 0;
  padding-left: var(--espaco-md);
}

.confirmacao__avisos li + li {
  margin-top: var(--espaco-xs);
}

@media (min-width: 600px) {
  .confirmacao__dados {
    grid-template-columns: 1fr 1fr;
    gap: var(--espaco-md) var(--espaco-lg);
  }

  .confirmacao__item--largo {
    grid-column: 1 / -1;
  }
}
</style>
