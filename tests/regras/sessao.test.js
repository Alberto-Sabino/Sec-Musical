import { test, before, after, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing'
import {
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  deleteField,
  doc,
  collection,
  serverTimestamp,
} from 'firebase/firestore'
import { ref as storageRef, uploadBytes, getBytes } from 'firebase/storage'
import { contextoAutenticado } from './contexto.js'

const PROJETO = 'sec-musical-mvp'
const SETOR = 'setorA'
const UID = 'usuario_sessao'
const UID_GESTOR = 'gestor_sessao'
const BARREIRA = 200
const AUTH_TIME_ANTIGO = 100
const AUTH_TIME_NOVO = 300
const MIME_PDF = 'application/pdf'

const CAPABILITIES = {
  biblioteca_ler_publicos: true,
  biblioteca_ler_privados: true,
  biblioteca_gerenciar_setor: true,
  biblioteca_gerenciar_global: true,
  solicitacoes_ver_proprias: true,
  solicitacoes_agir_setor: true,
}

const CAPS = Object.keys(CAPABILITIES)

let testEnv

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
    storage: { rules: readFileSync('storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 },
  })
})

after(async () => {
  await testEnv.cleanup()
})

function documentoUsuario(extra = {}) {
  return {
    ativo: true,
    ids_setor: [SETOR],
    nome_completo: 'Usuario Sessao',
    primeiro_acesso: true,
    capabilities: CAPABILITIES,
    sessao_valida_desde: BARREIRA,
    ...extra,
  }
}

function documentoSemBarreira() {
  const documento = documentoUsuario()
  delete documento.sessao_valida_desde
  return documento
}

async function semearDocumento(caminho, dados) {
  await testEnv.withSecurityRulesDisabled(async (contexto) => {
    await setDoc(doc(contexto.firestore(), caminho), dados)
  })
}

async function semearArquivoNoStorage(caminho) {
  await testEnv.withSecurityRulesDisabled(async (contexto) => {
    await uploadBytes(storageRef(contexto.storage(), caminho), new Uint8Array(10), {
      contentType: MIME_PDF,
    })
  })
}

beforeEach(async () => {
  await testEnv.clearFirestore()
  await semearDocumento(`usuarios/${UID}`, documentoUsuario())
  await semearDocumento(`usuarios/${UID_GESTOR}`, documentoUsuario())
  await semearDocumento('arquivos/publico', {
    escopo: 'setor',
    id_setor: SETOR,
    arquivo_privado: false,
  })
  await semearDocumento('solicitacoes/sol1', {
    id_setor: SETOR,
    id_solicitante: UID,
    status: 'em_aberto',
  })
  await semearDocumento('governanca/usuarios', { total_gestores_ativos: 1 })
  await semearDocumento('usuarios_operacoes/op1', { tipo: 'criar' })
  await semearDocumento(`usuarios/${UID}/auditoria/ev1`, { acao: 'editar' })
})

function firestoreDe(authTime, uid = UID) {
  return contextoAutenticado(testEnv, uid, { auth_time: authTime }).firestore()
}

function storageDe(authTime, uid = UID) {
  return contextoAutenticado(testEnv, uid, {
    auth_time: authTime,
    ativo: true,
    ids_setor: [SETOR],
    caps: CAPS,
  }).storage()
}

async function definirBarreira(valor, uid = UID) {
  await testEnv.withSecurityRulesDisabled(async (contexto) => {
    await updateDoc(doc(contexto.firestore(), 'usuarios', uid), { sessao_valida_desde: valor })
  })
}

const lerProprioDocumento = (db) => getDoc(doc(db, 'usuarios', UID))
const lerArquivo = (db) => getDoc(doc(db, 'arquivos', 'publico'))
const lerSolicitacao = (db) => getDoc(doc(db, 'solicitacoes', 'sol1'))
const concluirPrimeiroAcesso = (db) =>
  updateDoc(doc(db, 'usuarios', UID), { primeiro_acesso: false })
const criarFid = (db) =>
  setDoc(doc(db, 'usuarios', UID, 'fcm_ids', 'fid_1'), { data_atualizacao: serverTimestamp() })

test('firestore: sessão antiga nega leitura do próprio documento, arquivos e solicitações', async () => {
  const db = firestoreDe(AUTH_TIME_ANTIGO)
  await assertFails(lerProprioDocumento(db))
  await assertFails(lerArquivo(db))
  await assertFails(lerSolicitacao(db))
})

