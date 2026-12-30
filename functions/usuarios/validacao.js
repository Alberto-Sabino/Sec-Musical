import { TODAS_CAPABILITIES } from '../claims.js'
import { CODIGO, ErroUsuarios } from './erros.js'
import { idOperacaoValido } from './operacoes.js'

const PADRAO_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PADRAO_ID_SETOR = /^[A-Za-z0-9_-]{1,64}$/
const PADRAO_CELULAR = /^[0-9()+\-.\s]+$/

const CAMPOS_CADASTRO = ['nome_completo', 'celular', 'comum_congregacao', 'cargo']
const CAMPOS_SENSIVEIS = ['email', 'capabilities']
const CAMPOS_EDITAVEIS = [...CAMPOS_CADASTRO, ...CAMPOS_SENSIVEIS]
const CAMPOS_NOVO_USUARIO = [...CAMPOS_EDITAVEIS, 'ids_setor']

function recusar(mensagem) {
  throw new ErroUsuarios(CODIGO.VALIDACAO, mensagem)
}

function textoComTamanho(valor, campo, minimo, maximo) {
  const texto = typeof valor === 'string' ? valor.trim() : ''

  if (texto.length < minimo || texto.length > maximo) {
    recusar(`${campo} inválido`)
  }

  return texto
}

function validarNomeCompleto(valor) {
  return textoComTamanho(valor, 'nome_completo', 2, 120)
}

function validarEmail(valor) {
  const email = textoComTamanho(valor, 'email', 3, 254).toLowerCase()

  if (!PADRAO_EMAIL.test(email)) {
    recusar('email inválido')
  }

  return email
}

function validarCelular(valor) {
  const celular = textoComTamanho(valor, 'celular', 8, 40)
  const quantidadeDeDigitos = celular.replace(/\D/g, '').length

  if (!PADRAO_CELULAR.test(celular) || quantidadeDeDigitos < 8 || quantidadeDeDigitos > 15) {
    recusar('celular inválido')
  }

  return celular
}

function validarComumCongregacao(valor) {
  return textoComTamanho(valor, 'comum_congregacao', 1, 120)
}

function validarCargo(valor) {
  return textoComTamanho(valor, 'cargo', 1, 80)
}

function validarIdsSetor(valor) {
  if (!Array.isArray(valor) || valor.length === 0) {
    recusar('ids_setor inválido')
  }

  const ids = valor.map((id) => (typeof id === 'string' ? id.trim() : ''))

  if (ids.some((id) => !PADRAO_ID_SETOR.test(id)) || new Set(ids).size !== ids.length) {
    recusar('ids_setor inválido')
  }

  return ids
}

export function validarCapabilities(valor) {
  const objeto = valor && typeof valor === 'object' && !Array.isArray(valor) ? valor : null

  if (!objeto) {
    recusar('capabilities inválido')
  }

  const chaves = Object.keys(objeto)
  const chavesOficiais = chaves.length === TODAS_CAPABILITIES.length
  const todasOficiais = TODAS_CAPABILITIES.every(
    (capability) => typeof objeto[capability] === 'boolean',
  )

  if (!chavesOficiais || !todasOficiais) {
    recusar('capabilities inválido')
  }

  return Object.fromEntries(
    TODAS_CAPABILITIES.map((capability) => [capability, objeto[capability]]),
  )
}

const VALIDADORES = {
  nome_completo: validarNomeCompleto,
  email: validarEmail,
  celular: validarCelular,
  comum_congregacao: validarComumCongregacao,
  cargo: validarCargo,
  ids_setor: validarIdsSetor,
  capabilities: validarCapabilities,
}

export function validarCadastroNovo(entrada) {
  if (!entrada || typeof entrada !== 'object') {
    recusar('payload inválido')
  }

  return Object.fromEntries(
    CAMPOS_NOVO_USUARIO.map((campo) => [campo, VALIDADORES[campo](entrada[campo])]),
  )
}

export function validarAlteracoes(alteracoes) {
  if (!alteracoes || typeof alteracoes !== 'object' || Array.isArray(alteracoes)) {
    recusar('alteracoes inválido')
  }

  const campos = Object.keys(alteracoes)

  if (campos.length === 0 || campos.some((campo) => !CAMPOS_EDITAVEIS.includes(campo))) {
    recusar('alteracoes inválido')
  }

  return Object.fromEntries(campos.map((campo) => [campo, VALIDADORES[campo](alteracoes[campo])]))
}

export function possuiAlteracaoSensivel(alteracoes) {
  return Object.keys(alteracoes).some((campo) => CAMPOS_SENSIVEIS.includes(campo))
}

export function validarIdOperacao(idOperacao) {
  if (!idOperacaoValido(idOperacao)) {
    recusar('id_operacao inválido')
  }

  return idOperacao
}

export function validarIdUsuario(idUsuario) {
  if (typeof idUsuario !== 'string' || !/^[A-Za-z0-9]{1,128}$/.test(idUsuario)) {
    recusar('id_usuario inválido')
  }

  return idUsuario
}

export function validarVersao(versao) {
  if (typeof versao !== 'string' || !/^\d+\.\d+$/.test(versao)) {
    recusar('versao inválida')
  }

  return versao
}
