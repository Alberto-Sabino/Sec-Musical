// Testes das regras do Firestore para o escopo da Sprint 1 (`usuarios`, `arquivos`).
// Executar com o emulador: `npm run test:rules` (via firebase emulators:exec).
import { test, before, after, beforeEach } from 'node:test'
import { readFileSync } from 'node:fs'
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
} from '@firebase/rules-unit-testing'
import { setDoc, getDoc, updateDoc, deleteDoc, deleteField, doc } from 'firebase/firestore'
import { contextoAutenticado } from './contexto.js'

const PROJETO = 'sec-musical-mvp'

// IDs de teste
const UID_USUARIO = 'user_comum'
const UID_ADMIN = 'admin_1'
const UID_ADMIN_GLOBAL = 'admin_global_1'
const UID_INATIVO = 'user_inativo'
const SETOR_A = 'setorA'
const SETOR_B = 'setorB'

// Capabilities por perfil (Spec 22 §2.2). Usadas no seed dos usuários de teste
// para exercitar a autorização por capabilities (não o fallback legado).
function capabilitiesPorPerfil(nivel, adminGlobal = false) {
  const ehAdmin = nivel === 2
  const ehAdminGlobal = ehAdmin && adminGlobal
  return {
    biblioteca_ler_publicos: true,
    biblioteca_ler_privados: ehAdmin,
    biblioteca_gerenciar_setor: ehAdmin,
    biblioteca_gerenciar_global: ehAdminGlobal,
    solicitacoes_criar: !ehAdmin,
    solicitacoes_ver_proprias: true,
    solicitacoes_ver_setor: ehAdmin,
    solicitacoes_agir_setor: ehAdmin,
    usuarios_ver: false,
    usuarios_gerenciar: false,
  }
}

let testEnv

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: {
      rules: readFileSync('firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  })
})

after(async () => {
  await testEnv.cleanup()
})

beforeEach(async () => {
  await testEnv.clearFirestore()
  // Semeia documentos de usuários e arquivos ignorando as regras.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    await setDoc(doc(db, 'usuarios', UID_USUARIO), {
      sessao_valida_desde: 0,
      ativo: true,
      ids_setor: [SETOR_A],
      primeiro_acesso: true,
      capabilities: capabilitiesPorPerfil(1),
    })
    await setDoc(doc(db, 'usuarios', UID_ADMIN), {
      sessao_valida_desde: 0,
      ativo: true,
      ids_setor: [SETOR_A],
      capabilities: capabilitiesPorPerfil(2),
    })
    // Admin com governança global (biblioteca_gerenciar_global).
    await setDoc(doc(db, 'usuarios', UID_ADMIN_GLOBAL), {
      sessao_valida_desde: 0,
      ativo: true,
      ids_setor: [SETOR_A],
      capabilities: capabilitiesPorPerfil(2, true),
    })
    await setDoc(doc(db, 'usuarios', UID_INATIVO), {
      sessao_valida_desde: 0,
      ativo: false,
      ids_setor: [SETOR_A],
      capabilities: capabilitiesPorPerfil(1),
    })
    // Setores (para leitura de nome).
    await setDoc(doc(db, 'setores', SETOR_A), { id_setor: SETOR_A, nome: 'Setor A', ativo: true })
    await setDoc(doc(db, 'setores', SETOR_B), { id_setor: SETOR_B, nome: 'Setor B', ativo: true })
    // Arquivo público (nível 1) e restrito (nível 2) no setor A (escopo setor).
    await setDoc(doc(db, 'arquivos', 'arq_pub_A'), {
      escopo: 'setor',
      id_setor: SETOR_A,
      tipo: 'circulares',
      titulo: 'Público A',
      arquivo_privado: false,
      id_nuvem: `biblioteca/${SETOR_A}/nivel_1/arq_pub_A.pdf`,
      id_usuario: UID_ADMIN,
    })
    await setDoc(doc(db, 'arquivos', 'arq_rest_A'), {
      escopo: 'setor',
      id_setor: SETOR_A,
      tipo: 'circulares',
      titulo: 'Restrito A',
      arquivo_privado: true,
      id_nuvem: `biblioteca/${SETOR_A}/nivel_2/arq_rest_A.pdf`,
      id_usuario: UID_ADMIN,
    })
    // Arquivo público em outro setor (B).
    await setDoc(doc(db, 'arquivos', 'arq_pub_B'), {
      escopo: 'setor',
      id_setor: SETOR_B,
      tipo: 'circulares',
      titulo: 'Público B',
      arquivo_privado: false,
      id_nuvem: `biblioteca/${SETOR_B}/nivel_1/arq_pub_B.pdf`,
      id_usuario: UID_ADMIN,
    })
    // Arquivos GLOBAIS (sem id_setor): público (nível 1) e restrito (nível 2).
    await setDoc(doc(db, 'arquivos', 'arq_glob_pub'), {
      escopo: 'global',
      tipo: 'circulares',
      titulo: 'Global Público',
      arquivo_privado: false,
      id_nuvem: 'biblioteca_global/nivel_1/arq_glob_pub.pdf',
      id_usuario: UID_ADMIN_GLOBAL,
    })
    await setDoc(doc(db, 'arquivos', 'arq_glob_rest'), {
      escopo: 'global',
      tipo: 'circulares',
      titulo: 'Global Restrito',
      arquivo_privado: true,
      id_nuvem: 'biblioteca_global/nivel_2/arq_glob_rest.pdf',
      id_usuario: UID_ADMIN_GLOBAL,
    })
    // Arquivo legado SEM campo escopo (deve ser tratado como setor).
    await setDoc(doc(db, 'arquivos', 'arq_legado_A'), {
      id_setor: SETOR_A,
      tipo: 'circulares',
      titulo: 'Legado A',
      arquivo_privado: false,
      id_nuvem: `biblioteca/${SETOR_A}/nivel_1/arq_legado_A.pdf`,
      id_usuario: UID_ADMIN,
    })
  })
})

