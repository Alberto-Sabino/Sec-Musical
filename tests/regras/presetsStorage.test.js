// Testes das regras de Storage com os presets de capabilities (Spec 26 §8.3).
// A fonte é o enum real (src/enums/presets.js): `caps` do token = capabilities
// ativadas do preset (mesma derivação de capabilitiesParaLista). O Storage obedece
// aos claims do token; não há consulta ao Firestore nem a nome de preset.
import { test, before, after } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing'
import { ref as storageRef, uploadBytes, deleteObject, getBytes } from 'firebase/storage'
import { PRESET, capabilitiesDoPreset } from '../../src/enums/presets.js'
import { capabilitiesParaLista } from '../../src/enums/capabilities.js'
import { contextoAutenticado, semearUsuariosParaStorage } from './contexto.js'

const PROJETO = 'sec-musical-mvp'
const MIME_PDF = 'application/pdf'
const A = 'setorA'
const B = 'setorB'
const C = 'setorC'
const D = 'setorD'
const E = 'setorE'

let testEnv

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  })
  await semearUsuariosParaStorage(testEnv, {
    ro4: true,
    master_a: true,
    admin_a: true,
    sub_a: true,
    dono_a: true,
    ro_inativo: false,
    ro_antigo: true,
    u1: true,
    u2: true,
    u3: true,
  })
})

after(async () => {
  await testEnv.cleanup()
})

const capsDe = (preset) => capabilitiesParaLista(capabilitiesDoPreset(preset))

function ctx(uid, caps, setores, ativo = true) {
  return contextoAutenticado(testEnv, uid, { ativo, ids_setor: setores, caps }).storage()
}
const readonly4 = () => ctx('ro4', capsDe(PRESET.READONLY), [A, B, C, D])
const master = () => ctx('master_a', capsDe(PRESET.MASTER), [A])
const admin = () => ctx('admin_a', capsDe(PRESET.ADMIN), [A])
const subadmin = () => ctx('sub_a', capsDe(PRESET.SUBADMIN), [A])

const bytes = (n) => new Uint8Array(n)
const enviar = (c, caminho) =>
  uploadBytes(storageRef(c, caminho), bytes(1000), { contentType: MIME_PDF })

async function semear(caminho) {
  await testEnv.withSecurityRulesDisabled(async (c) => {
    await uploadBytes(storageRef(c.storage(), caminho), bytes(1000), { contentType: MIME_PDF })
  })
}

// ================= readonly =================

test('readonly lê públicos (nivel_1) dos 4 setores vinculados', async () => {
  for (const s of [A, B, C, D]) {
    const caminho = `biblioteca/${s}/nivel_1/p.pdf`
    await semear(caminho)
    await assertSucceeds(getBytes(storageRef(readonly4(), caminho)))
  }
})

test('readonly não lê privados (nivel_2) nem setor não vinculado', async () => {
  await semear(`biblioteca/${A}/nivel_2/x.pdf`)
  await semear(`biblioteca/${E}/nivel_1/y.pdf`)
  await assertFails(getBytes(storageRef(readonly4(), `biblioteca/${A}/nivel_2/x.pdf`)))
  await assertFails(getBytes(storageRef(readonly4(), `biblioteca/${E}/nivel_1/y.pdf`)))
})

test('readonly lê global público e não lê global privado', async () => {
  await semear('biblioteca_global/nivel_1/g.pdf')
  await semear('biblioteca_global/nivel_2/g2.pdf')
  await assertSucceeds(getBytes(storageRef(readonly4(), 'biblioteca_global/nivel_1/g.pdf')))
  await assertFails(getBytes(storageRef(readonly4(), 'biblioteca_global/nivel_2/g2.pdf')))
})

test('readonly não envia, sobrescreve nem remove (chamada direta)', async () => {
  await semear(`biblioteca/${A}/nivel_1/existente.pdf`)
  await assertFails(enviar(readonly4(), `biblioteca/${A}/nivel_1/novo.pdf`))
  await assertFails(enviar(readonly4(), `biblioteca/${A}/nivel_1/existente.pdf`))
  await assertFails(enviar(readonly4(), 'biblioteca_global/nivel_1/novo.pdf'))
  await assertFails(deleteObject(storageRef(readonly4(), `biblioteca/${A}/nivel_1/existente.pdf`)))
})

