// Testes de conformidade dos nomes e valores de eventos do GA4
// (src/enums/eventosAnalytics.js). Limites do GA4: nome de evento com até 40
// caracteres, valor de parâmetro com até 100. Padrão do projeto: snake_case.
// node:test puro. Rodar: npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as enums from '../../src/enums/eventosAnalytics.js'

const SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/

const nomesDeEvento = [
  enums.EVENTO_ACESSO_TELA,
  ...Object.values(enums.ACOES),
  ...Object.values(enums.ERROS),
]

const gruposDeParametros = Object.entries(enums).filter(([nome]) => nome.startsWith('PARAMS_'))

test('nomes de evento seguem snake_case e o limite de 40 caracteres do GA4', () => {
  for (const nome of nomesDeEvento) {
    assert.match(nome, SNAKE_CASE, `evento fora do padrão: ${nome}`)
    assert.ok(nome.length <= 40, `evento com mais de 40 caracteres: ${nome}`)
  }
})

test('nomes de evento não se repetem', () => {
  const repetidos = nomesDeEvento.filter((nome, indice) => nomesDeEvento.indexOf(nome) !== indice)
  assert.deepEqual(repetidos, [])
})

test('valores de tela seguem snake_case, até 100 caracteres, sem repetição', () => {
  const telas = Object.values(enums.TELAS)
  for (const tela of telas) {
    assert.match(tela, SNAKE_CASE, `tela fora do padrão: ${tela}`)
    assert.ok(tela.length <= 100)
  }
  assert.equal(new Set(telas).size, telas.length)
})

test('valores de PARAMS_* seguem snake_case e o limite de 100 caracteres', () => {
  assert.ok(gruposDeParametros.length > 0)

  for (const [grupo, valores] of gruposDeParametros) {
    const lista = Object.values(valores)
    assert.ok(lista.length > 0, `${grupo} vazio`)
    for (const valor of lista) {
      assert.match(valor, SNAKE_CASE, `${grupo}: valor fora do padrão: ${valor}`)
      assert.ok(valor.length <= 100, `${grupo}: valor com mais de 100 caracteres: ${valor}`)
    }
    assert.equal(new Set(lista).size, lista.length, `${grupo}: valores repetidos`)
  }
})

test('toda rota com meta.tela aponta para uma chave existente em TELAS', () => {
  // O router usa aliases do Vite (@/) e não carrega no node; lemos o arquivo como texto.
  const router = readFileSync(new URL('../../src/router/index.js', import.meta.url), 'utf8')
  const usadas = [...router.matchAll(/tela:\s*TELAS\.([A-Z0-9_]+)/g)].map(([, chave]) => chave)

  assert.ok(usadas.length > 0)
  for (const chave of usadas) {
    assert.ok(chave in enums.TELAS, `TELAS.${chave} usada no router não existe no enum`)
  }
})

test('o módulo Usuários tem telas, ações, erros de formulário e operações registrados', () => {
  assert.deepEqual(
    [enums.TELAS.USUARIOS, enums.TELAS.USUARIO_NOVO, enums.TELAS.USUARIO_EDITAR],
    ['usuarios', 'usuario_novo', 'usuario_editar'],
  )
  assert.equal(enums.PARAMS_ERRO_FORMULARIO.USUARIO_NOVO, 'usuario_novo')
  assert.equal(enums.PARAMS_ERRO_FORMULARIO.USUARIO_EDITAR, 'usuario_editar')

  const acoesDeUsuarios = Object.values(enums.ACOES).filter((nome) => nome.startsWith('usuarios_'))
  assert.ok(acoesDeUsuarios.length >= 10)

  assert.deepEqual(Object.values(enums.PARAMS_OPERACAO_USUARIOS).sort(), [
    'alterar_situacao_usuario',
    'carregar_setores_usuario',
    'carregar_usuario',
    'listar_usuarios',
  ])
})