function ctxUsuario() {
  return contextoAutenticado(testEnv, UID_USUARIO).firestore()
}
function ctxAdmin() {
  return contextoAutenticado(testEnv, UID_ADMIN).firestore()
}
function ctxAdminGlobal() {
  return contextoAutenticado(testEnv, UID_ADMIN_GLOBAL).firestore()
}
function ctxInativo() {
  return contextoAutenticado(testEnv, UID_INATIVO).firestore()
}
function ctxAnonimo() {
  return testEnv.unauthenticatedContext().firestore()
}

// ---- usuarios ----
test('usuarios: lê o próprio documento (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO)))
})

test('usuarios: não lê documento de outro usuário (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxUsuario(), 'usuarios', UID_ADMIN)))
})

test('usuarios: não autenticado não lê (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxAnonimo(), 'usuarios', UID_USUARIO)))
})

test('usuarios: cliente não altera o próprio documento (bloqueado)', async () => {
  await assertFails(updateDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO), { ids_setor: [SETOR_B] }))
})

test('usuarios: cliente NÃO altera capabilities (anti-elevação de privilégio) (bloqueado)', async () => {
  // Escrita de usuarios é negada ao cliente (exceto primeiro_acesso true→false),
  // o que impede elevação de privilégio editando o mapa capabilities.
  await assertFails(
    updateDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO), {
      capabilities: { biblioteca_gerenciar_global: true },
    }),
  )
  await assertFails(
    updateDoc(doc(ctxAdmin(), 'usuarios', UID_ADMIN), {
      capabilities: { usuarios_gerenciar: true },
    }),
  )
})

// ---- usuarios: primeiro_acesso (Spec 20) ----
test('primeiro_acesso: usuário conclui o próprio (true → false) (permitido)', async () => {
  await assertSucceeds(
    updateDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO), { primeiro_acesso: false }),
  )
})

test('primeiro_acesso: NÃO volta de false → true (bloqueado)', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'usuarios', UID_USUARIO), { primeiro_acesso: false })
  })
  await assertFails(
    updateDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO), { primeiro_acesso: true }),
  )
})

test('primeiro_acesso: NÃO muda junto com outro campo (bloqueado)', async () => {
  await assertFails(
    updateDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO), {
      primeiro_acesso: false,
      celular: '11999990000',
    }),
  )
})

test('primeiro_acesso: NÃO altera o doc de outro usuário (bloqueado)', async () => {
  await assertFails(
    updateDoc(doc(ctxUsuario(), 'usuarios', UID_ADMIN), { primeiro_acesso: false }),
  )
})

test('primeiro_acesso: NÃO altera outro campo (garantia antiga mantida) (bloqueado)', async () => {
  await assertFails(updateDoc(doc(ctxUsuario(), 'usuarios', UID_USUARIO), { celular: 'x' }))
})

// ---- arquivos: leitura ----
test('arquivos: usuário lê público do próprio setor (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxUsuario(), 'arquivos', 'arq_pub_A')))
})

test('arquivos: usuário NÃO lê restrito do próprio setor (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxUsuario(), 'arquivos', 'arq_rest_A')))
})

test('arquivos: usuário NÃO lê público de outro setor (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxUsuario(), 'arquivos', 'arq_pub_B')))
})

test('arquivos: admin lê restrito do próprio setor (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxAdmin(), 'arquivos', 'arq_rest_A')))
})