test('firestore: sessão nova permite leitura do próprio documento, arquivos e solicitações', async () => {
  const db = firestoreDe(AUTH_TIME_NOVO)
  await assertSucceeds(lerProprioDocumento(db))
  await assertSucceeds(lerArquivo(db))
  await assertSucceeds(lerSolicitacao(db))
})

test('firestore: barreira elevada depois de sessão válida passa a negar', async () => {
  const db = firestoreDe(AUTH_TIME_NOVO)
  await assertSucceeds(lerProprioDocumento(db))
  await assertSucceeds(lerArquivo(db))
  await definirBarreira(AUTH_TIME_NOVO + 100)
  await assertFails(lerProprioDocumento(db))
  await assertFails(lerArquivo(db))
  await assertFails(lerSolicitacao(db))
})

test('firestore: documento sem sessao_valida_desde é negado', async () => {
  const semBarreira = documentoSemBarreira()
  await semearDocumento(`usuarios/${UID}`, semBarreira)
  const db = firestoreDe(AUTH_TIME_NOVO)
  await assertFails(lerProprioDocumento(db))
  await assertFails(lerArquivo(db))
  await assertFails(lerSolicitacao(db))
  await assertFails(concluirPrimeiroAcesso(db))
})

test('firestore: auth_time igual à barreira é negado (comparação estrita)', async () => {
  const db = firestoreDe(BARREIRA)
  await assertFails(lerProprioDocumento(db))
  await assertFails(lerArquivo(db))
})

test('firestore: auth_time uma unidade acima da barreira é permitido', async () => {
  const db = firestoreDe(BARREIRA + 1)
  await assertSucceeds(lerProprioDocumento(db))
  await assertSucceeds(lerArquivo(db))
})

test('firestore: ausência de auth_time é negada', async () => {
  const db = testEnv.authenticatedContext(UID).firestore()
  await assertFails(lerProprioDocumento(db))
  await assertFails(lerArquivo(db))
  await assertFails(lerSolicitacao(db))
})

test('firestore: primeiro acesso exige sessão válida', async () => {
  await assertFails(concluirPrimeiroAcesso(firestoreDe(AUTH_TIME_ANTIGO)))
  await assertSucceeds(concluirPrimeiroAcesso(firestoreDe(AUTH_TIME_NOVO)))
})

test('firestore: fcm create exige sessão válida e delete continua permitido ao dono', async () => {
  await assertFails(criarFid(firestoreDe(AUTH_TIME_ANTIGO)))
  await assertSucceeds(criarFid(firestoreDe(AUTH_TIME_NOVO)))
  await assertSucceeds(
    deleteDoc(doc(firestoreDe(AUTH_TIME_ANTIGO), 'usuarios', UID, 'fcm_ids', 'fid_1')),
  )
})

test('firestore: cliente nunca acessa governanca, usuarios_operacoes e auditoria de usuários', async () => {
  await semearDocumento(
    `usuarios/${UID_GESTOR}`,
    documentoUsuario({
      capabilities: { ...CAPABILITIES, usuarios_gerenciar: true },
    }),
  )
  for (const uid of [UID, UID_GESTOR]) {
    const db = firestoreDe(AUTH_TIME_NOVO, uid)
    await assertFails(getDoc(doc(db, 'governanca', 'usuarios')))
    await assertFails(setDoc(doc(db, 'governanca', 'usuarios'), { total_gestores_ativos: 0 }))
    await assertFails(getDoc(doc(db, 'usuarios_operacoes', 'op1')))
    await assertFails(getDocs(collection(db, 'usuarios_operacoes')))
    await assertFails(setDoc(doc(db, 'usuarios_operacoes', 'op2'), { tipo: 'criar' }))
    await assertFails(getDoc(doc(db, 'usuarios', UID, 'auditoria', 'ev1')))
    await assertFails(getDocs(collection(db, 'usuarios', UID, 'auditoria')))
    await assertFails(setDoc(doc(db, 'usuarios', UID, 'auditoria', 'ev2'), { acao: 'editar' }))
    await assertFails(deleteDoc(doc(db, 'usuarios', UID, 'auditoria', 'ev1')))
  }
})

