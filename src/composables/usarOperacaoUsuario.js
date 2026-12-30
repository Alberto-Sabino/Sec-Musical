import { ref } from 'vue'
import { gerarIdOperacao, interpretarErro } from '@/servicos/casos_de_uso/usuarios'
import {
  classificarEstadoDaOperacao,
  reutilizarTentativa,
} from '@/servicos/casos_de_uso/operacaoUsuario'
import { consultarOperacao, retomarOperacao } from '@/servicos/repositorios/repositorioUsuarios'

const MENSAGEM_OPERACAO_FALHOU = 'A operação não foi aplicada. Revise os dados e tente novamente.'

const MENSAGEM_OPERACAO_PENDENTE =
  'A operação ainda não foi concluída. Consulte o estado novamente ou tente concluir.'

export function usarOperacaoUsuario() {
  const executando = ref(false)
  const falha = ref(null)
  const incerta = ref(null)

  let tentativa = null
  let geracao = 0

  function reiniciar() {
    geracao += 1
    tentativa = null
    executando.value = false
    falha.value = null
    incerta.value = null
  }

  function limparFalha() {
    falha.value = null
  }

  function registrarFalha(erro, idOperacao) {
    const { categoria, mensagem, codigo } = interpretarErro(erro)

    if (categoria === 'incerto') {
      incerta.value = { idOperacao, mensagem }
    } else {
      falha.value = { categoria, mensagem }
    }

    if (categoria === 'conflito') {
      tentativa = null
    }

    return { ok: false, categoria, codigo }
  }

  async function enviar(conteudo, chamar) {
    if (executando.value || incerta.value) {
      return { ok: false, categoria: 'ocupado' }
    }

    tentativa = reutilizarTentativa(tentativa, conteudo, gerarIdOperacao)
    const { idOperacao } = tentativa
    const geracaoDoEnvio = geracao

    executando.value = true
    falha.value = null

    try {
      const resposta = await chamar(idOperacao)

      if (geracaoDoEnvio !== geracao) {
        return { ok: false, categoria: 'obsoleto' }
      }

      if (classificarEstadoDaOperacao(resposta?.estado) !== 'concluida') {
        incerta.value = { idOperacao, mensagem: MENSAGEM_OPERACAO_PENDENTE }
        return { ok: false, categoria: 'incerto' }
      }

      tentativa = null
      return { ok: true }
    } catch (erro) {
      if (geracaoDoEnvio !== geracao) {
        return { ok: false, categoria: 'obsoleto' }
      }
      return registrarFalha(erro, idOperacao)
    } finally {
      if (geracaoDoEnvio === geracao) {
        executando.value = false
      }
    }
  }

  function aplicarEstadoDaOperacao(estado) {
    const classe = classificarEstadoDaOperacao(estado)

    if (classe === 'concluida') {
      tentativa = null
      incerta.value = null
      return { ok: true }
    }

    if (classe === 'falhou') {
      tentativa = null
      incerta.value = null
      falha.value = { categoria: 'sem_efeito', mensagem: MENSAGEM_OPERACAO_FALHOU }
      return { ok: false, categoria: 'sem_efeito' }
    }

    incerta.value = { ...incerta.value, mensagem: MENSAGEM_OPERACAO_PENDENTE }
    return { ok: false, categoria: 'incerto' }
  }

  async function acompanhar(chamarServidor) {
    if (executando.value || !incerta.value) {
      return { ok: false, categoria: 'ocupado' }
    }

    const { idOperacao } = incerta.value
    const geracaoDaConsulta = geracao
    executando.value = true

    try {
      const resposta = await chamarServidor(idOperacao)

      if (geracaoDaConsulta !== geracao) {
        return { ok: false, categoria: 'obsoleto' }
      }

      return aplicarEstadoDaOperacao(resposta?.estado)
    } catch (erro) {
      if (geracaoDaConsulta !== geracao) {
        return { ok: false, categoria: 'obsoleto' }
      }

      const { categoria, mensagem } = interpretarErro(erro)
      if (categoria === 'sessao') {
        return { ok: false, categoria }
      }

      incerta.value = { idOperacao, mensagem }
      return { ok: false, categoria: 'incerto' }
    } finally {
      if (geracaoDaConsulta === geracao) {
        executando.value = false
      }
    }
  }

  return {
    executando,
    falha,
    incerta,
    enviar,
    consultarEstado: () => acompanhar(consultarOperacao),
    tentarConcluir: () => acompanhar(retomarOperacao),
    limparFalha,
    reiniciar,
  }
}