test('arquivos: admin NÃO lê arquivo de setor fora dos seus (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxAdmin(), 'arquivos', 'arq_pub_B')))
})

test('arquivos: usuário inativo NÃO lê (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxInativo(), 'arquivos', 'arq_pub_A')))
})

// ---- arquivos: escrita ----
const NOVO = {
  escopo: 'setor',
  id_setor: SETOR_A,
  tipo: 'circulares',
  titulo: 'Novo',
  arquivo_privado: false,
  id_nuvem: `biblioteca/${SETOR_A}/nivel_1/arq_novo.pdf`,
  id_usuario: UID_ADMIN,
  // Campos adicionados na Sprint 3 (Spec 14).
  extensao_arquivo: 'pdf',
  tamanho_bytes: 12345,
}

test('arquivos: admin cria com os campos novos (extensao_arquivo, tamanho_bytes) (permitido)', async () => {
  await assertSucceeds(setDoc(doc(ctxAdmin(), 'arquivos', 'arq_novo_meta'), NOVO))
})

test('arquivos: admin cria arquivo XLSX no próprio setor (permitido)', async () => {
  await assertSucceeds(
    setDoc(doc(ctxAdmin(), 'arquivos', 'arq_novo_xlsx'), {
      ...NOVO,
      id_nuvem: `biblioteca/${SETOR_A}/nivel_1/arq_novo_xlsx.xlsx`,
      extensao_arquivo: 'xlsx',
    }),
  )
})

test('arquivos: admin cria no próprio setor (permitido)', async () => {
  await assertSucceeds(setDoc(doc(ctxAdmin(), 'arquivos', 'arq_novo'), NOVO))
})

test('arquivos: usuário comum NÃO cria (bloqueado)', async () => {
  await assertFails(
    setDoc(doc(ctxUsuario(), 'arquivos', 'arq_novo'), {
      ...NOVO,
      id_usuario: UID_USUARIO,
    }),
  )
})

test('arquivos: admin NÃO cria em setor fora dos seus (bloqueado)', async () => {
  await assertFails(
    setDoc(doc(ctxAdmin(), 'arquivos', 'arq_novo_b'), {
      ...NOVO,
      id_setor: SETOR_B,
      id_nuvem: `biblioteca/${SETOR_B}/nivel_1/arq_novo_b.pdf`,
    }),
  )
})

test('arquivos: admin atualiza no próprio setor (permitido)', async () => {
  await assertSucceeds(updateDoc(doc(ctxAdmin(), 'arquivos', 'arq_pub_A'), { titulo: 'Editado' }))
})

test('arquivos: usuário comum NÃO atualiza (bloqueado)', async () => {
  await assertFails(updateDoc(doc(ctxUsuario(), 'arquivos', 'arq_pub_A'), { titulo: 'X' }))
})

test('arquivos: admin remove no próprio setor (permitido)', async () => {
  await assertSucceeds(deleteDoc(doc(ctxAdmin(), 'arquivos', 'arq_pub_A')))
})

test('arquivos: usuário comum NÃO remove (bloqueado)', async () => {
  await assertFails(deleteDoc(doc(ctxUsuario(), 'arquivos', 'arq_pub_A')))
})

// ---- arquivos globais (Spec 18) ----
const GLOBAL_NOVO = {
  escopo: 'global',
  tipo: 'circulares',
  titulo: 'Global Novo',
  arquivo_privado: false,
  id_nuvem: 'biblioteca_global/nivel_1/arq_glob_novo.pdf',
  id_usuario: UID_ADMIN_GLOBAL,
  extensao_arquivo: 'pdf',
  tamanho_bytes: 100,
}

// leitura
test('global: usuário comum lê global nível 1 (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxUsuario(), 'arquivos', 'arq_glob_pub')))
})

test('global: usuário comum NÃO lê global nível 2 (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxUsuario(), 'arquivos', 'arq_glob_rest')))
})

test('global: admin lê global nível 2 (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxAdmin(), 'arquivos', 'arq_glob_rest')))
})

test('global: usuário inativo NÃO lê global (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxInativo(), 'arquivos', 'arq_glob_pub')))
})

// legado (sem escopo) = setor
test('legado: usuário lê arquivo legado (tratado como setor) do próprio setor (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxUsuario(), 'arquivos', 'arq_legado_A')))
})