test('firestore: usuário não escreve sessao_valida_desde nem operacao_pendente no próprio documento', async () => {
  const db = firestoreDe(AUTH_TIME_NOVO)
  await assertFails(updateDoc(doc(db, 'usuarios', UID), { sessao_valida_desde: 0 }))
  await assertFails(updateDoc(doc(db, 'usuarios', UID), { sessao_valida_desde: deleteField() }))
  await assertFails(updateDoc(doc(db, 'usuarios', UID), { operacao_pendente: 'op1' }))
  await assertFails(updateDoc(doc(db, 'usuarios', UID), { operacao_pendente: null }))
  await assertFails(
    updateDoc(doc(db, 'usuarios', UID), { primeiro_acesso: false, sessao_valida_desde: 0 }),
  )
  await assertFails(
    updateDoc(doc(db, 'usuarios', UID), { primeiro_acesso: false, operacao_pendente: null }),
  )
})

const CAMINHOS_STORAGE = {
  publico: `biblioteca/${SETOR}/nivel_1/a.pdf`,
  privado: `biblioteca/${SETOR}/nivel_2/a.pdf`,
  global: 'biblioteca_global/nivel_1/a.pdf',
  anexoFinal: `solicitacoes/${SETOR}/${UID}/sol1/resposta.pdf`,
}

async function semearTodosOsCaminhos() {
  for (const caminho of Object.values(CAMINHOS_STORAGE)) {
    await semearArquivoNoStorage(caminho)
  }
}

test('storage: sessão antiga nega leitura público, privado, global e anexo final', async () => {
  await semearTodosOsCaminhos()
  const storage = storageDe(AUTH_TIME_ANTIGO)
  for (const caminho of Object.values(CAMINHOS_STORAGE)) {
    await assertFails(getBytes(storageRef(storage, caminho)))
  }
})

test('storage: sessão nova permite leitura público, privado, global e anexo final', async () => {
  await semearTodosOsCaminhos()
  const storage = storageDe(AUTH_TIME_NOVO)
  for (const caminho of Object.values(CAMINHOS_STORAGE)) {
    await assertSucceeds(getBytes(storageRef(storage, caminho)))
  }
})

test('storage: sessão antiga nega escrita setorial e sessão nova permite', async () => {
  const caminho = `biblioteca/${SETOR}/nivel_1/nova.pdf`
  const enviar = (storage) =>
    uploadBytes(storageRef(storage, caminho), new Uint8Array(10), { contentType: MIME_PDF })
  await assertFails(enviar(storageDe(AUTH_TIME_ANTIGO)))
  await assertSucceeds(enviar(storageDe(AUTH_TIME_NOVO)))
})

test('storage: barreira elevada depois de sessão válida passa a negar', async () => {
  await semearTodosOsCaminhos()
  const storage = storageDe(AUTH_TIME_NOVO)
  await assertSucceeds(getBytes(storageRef(storage, CAMINHOS_STORAGE.publico)))
  await definirBarreira(AUTH_TIME_NOVO + 100)
  await assertFails(getBytes(storageRef(storage, CAMINHOS_STORAGE.publico)))
  await assertFails(getBytes(storageRef(storage, CAMINHOS_STORAGE.anexoFinal)))
})

test('storage: documento sem sessao_valida_desde é negado', async () => {
  await semearTodosOsCaminhos()
  const semBarreira = documentoSemBarreira()
  await semearDocumento(`usuarios/${UID}`, semBarreira)
  await assertFails(getBytes(storageRef(storageDe(AUTH_TIME_NOVO), CAMINHOS_STORAGE.publico)))
})

test('storage: usuário inativo no documento é negado mesmo com claim ativo', async () => {
  await semearTodosOsCaminhos()
  await semearDocumento(`usuarios/${UID}`, documentoUsuario({ ativo: false }))
  await assertFails(getBytes(storageRef(storageDe(AUTH_TIME_NOVO), CAMINHOS_STORAGE.publico)))
})

test('storage: auth_time igual à barreira é negado e ausência de auth_time é negada', async () => {
  await semearTodosOsCaminhos()
  await assertFails(getBytes(storageRef(storageDe(BARREIRA), CAMINHOS_STORAGE.publico)))
  const semAuthTime = testEnv
    .authenticatedContext(UID, { ativo: true, ids_setor: [SETOR], caps: CAPS })
    .storage()
  await assertFails(getBytes(storageRef(semAuthTime, CAMINHOS_STORAGE.publico)))
})
