// Testes de unidade da busca da listagem de usuários (functions/usuarios/busca.js).
// node:test puro, sem emulador. Rodar: npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CAMPOS_DE_BUSCA,
  TAMANHO_MAXIMO_DO_TEXTO,
  atendeBusca,
  normalizarTexto,
  validarBusca,
} from '../../functions/usuarios/busca.js'
import { CODIGO, ErroUsuarios } from '../../functions/usuarios/erros.js'

function codigoDoErro(funcao) {
  try {
    funcao()
  } catch (erro) {
    assert.ok(erro instanceof ErroUsuarios)
    return erro.codigo
  }

  return null
}

// Simula o DocumentSnapshot do Firestore.
const documento = (dados) => ({ data: () => dados })

test('normalizarTexto remove acentos e diferenças de maiúsculas', () => {
  assert.equal(normalizarTexto('João Antônio'), 'joao antonio')
  assert.equal(normalizarTexto('ANCIÃO'), 'anciao')
  assert.equal(normalizarTexto('Ç ç ü'), 'c c u')
  assert.equal(normalizarTexto(null), '')
  assert.equal(normalizarTexto(undefined), '')
  assert.equal(normalizarTexto(42), '42')
})

test('validarBusca: sem campos é listagem sem filtro', () => {
  assert.equal(validarBusca(undefined), null)
  assert.equal(validarBusca({}), null)
  assert.equal(validarBusca({ limite: 15 }), null)
})

test('validarBusca: texto vazio ou só espaços também é sem filtro', () => {
  assert.equal(validarBusca({ busca_campo: 'nome_completo', busca_texto: '' }), null)
  assert.equal(validarBusca({ busca_campo: 'cargo', busca_texto: '   ' }), null)
})

test('validarBusca: devolve o campo e o texto aparado e normalizado', () => {
  assert.deepEqual(validarBusca({ busca_campo: 'nome_completo', busca_texto: '  José ' }), {
    campo: 'nome_completo',
    texto: 'jose',
  })
  assert.deepEqual(validarBusca({ busca_campo: 'cargo', busca_texto: 'Ancião' }), {
    campo: 'cargo',
    texto: 'anciao',
  })
})

test('validarBusca: só aceita nome_completo e cargo', () => {
  assert.deepEqual([...CAMPOS_DE_BUSCA].sort(), ['cargo', 'nome_completo'])

  for (const campo of ['email', 'celular', 'ativo', 'ids_setor', '', null, 1]) {
    assert.equal(
      codigoDoErro(() => validarBusca({ busca_campo: campo, busca_texto: 'x' })),
      CODIGO.VALIDACAO,
      `campo ${String(campo)} deveria ser recusado`,
    )
  }
})

test('validarBusca: exige os dois campos juntos e texto do tipo string', () => {
  assert.equal(
    codigoDoErro(() => validarBusca({ busca_campo: 'cargo' })),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDoErro(() => validarBusca({ busca_texto: 'x' })),
    CODIGO.VALIDACAO,
  )

  for (const texto of [1, null, {}, ['x'], true]) {
    assert.equal(
      codigoDoErro(() => validarBusca({ busca_campo: 'cargo', busca_texto: texto })),
      CODIGO.VALIDACAO,
    )
  }
})

test('validarBusca: limite de tamanho do texto', () => {
  const noLimite = 'a'.repeat(TAMANHO_MAXIMO_DO_TEXTO)
  assert.equal(TAMANHO_MAXIMO_DO_TEXTO, 80)
  assert.ok(validarBusca({ busca_campo: 'cargo', busca_texto: noLimite }))
  assert.equal(
    codigoDoErro(() => validarBusca({ busca_campo: 'cargo', busca_texto: `${noLimite}a` })),
    CODIGO.VALIDACAO,
  )
})

test('atendeBusca: correspondência por "contém", sem acento e sem caixa', () => {
  const usuario = documento({
    nome_completo: 'Maria José da Conceição',
    cargo: 'Encarregada Regional',
  })
  const busca = (campo, texto) => validarBusca({ busca_campo: campo, busca_texto: texto })

  assert.equal(atendeBusca(usuario, busca('nome_completo', 'jose')), true)
  assert.equal(atendeBusca(usuario, busca('nome_completo', 'CONCEICAO')), true)
  assert.equal(atendeBusca(usuario, busca('nome_completo', 'da conc')), true)
  assert.equal(atendeBusca(usuario, busca('nome_completo', 'regional')), false)
  assert.equal(atendeBusca(usuario, busca('cargo', 'regional')), true)
  assert.equal(atendeBusca(usuario, busca('cargo', 'maria')), false)
})

test('atendeBusca: documento sem o campo não corresponde e não quebra', () => {
  const semCargo = documento({ nome_completo: 'Ana' })
  assert.equal(
    atendeBusca(semCargo, validarBusca({ busca_campo: 'cargo', busca_texto: 'ana' })),
    false,
  )
})
