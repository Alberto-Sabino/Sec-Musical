import { computed, onUnmounted, ref, watch } from 'vue'
import { usarSessao } from '@/composables/usarSessao'
import {
  avancar,
  criarPilhaInicial,
  cursorAtual,
  podeVoltar,
  voltar,
} from '@/composables/pilhaDeCursores'
import { listarUsuarios } from '@/servicos/repositorios/repositorioUsuarios'
import { dispararEvento } from '@/servicos/firebase/analytics'
import { ERROS, PARAMS_OPERACAO_USUARIOS } from '@/enums/eventosAnalytics'
import {
  ORDENACAO_PADRAO,
  alternarOrdenacao,
  interpretarErro,
} from '@/servicos/casos_de_uso/usuarios'

export const ITENS_POR_PAGINA = 15
const BUSCA_VAZIA = { campo: 'nome_completo', texto: '' }
const MENSAGEM_FALHA_LISTA = 'Não foi possível carregar a lista de usuários.'

function mensagemDoErro(erro) {
  const { categoria, mensagem, codigo } = interpretarErro(erro)
  dispararEvento(ERROS.ERRO_INTEGRACAO_FIREBASE, {
    operacao: PARAMS_OPERACAO_USUARIOS.LISTAR,
    codigo: codigo ?? categoria,
  })
  const mensagemFinal = categoria === 'incerto' ? MENSAGEM_FALHA_LISTA : mensagem
  return { categoria, mensagem: mensagemFinal }
}

export function usarListaUsuarios() {
  const { estado } = usarSessao()

  const itens = ref([])
  const ordenacao = ref({ ...ORDENACAO_PADRAO })
  const pilhaCursores = ref(criarPilhaInicial())
  const proximoCursor = ref(null)
  const busca = ref({ ...BUSCA_VAZIA })
  const total = ref(0)
  const carregando = ref(false)
  const carregouAoMenosUmaVez = ref(false)
  const erro = ref(null)

  let ultimaRequisicao = 0

  const podeIrParaAnterior = computed(() => podeVoltar(pilhaCursores.value))
  const podeIrParaProxima = computed(() => Boolean(proximoCursor.value))
  const pagina = computed(() => pilhaCursores.value.length)
  // Quantos usuários já foram exibidos até o fim da página atual.
  const exibidosAteAgora = computed(
    () => (pagina.value - 1) * ITENS_POR_PAGINA + itens.value.length,
  )
  const filtrando = computed(() => busca.value.texto.trim() !== '')
  const erroDeSessao = computed(() => erro.value?.categoria === 'sessao')

  function limpar() {
    ultimaRequisicao += 1
    itens.value = []
    proximoCursor.value = null
    pilhaCursores.value = criarPilhaInicial()
    ordenacao.value = { ...ORDENACAO_PADRAO }
    busca.value = { ...BUSCA_VAZIA }
    total.value = 0
    carregando.value = false
    carregouAoMenosUmaVez.value = false
    erro.value = null
  }

  async function carregar() {
    ultimaRequisicao += 1
    const requisicao = ultimaRequisicao
    carregando.value = true
    erro.value = null

    try {
      const resposta = await listarUsuarios({
        limite: ITENS_POR_PAGINA,
        cursor: cursorAtual(pilhaCursores.value),
        ordenarPor: ordenacao.value.campo,
        direcao: ordenacao.value.direcao,
        buscaCampo: busca.value.campo,
        buscaTexto: busca.value.texto.trim(),
      })

      if (requisicao !== ultimaRequisicao) {
        return
      }

      itens.value = resposta.itens ?? []
      proximoCursor.value = resposta.proximo_cursor ?? null
      total.value = resposta.total ?? itens.value.length
    } catch (falha) {
      if (requisicao !== ultimaRequisicao) {
        return
      }

      itens.value = []
      proximoCursor.value = null
      total.value = 0
      erro.value = mensagemDoErro(falha)
    } finally {
      if (requisicao === ultimaRequisicao) {
        carregando.value = false
        carregouAoMenosUmaVez.value = true
      }
    }
  }

  function ordenarPor(campo) {
    ordenacao.value = alternarOrdenacao(ordenacao.value, campo)
    pilhaCursores.value = criarPilhaInicial()
    return carregar()
  }

  function buscar({ campo, texto }) {
    busca.value = { campo, texto: String(texto ?? '') }
    pilhaCursores.value = criarPilhaInicial()
    return carregar()
  }

  function irParaProxima() {
    if (!podeIrParaProxima.value || carregando.value) {
      return
    }

    pilhaCursores.value = avancar(pilhaCursores.value, proximoCursor.value)
    return carregar()
  }

  function irParaAnterior() {
    if (!podeIrParaAnterior.value || carregando.value) {
      return
    }

    pilhaCursores.value = voltar(pilhaCursores.value)
    return carregar()
  }

  watch(
    () => estado.contexto?.id_usuario,
    (idUsuario) => {
      limpar()

      if (idUsuario) {
        carregar()
      }
    },
    { immediate: true },
  )

  onUnmounted(limpar)

  return {
    itens,
    ordenacao,
    busca,
    total,
    pagina,
    exibidosAteAgora,
    filtrando,
    carregando,
    carregouAoMenosUmaVez,
    erro,
    erroDeSessao,
    podeIrParaAnterior,
    podeIrParaProxima,
    carregar,
    ordenarPor,
    buscar,
    irParaProxima,
    irParaAnterior,
  }
}
