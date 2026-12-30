// Testes de unidade da lógica de caminho/extensão da Biblioteca (Spec 14).
// node:test puro. Rodar: npm run test:unit
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  montarIdNuvem,
  inferirExtensao,
} from '../../src/servicos/casos_de_uso/bibliotecaCaminhos.js'

test('montarIdNuvem usa nivel_1 para público e nivel_2 para privado', () => {
  assert.equal(
    montarIdNuvem({
      idSetor: 'cachoeira',
      arquivoPrivado: false,
      idArquivo: 'a1',
      extensao: 'pdf',
    }),
    'biblioteca/cachoeira/nivel_1/a1.pdf',
  )
  assert.equal(
    montarIdNuvem({ idSetor: 'queluz', arquivoPrivado: true, idArquivo: 'a2', extensao: 'xlsx' }),
    'biblioteca/queluz/nivel_2/a2.xlsx',
  )
})

test('montarIdNuvem usa biblioteca_global para escopo global (Spec 18)', () => {
  assert.equal(
    montarIdNuvem({ escopo: 'global', arquivoPrivado: false, idArquivo: 'g1', extensao: 'pdf' }),
    'biblioteca_global/nivel_1/g1.pdf',
  )
  assert.equal(
    montarIdNuvem({ escopo: 'global', arquivoPrivado: true, idArquivo: 'g2', extensao: 'xlsx' }),
    'biblioteca_global/nivel_2/g2.xlsx',
  )
})

test('montarIdNuvem com escopo setor (ou ausente) usa o caminho por setor', () => {
  assert.equal(
    montarIdNuvem({
      escopo: 'setor',
      idSetor: 's',
      arquivoPrivado: false,
      idArquivo: 'a',
      extensao: 'pdf',
    }),
    'biblioteca/s/nivel_1/a.pdf',
  )
  // Ausência de escopo = legado = setor.
  assert.equal(
    montarIdNuvem({ idSetor: 's', arquivoPrivado: false, idArquivo: 'a', extensao: 'pdf' }),
    'biblioteca/s/nivel_1/a.pdf',
  )
})

test('montarIdNuvem respeita a extensão real informada', () => {
  const caminho = montarIdNuvem({
    idSetor: 's',
    arquivoPrivado: false,
    idArquivo: 'id',
    extensao: 'xlsx',
  })
  assert.ok(caminho.endsWith('.xlsx'))
})

test('inferirExtensao prioriza o campo persistido', () => {
  assert.equal(inferirExtensao({ extensao_arquivo: 'XLSX', id_nuvem: 'x/y/z.pdf' }), 'xlsx')
})

test('inferirExtensao faz parse do id_nuvem quando não há campo', () => {
  assert.equal(inferirExtensao({ id_nuvem: 'biblioteca/s/nivel_1/abc.xlsx' }), 'xlsx')
  assert.equal(inferirExtensao({ id_nuvem: 'biblioteca/s/nivel_2/abc.pdf' }), 'pdf')
})

test('inferirExtensao usa fallback pdf quando não é possível inferir', () => {
  assert.equal(inferirExtensao({}), 'pdf')
  assert.equal(inferirExtensao({ id_nuvem: 'sem-extensao' }), 'pdf')
  assert.equal(inferirExtensao(null), 'pdf')
})
