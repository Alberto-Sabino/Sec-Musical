import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CAP } from '../../src/enums/capabilities.js'
import { capabilitiesDoPreset } from '../../src/enums/presets.js'
import {
  calcularAlteracoes,
  capabilitiesVazias,
  descreverEfeitosDasAlteracoes,
  formularioDoDetalhe,
  formularioVazio,
} from '../../src/servicos/casos_de_uso/usuarios.js'
import {
  capabilitiesIguais,
  classificarEstadoDaOperacao,
  criacaoTemAlteracoes,
  criarOpcoesDeSetor,
  diferencaDePermissoes,
  haAlteracaoManualDePermissoes,
  listarCamposAlterados,
  montarAvisosDaCriacao,
  montarAvisosDaEdicao,
  nomesDosSetores,
  reutilizarTentativa,
} from '../../src/servicos/casos_de_uso/operacaoUsuario.js'

function capabilitiesCom(...chaves) {
  return { ...capabilitiesVazias(), ...Object.fromEntries(chaves.map((chave) => [chave, true])) }
}

test('sem alteração manual quando o mapa é igual ao vazio ou ao último preset aplicado', () => {
  assert.equal(haAlteracaoManualDePermissoes(capabilitiesVazias(), null), false)

  const master = capabilitiesDoPreset('master')
  assert.equal(haAlteracaoManualDePermissoes(master, master), false)
})

test('há alteração manual quando o mapa difere do vazio ou do último preset aplicado', () => {
  const ligadaManualmente = capabilitiesCom(CAP.USUARIOS_VER)
  assert.equal(haAlteracaoManualDePermissoes(ligadaManualmente, null), true)

  const admin = capabilitiesDoPreset('admin')
  const master = capabilitiesDoPreset('master')
  assert.equal(haAlteracaoManualDePermissoes(master, admin), true)
})

test('comparação de capabilities trata ausência como desligada', () => {
  assert.equal(capabilitiesIguais({}, capabilitiesVazias()), true)
  assert.equal(capabilitiesIguais(capabilitiesCom(CAP.USUARIOS_VER), capabilitiesVazias()), false)
})

test('criação sem preenchimento não tem alterações e o chip não conta', () => {
  const formulario = formularioVazio()
  assert.equal(criacaoTemAlteracoes(formulario), false)

  formulario.presetSelecionado = 'master'
  assert.equal(criacaoTemAlteracoes(formulario), false)
})

test('criação com texto, setor ou permissão tem alterações', () => {
  const comTexto = { ...formularioVazio(), nome_completo: 'Ana' }
  const comSetor = { ...formularioVazio(), ids_setor: ['s1'] }
  const comPermissao = { ...formularioVazio(), capabilities: capabilitiesCom(CAP.USUARIOS_VER) }

  assert.equal(criacaoTemAlteracoes(comTexto), true)
  assert.equal(criacaoTemAlteracoes(comSetor), true)
  assert.equal(criacaoTemAlteracoes(comPermissao), true)
  assert.equal(criacaoTemAlteracoes({ ...formularioVazio(), nome_completo: '   ' }), false)
})

test('lista os campos alterados com rótulos legíveis', () => {
  const alteracoes = { cargo: 'x', email: 'a@b.c', capabilities: {} }
  assert.deepEqual(listarCamposAlterados(alteracoes), ['E-mail', 'Cargo', 'Permissões'])
})

test('diferença de permissões separa ativadas e desativadas', () => {
  const antes = capabilitiesCom(CAP.USUARIOS_VER, CAP.SOLICITACOES_CRIAR)
  const depois = capabilitiesCom(CAP.USUARIOS_VER, CAP.USUARIOS_GERENCIAR)
  const { ligadas, desligadas } = diferencaDePermissoes(antes, depois)

  assert.deepEqual(ligadas, ['Gerenciar usuários'])
  assert.deepEqual(desligadas, ['Criar solicitações'])
})

test('nomes de setores usam o rótulo e não expõem o identificador desconhecido', () => {
  const opcoes = criarOpcoesDeSetor([{ id_setor: 's1', nome: 'Orquestra' }])
  assert.deepEqual(opcoes, [{ valor: 's1', rotulo: 'Orquestra' }])
  assert.deepEqual(nomesDosSetores(['s1', 's9'], opcoes), ['Orquestra', 'Setor'])
  assert.deepEqual(criarOpcoesDeSetor(null), [])
})

test('avisos da edição: novo login só quando o efeito exige', () => {
  const detalhe = { capabilities: capabilitiesVazias() }
  const apenasCadastro = descreverEfeitosDasAlteracoes(detalhe, { cargo: 'x' })
  assert.deepEqual(montarAvisosDaEdicao(apenasCadastro), { avisos: [], reforcados: [] })

  const comEmail = descreverEfeitosDasAlteracoes(detalhe, { email: 'novo@x.com' })
  const { avisos } = montarAvisosDaEdicao(comEmail)
  assert.equal(avisos.length, 2)
  assert.match(avisos[0], /entrar novamente em todos os dispositivos/)
  assert.match(avisos[1], /novo e-mail/)
})

test('avisos da edição reforçam a concessão de gestão de usuários e biblioteca global', () => {
  const detalhe = { capabilities: capabilitiesVazias() }
  const formulario = {
    ...formularioDoDetalhe(detalhe),
    capabilities: capabilitiesCom(CAP.USUARIOS_GERENCIAR, CAP.BIBLIOTECA_GERENCIAR_GLOBAL),
  }
  const alteracoes = calcularAlteracoes(detalhe, formulario)
  const { reforcados } = montarAvisosDaEdicao(descreverEfeitosDasAlteracoes(detalhe, alteracoes))

  assert.equal(reforcados.length, 2)
})

test('avisos da criação: reforço por capability administrativa e aviso de mapa vazio', () => {
  assert.deepEqual(
    montarAvisosDaCriacao(capabilitiesCom(CAP.USUARIOS_GERENCIAR)).reforcados.length,
    1,
  )
  assert.equal(
    montarAvisosDaCriacao(capabilitiesCom(CAP.BIBLIOTECA_GERENCIAR_GLOBAL)).reforcados.length,
    1,
  )
  assert.equal(montarAvisosDaCriacao(capabilitiesVazias()).avisos.length, 1)

  const comuns = montarAvisosDaCriacao(capabilitiesCom(CAP.SOLICITACOES_CRIAR))
  assert.deepEqual(comuns, { avisos: [], reforcados: [] })
})

test('tentativa reutiliza o id para o mesmo conteúdo e gera outro quando o conteúdo muda', () => {
  let contador = 0
  const gerarId = () => `id-${(contador += 1)}`

  const primeira = reutilizarTentativa(null, { a: 1 }, gerarId)
  const repetida = reutilizarTentativa(primeira, { a: 1 }, gerarId)
  const alterada = reutilizarTentativa(repetida, { a: 2 }, gerarId)

  assert.equal(primeira.idOperacao, 'id-1')
  assert.equal(repetida, primeira)
  assert.equal(alterada.idOperacao, 'id-2')
  assert.equal(contador, 2)
})

test('classifica o estado da operação consultada', () => {
  assert.equal(classificarEstadoDaOperacao('concluida'), 'concluida')
  assert.equal(classificarEstadoDaOperacao('falhou'), 'falhou')
  assert.equal(classificarEstadoDaOperacao('documento_ok'), 'pendente')
  assert.equal(classificarEstadoDaOperacao('incerta'), 'pendente')
  assert.equal(classificarEstadoDaOperacao(undefined), 'pendente')
})