// escrita global
test('global: admin_global cria arquivo global sem id_setor (permitido)', async () => {
  await assertSucceeds(setDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_glob_c1'), GLOBAL_NOVO))
})

test('global: admin comum NÃO cria arquivo global (bloqueado)', async () => {
  await assertFails(
    setDoc(doc(ctxAdmin(), 'arquivos', 'arq_glob_c2'), {
      ...GLOBAL_NOVO,
      id_usuario: UID_ADMIN,
    }),
  )
})

test('global: usuário comum NÃO cria arquivo global (bloqueado)', async () => {
  await assertFails(
    setDoc(doc(ctxUsuario(), 'arquivos', 'arq_glob_c3'), {
      ...GLOBAL_NOVO,
      id_usuario: UID_USUARIO,
    }),
  )
})

test('global: criar global COM id_setor é bloqueado (consistência Spec 18)', async () => {
  await assertFails(
    setDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_glob_c4'), {
      ...GLOBAL_NOVO,
      id_setor: SETOR_A,
    }),
  )
})

test('setor: criar escopo setor SEM id_setor é bloqueado (consistência Spec 18)', async () => {
  // Sem id_setor, pertenceAoSetor(request.resource.data.id_setor) não é satisfeito.
  const semSetor = { ...NOVO }
  delete semSetor.id_setor
  await assertFails(setDoc(doc(ctxAdmin(), 'arquivos', 'arq_setor_sem_id'), semSetor))
})

test('global: admin_global atualiza arquivo global (permitido)', async () => {
  await assertSucceeds(
    updateDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_glob_pub'), { titulo: 'Editado' }),
  )
})

test('conversão: admin_global muda setor → global (permitido)', async () => {
  // arq_pub_A é escopo setor; converte para global removendo id_setor.
  await assertSucceeds(
    updateDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_pub_A'), {
      escopo: 'global',
      id_setor: deleteField(),
      id_nuvem: 'biblioteca_global/nivel_1/arq_pub_A.pdf',
    }),
  )
})

test('conversão: admin_global muda global → setor (permitido)', async () => {
  await assertSucceeds(
    updateDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_glob_pub'), {
      escopo: 'setor',
      id_setor: SETOR_A,
      id_nuvem: `biblioteca/${SETOR_A}/nivel_1/arq_glob_pub.pdf`,
    }),
  )
})

test('conversão: admin comum NÃO converte setor → global (bloqueado)', async () => {
  await assertFails(
    updateDoc(doc(ctxAdmin(), 'arquivos', 'arq_pub_A'), {
      escopo: 'global',
      id_setor: deleteField(),
      id_nuvem: 'biblioteca_global/nivel_1/arq_pub_A.pdf',
    }),
  )
})

test('global: admin comum NÃO atualiza arquivo global (bloqueado)', async () => {
  await assertFails(updateDoc(doc(ctxAdmin(), 'arquivos', 'arq_glob_pub'), { titulo: 'X' }))
})

test('global: admin_global remove arquivo global (permitido)', async () => {
  await assertSucceeds(deleteDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_glob_pub')))
})

test('global: admin comum NÃO remove arquivo global (bloqueado)', async () => {
  await assertFails(deleteDoc(doc(ctxAdmin(), 'arquivos', 'arq_glob_pub')))
})

test('global: admin_global também cria no próprio setor (escopo setor) (permitido)', async () => {
  await assertSucceeds(
    setDoc(doc(ctxAdminGlobal(), 'arquivos', 'arq_setor_por_global'), {
      ...NOVO,
      id_usuario: UID_ADMIN_GLOBAL,
    }),
  )
})

// ---- auditoria ----
test('auditoria: admin registra ação (permitido)', async () => {
  await assertSucceeds(
    setDoc(doc(ctxAdmin(), 'arquivos', 'arq_pub_A', 'auditoria', 'aud1'), {
      acao: 'atualizado',
      id_usuario: UID_ADMIN,
      data: new Date(),
    }),
  )
})

test('auditoria: usuário comum NÃO registra (bloqueado)', async () => {
  await assertFails(
    setDoc(doc(ctxUsuario(), 'arquivos', 'arq_pub_A', 'auditoria', 'aud2'), {
      acao: 'atualizado',
      id_usuario: UID_USUARIO,
      data: new Date(),
    }),
  )
})

// ---- solicitacoes (Sprint 2): negado ----
test('solicitacoes: leitura negada nesta fase (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxAdmin(), 'solicitacoes', 'qualquer')))
})

// ---- setores ----
test('setores: usuário lê setor ao qual pertence (permitido)', async () => {
  await assertSucceeds(getDoc(doc(ctxUsuario(), 'setores', SETOR_A)))
})

test('setores: usuário NÃO lê setor ao qual não pertence (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxUsuario(), 'setores', SETOR_B)))
})

test('setores: não autenticado NÃO lê (bloqueado)', async () => {
  await assertFails(getDoc(doc(ctxAnonimo(), 'setores', SETOR_A)))
})

test('setores: cliente NÃO escreve (bloqueado)', async () => {
  await assertFails(setDoc(doc(ctxAdmin(), 'setores', SETOR_A), { nome: 'X' }))
})
