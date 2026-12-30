import { httpsCallable } from 'firebase/functions'
import { functionsUsuarios } from '@/servicos/firebase'

const TEMPO_LIMITE_MS = 20000

async function chamar(nomeCallable, dados) {
  const callable = httpsCallable(functionsUsuarios, nomeCallable, { timeout: TEMPO_LIMITE_MS })
  const resposta = await callable(dados)
  return resposta.data
}

export function listarUsuarios({ limite, cursor, ordenarPor, direcao, buscaCampo, buscaTexto }) {
  const dados = {
    limite,
    cursor,
    ordenar_por: ordenarPor,
    direcao,
  }

  if (typeof buscaTexto === 'string' && buscaTexto.trim() !== '') {
    dados.busca_campo = buscaCampo
    dados.busca_texto = buscaTexto
  }

  return chamar('usuariosListar', dados)
}

export function listarSetoresElegiveis() {
  return chamar('usuariosSetoresElegiveis')
}

export function detalharUsuario(idUsuario) {
  return chamar('usuariosDetalhar', { id_usuario: idUsuario })
}

export function criarUsuario(payload) {
  return chamar('usuariosCriar', payload)
}

export function editarUsuario(payload) {
  return chamar('usuariosEditar', payload)
}

export function alterarStatusUsuario(payload) {
  return chamar('usuariosAlterarStatus', payload)
}

export function consultarOperacao(idOperacao) {
  return chamar('usuariosOperacao', { id_operacao: idOperacao })
}

export function retomarOperacao(idOperacao) {
  return chamar('usuariosOperacao', { id_operacao: idOperacao, retomar: true })
}