test('readonly inativo é negado', async () => {
  const caminho = `biblioteca/${A}/nivel_1/p2.pdf`
  await semear(caminho)
  const c = ctx('ro_inativo', capsDe(PRESET.READONLY), [A], false)
  await assertFails(getBytes(storageRef(c, caminho)))
})

// ================= admin x subadmin x master =================

test('admin e master escrevem na Biblioteca global; subadmin não', async () => {
  await assertSucceeds(enviar(admin(), 'biblioteca_global/nivel_1/adm.pdf'))
  await assertSucceeds(enviar(master(), 'biblioteca_global/nivel_1/mst.pdf'))
  await assertFails(enviar(subadmin(), 'biblioteca_global/nivel_1/sub.pdf'))
  await semear('biblioteca_global/nivel_1/rem.pdf')
  await assertFails(deleteObject(storageRef(subadmin(), 'biblioteca_global/nivel_1/rem.pdf')))
  await assertSucceeds(deleteObject(storageRef(admin(), 'biblioteca_global/nivel_1/rem.pdf')))
})

test('admin, subadmin e master escrevem no setor vinculado e só nele', async () => {
  for (const [nome, c] of [
    ['admin', admin()],
    ['sub', subadmin()],
    ['master', master()],
  ]) {
    await assertSucceeds(enviar(c, `biblioteca/${A}/nivel_1/${nome}.pdf`))
    await assertFails(enviar(c, `biblioteca/${B}/nivel_1/${nome}.pdf`))
  }
})

test('admin, subadmin e master leem privado do setor vinculado e não de outro', async () => {
  await semear(`biblioteca/${A}/nivel_2/priv.pdf`)
  await semear(`biblioteca/${B}/nivel_2/priv.pdf`)
  for (const c of [admin(), subadmin(), master()]) {
    await assertSucceeds(getBytes(storageRef(c, `biblioteca/${A}/nivel_2/priv.pdf`)))
    await assertFails(getBytes(storageRef(c, `biblioteca/${B}/nivel_2/priv.pdf`)))
  }
})

// ================= anexo final (regra de domínio preservada) =================

test('anexo final: só o solicitante lê; master e readonly não solicitantes não leem', async () => {
  const caminho = `solicitacoes/${A}/dono_a/sol1/resposta.pdf`
  await semear(caminho)
  const dono = ctx('dono_a', capsDe(PRESET.USER), [A])
  await assertSucceeds(getBytes(storageRef(dono, caminho)))
  await assertFails(getBytes(storageRef(master(), caminho)))
  await assertFails(getBytes(storageRef(readonly4(), caminho)))
  await assertFails(getBytes(storageRef(admin(), caminho)))
})

test('anexo final: agir_setor escreve no setor vinculado; readonly não', async () => {
  await assertSucceeds(enviar(admin(), `solicitacoes/${A}/dono_a/sol2/resposta.pdf`))
  await assertSucceeds(enviar(master(), `solicitacoes/${A}/dono_a/sol3/resposta.pdf`))
  await assertFails(enviar(admin(), `solicitacoes/${B}/dono_a/sol2/resposta.pdf`))
  await assertFails(enviar(readonly4(), `solicitacoes/${A}/dono_a/sol4/resposta.pdf`))
})

// ================= claims ausentes, desconhecidas e atrasadas =================

test('claims/capability ausentes ou desconhecidas não concedem acesso', async () => {
  const caminho = `biblioteca/${A}/nivel_1/c.pdf`
  await semear(caminho)
  await assertFails(getBytes(storageRef(ctx('u1', [], [A]), caminho)))
  await assertFails(getBytes(storageRef(ctx('u2', ['capability_futura', 'master'], [A]), caminho)))
  await assertFails(
    getBytes(storageRef(contextoAutenticado(testEnv, 'u3', { ativo: true }).storage(), caminho)),
  )
})

test('claims atrasadas: o Storage obedece ao token até o refresh (sem revogação instantânea)', async () => {
  // Documentado na Spec 26: o documento já perdeu a capability, mas o token antigo
  // ainda carrega `caps`. O limite é do modelo de claims; teste registra o contrato.
  const caminho = `biblioteca/${A}/nivel_1/atrasada.pdf`
  await semear(caminho)
  const tokenAntigo = ctx('ro_antigo', capsDe(PRESET.READONLY), [A])
  await assertSucceeds(getBytes(storageRef(tokenAntigo, caminho)))
  const tokenNovo = ctx('ro_antigo', [], [A])
  await assertFails(getBytes(storageRef(tokenNovo, caminho)))
})
