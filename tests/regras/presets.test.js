// Testes das regras do Firestore com os presets de capabilities (Spec 26 §8.2).
// Os mapas vêm do enum real (src/enums/presets.js); o documento do usuário guarda só
// o mapa efetivo (nenhum nome de preset é persistido). Anti-bypass: chamadas diretas
// ao SDK, sem passar pela UI. Executar: docker run (Dockerfile.rules-test) ou
// `npm run test:rules` com os emuladores.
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
  collection,
  doc,
  serverTimestamp,
} from 'firebase/firestore'
import { PRESET, capabilitiesDoPreset } from '../../src/enums/presets.js'
import { contextoAutenticado } from './contexto.js'

const PROJETO = 'sec-musical-mvp'
const A = 'setorA'
const B = 'setorB'
const C = 'setorC'
const D = 'setorD'
const E = 'setorE' // nunca vinculado a ninguém de teste

let testEnv

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  })
})

after(async () => {
  await testEnv.cleanup()
})

// Usuários de teste: uid -> { preset|capabilities, setores, ativo }.
const USUARIOS = {
  master_a: { caps: capabilitiesDoPreset(PRESET.MASTER), setores: [A] },
  admin_a: { caps: capabilitiesDoPreset(PRESET.ADMIN), setores: [A] },
  sub_a: { caps: capabilitiesDoPreset(PRESET.SUBADMIN), setores: [A] },
  user_a: { caps: capabilitiesDoPreset(PRESET.USER), setores: [A] },
  ro4: { caps: capabilitiesDoPreset(PRESET.READONLY), setores: [A, B, C, D] },
  ro_inativo: { caps: capabilitiesDoPreset(PRESET.READONLY), setores: [A], ativo: false },
  // Personalizado, fora de todos os presets: lê privados e vê a fila, sem agir.
  custom_a: {
    caps: {
      ...capabilitiesDoPreset(PRESET.READONLY),
      biblioteca_ler_privados: true,
    },
    setores: [A],
  },
  // Mapa vazio: ausência de capability equivale a false.
  vazio_a: { caps: {}, setores: [A] },
  dono_a: { caps: capabilitiesDoPreset(PRESET.USER), setores: [A] }, // solicitante das solicitações
}

function solicitacao(idSetor, extra = {}) {
  return {
    id_setor: idSetor,
    id_solicitante: 'dono_a',
    nome_solicitante: 'Dono',
    comum_congregacao: 'Sede',
    nome_beneficiario: 'Beneficiario',
    id_responsavel: '',
    nome_responsavel: '',
    tipo: 'avaliacao_exame',
    status: 'em_aberto',
    descricao: 'Descricao',
    conclusao: '',
    id_nuvem: '',
    data_solicitacao: new Date(),
    data_atualizacao: new Date(),
    ...extra,
  }
}

function arquivo(extra) {
  return { tipo: 'circulares', titulo: 'T', id_usuario: 'admin_a', ...extra }
}

beforeEach(async () => {
  await testEnv.clearFirestore()
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()
    for (const [uid, u] of Object.entries(USUARIOS)) {
      await setDoc(doc(db, 'usuarios', uid), {
        sessao_valida_desde: 0,
        ativo: u.ativo !== false,
        ids_setor: u.setores,
        nome_completo: `Nome ${uid}`,
        comum_congregacao: 'Sede',
        cargo: 'Cargo livre',
        capabilities: u.caps,
      })
    }
    for (const s of [A, B, C, D, E]) {
      await setDoc(doc(db, 'setores', s), { id_setor: s, nome: s, ativo: true })
      await setDoc(doc(db, 'solicitacoes', `sol_${s}`), solicitacao(s))
      await setDoc(
        doc(db, 'arquivos', `pub_${s}`),
        arquivo({ escopo: 'setor', id_setor: s, arquivo_privado: false }),
      )
      await setDoc(
        doc(db, 'arquivos', `priv_${s}`),
        arquivo({ escopo: 'setor', id_setor: s, arquivo_privado: true }),
      )
    }
    await setDoc(
      doc(db, 'arquivos', 'glob_pub'),
      arquivo({ escopo: 'global', arquivo_privado: false }),
    )
    await setDoc(
      doc(db, 'arquivos', 'glob_priv'),
      arquivo({ escopo: 'global', arquivo_privado: true }),
    )
    // Solicitação já assumida por outro responsável (para o master não ser bypass).
    await setDoc(
      doc(db, 'solicitacoes', 'sol_assumida_A'),
      solicitacao(A, {
        status: 'em_andamento',
        id_responsavel: 'admin_a',
        nome_responsavel: 'Nome admin_a',
      }),
    )
  })
})

const db = (uid) => contextoAutenticado(testEnv, uid).firestore()
const auditoria = (uid, extra = {}) => ({
  acao: 'comentada',
  id_usuario: uid,
  status_anterior: 'em_andamento',
  status_novo: 'em_andamento',
  data: new Date(),
  ...extra,
})

// ================= readonly multissetor =================

test('readonly: lê solicitações dos 4 setores vinculados e alterna entre eles', async () => {
  for (const s of [A, B, C, D]) {
    await assertSucceeds(getDoc(doc(db('ro4'), 'solicitacoes', `sol_${s}`)))
  }
})

test('readonly: não lê solicitação de setor não vinculado', async () => {
  await assertFails(getDoc(doc(db('ro4'), 'solicitacoes', `sol_${E}`)))
})

test('readonly: lê histórico (auditoria) da solicitação do setor vinculado', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(
      doc(ctx.firestore(), 'solicitacoes', `sol_${B}`, 'auditoria', 'h1'),
      auditoria('x'),
    )
  })
  await assertSucceeds(getDocs(collection(db('ro4'), 'solicitacoes', `sol_${B}`, 'auditoria')))
})

test('readonly: não cria solicitação', async () => {
  await assertFails(
    setDoc(doc(db('ro4'), 'solicitacoes', 'nova'), solicitacao(A, { id_solicitante: 'ro4' })),
  )
})

test('readonly: não assume, responde, conclui nem cancela (chamada direta)', async () => {
  const ref = (id) => doc(db('ro4'), 'solicitacoes', id)
  await assertFails(
    updateDoc(ref(`sol_${A}`), {
      status: 'em_andamento',
      id_responsavel: 'ro4',
      nome_responsavel: 'Nome ro4',
    }),
  )
  await assertFails(updateDoc(ref('sol_assumida_A'), { conclusao: 'texto forjado' }))
  await assertFails(updateDoc(ref('sol_assumida_A'), { status: 'concluida' }))
  await assertFails(updateDoc(ref(`sol_${A}`), { status: 'cancelada' }))
  await assertFails(deleteDoc(ref(`sol_${A}`)))
})

// Lacuna fechada na Spec 26: quem só tem ver_setor não grava histórico forjado.
test('readonly: não grava auditoria forjada de solicitação (anti-bypass)', async () => {
  await assertFails(
    setDoc(doc(db('ro4'), 'solicitacoes', `sol_${A}`, 'auditoria', 'forjada'), auditoria('ro4')),
  )
  await assertFails(
    setDoc(
      doc(db('ro4'), 'solicitacoes', `sol_${A}`, 'auditoria', 'forjada2'),
      auditoria('ro4', {
        acao: 'anexo_visualizado',
        status_anterior: 'concluida',
        status_novo: 'concluida',
      }),
    ),
  )
})

test('personalizado com ver_setor sem agir também não grava auditoria', async () => {
  await assertFails(
    setDoc(
      doc(db('custom_a'), 'solicitacoes', `sol_${A}`, 'auditoria', 'forjada'),
      auditoria('custom_a'),
    ),
  )
})

test('readonly: lê arquivos públicos (setores vinculados e global) e não privados', async () => {
  for (const s of [A, B, C, D]) {
    await assertSucceeds(getDoc(doc(db('ro4'), 'arquivos', `pub_${s}`)))
    await assertFails(getDoc(doc(db('ro4'), 'arquivos', `priv_${s}`)))
  }
  await assertSucceeds(getDoc(doc(db('ro4'), 'arquivos', 'glob_pub')))
  await assertFails(getDoc(doc(db('ro4'), 'arquivos', 'glob_priv')))
})

test('readonly: não lê arquivo público de setor não vinculado', async () => {
  await assertFails(getDoc(doc(db('ro4'), 'arquivos', `pub_${E}`)))
})

test('readonly: não cria, edita nem remove metadados da Biblioteca', async () => {
  await assertFails(
    setDoc(
      doc(db('ro4'), 'arquivos', 'novo'),
      arquivo({ escopo: 'setor', id_setor: A, arquivo_privado: false, id_usuario: 'ro4' }),
    ),
  )
  await assertFails(updateDoc(doc(db('ro4'), 'arquivos', `pub_${A}`), { titulo: 'x' }))
  await assertFails(deleteDoc(doc(db('ro4'), 'arquivos', `pub_${A}`)))
  await assertFails(
    setDoc(doc(db('ro4'), 'arquivos', `pub_${A}`, 'auditoria', 'a1'), {
      acao: 'x',
      id_usuario: 'ro4',
    }),
  )
})

test('readonly inativo: nada é permitido', async () => {
  await assertFails(getDoc(doc(db('ro_inativo'), 'solicitacoes', `sol_${A}`)))
  await assertFails(getDoc(doc(db('ro_inativo'), 'arquivos', `pub_${A}`)))
})

// ================= admin x subadmin x master =================

const novoArquivoGlobal = (uid) =>
  arquivo({ escopo: 'global', arquivo_privado: false, id_usuario: uid })
const novoArquivoSetor = (uid, setor) =>
  arquivo({ escopo: 'setor', id_setor: setor, arquivo_privado: false, id_usuario: uid })

test('admin e master gerenciam Biblioteca global; subadmin não', async () => {
  await assertSucceeds(setDoc(doc(db('admin_a'), 'arquivos', 'g1'), novoArquivoGlobal('admin_a')))
  await assertSucceeds(setDoc(doc(db('master_a'), 'arquivos', 'g2'), novoArquivoGlobal('master_a')))
  await assertFails(setDoc(doc(db('sub_a'), 'arquivos', 'g3'), novoArquivoGlobal('sub_a')))
  await assertFails(updateDoc(doc(db('sub_a'), 'arquivos', 'glob_pub'), { titulo: 'x' }))
  await assertFails(deleteDoc(doc(db('sub_a'), 'arquivos', 'glob_pub')))
})

test('admin, subadmin e master gerenciam arquivos do setor vinculado e só dele', async () => {
  for (const uid of ['admin_a', 'sub_a', 'master_a']) {
    await assertSucceeds(setDoc(doc(db(uid), 'arquivos', `s_${uid}`), novoArquivoSetor(uid, A)))
    await assertFails(setDoc(doc(db(uid), 'arquivos', `x_${uid}`), novoArquivoSetor(uid, B)))
    await assertSucceeds(updateDoc(doc(db(uid), 'arquivos', `pub_${A}`), { titulo: uid }))
    await assertFails(updateDoc(doc(db(uid), 'arquivos', `pub_${B}`), { titulo: uid }))
  }
})

test('admin/subadmin/master leem privados e solicitações apenas dos setores vinculados', async () => {
  for (const uid of ['admin_a', 'sub_a', 'master_a']) {
    await assertSucceeds(getDoc(doc(db(uid), 'arquivos', `priv_${A}`)))
    await assertFails(getDoc(doc(db(uid), 'arquivos', `priv_${B}`)))
    await assertSucceeds(getDoc(doc(db(uid), 'solicitacoes', `sol_${A}`)))
    await assertFails(getDoc(doc(db(uid), 'solicitacoes', `sol_${B}`)))
  }
})

test('admin, subadmin e master assumem solicitação do setor vinculado (agir)', async () => {
  for (const uid of ['admin_a', 'sub_a', 'master_a']) {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'solicitacoes', `abre_${uid}`), solicitacao(A))
    })
    await assertSucceeds(
      updateDoc(doc(db(uid), 'solicitacoes', `abre_${uid}`), {
        status: 'em_andamento',
        id_responsavel: uid,
        nome_responsavel: `Nome ${uid}`,
      }),
    )
  }
})

test('master não é bypass: não age em solicitação assumida por outro nem fora do vínculo', async () => {
  await assertFails(
    updateDoc(doc(db('master_a'), 'solicitacoes', 'sol_assumida_A'), { conclusao: 'x' }),
  )
  await assertFails(
    updateDoc(doc(db('master_a'), 'solicitacoes', 'sol_assumida_A'), { status: 'concluida' }),
  )
  await assertFails(
    updateDoc(doc(db('master_a'), 'solicitacoes', `sol_${B}`), {
      status: 'em_andamento',
      id_responsavel: 'master_a',
      nome_responsavel: 'Nome master_a',
    }),
  )
})

test('master não cria solicitação (solicitacoes_criar desligada na matriz)', async () => {
  await assertFails(
    setDoc(
      doc(db('master_a'), 'solicitacoes', 'nova_m'),
      solicitacao(A, { id_solicitante: 'master_a' }),
    ),
  )
})

test('usuarios_ver/usuarios_gerenciar do master não dão acesso a outros usuários (A2 não existe)', async () => {
  await assertFails(getDoc(doc(db('master_a'), 'usuarios', 'user_a')))
  await assertFails(getDocs(collection(db('master_a'), 'usuarios')))
  await assertFails(updateDoc(doc(db('master_a'), 'usuarios', 'user_a'), { ativo: false }))
  await assertFails(setDoc(doc(db('master_a'), 'usuarios', 'novo_uid'), { ativo: true }))
})

// ================= user =================

test('user: cria solicitação no próprio setor e não lê a fila do setor', async () => {
  await assertSucceeds(
    setDoc(
      doc(db('user_a'), 'solicitacoes', 'nova_u'),
      solicitacao(A, { id_solicitante: 'user_a', comum_congregacao: 'Sede' }),
    ),
  )
  await assertFails(getDoc(doc(db('user_a'), 'solicitacoes', `sol_${A}`)))
  await assertFails(getDoc(doc(db('user_a'), 'arquivos', `priv_${A}`)))
  await assertSucceeds(getDoc(doc(db('user_a'), 'arquivos', `pub_${A}`)))
})

// ================= personalizado e ausência =================

test('personalizado: ler privados + ver fila, sem gestão', async () => {
  await assertSucceeds(getDoc(doc(db('custom_a'), 'arquivos', `priv_${A}`)))
  await assertSucceeds(getDoc(doc(db('custom_a'), 'solicitacoes', `sol_${A}`)))
  await assertFails(updateDoc(doc(db('custom_a'), 'arquivos', `pub_${A}`), { titulo: 'x' }))
  await assertFails(
    updateDoc(doc(db('custom_a'), 'solicitacoes', `sol_${A}`), { status: 'cancelada' }),
  )
})

test('mapa vazio: ausência de capability nega tudo', async () => {
  await assertFails(getDoc(doc(db('vazio_a'), 'arquivos', `pub_${A}`)))
  await assertFails(getDoc(doc(db('vazio_a'), 'solicitacoes', `sol_${A}`)))
})

test('Firestore vale o documento na hora: capability removida revoga a leitura', async () => {
  await assertSucceeds(getDoc(doc(db('ro4'), 'solicitacoes', `sol_${A}`)))
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'usuarios', 'ro4'), {
      'capabilities.solicitacoes_ver_setor': false,
    })
  })
  await assertFails(getDoc(doc(db('ro4'), 'solicitacoes', `sol_${A}`)))
})

// ================= usuário não eleva o próprio privilégio =================

test('ninguém altera o próprio mapa, vínculos ou ativo pelo cliente (nem com nome master)', async () => {
  for (const uid of ['ro4', 'user_a', 'master_a']) {
    await assertFails(
      updateDoc(doc(db(uid), 'usuarios', uid), { 'capabilities.usuarios_gerenciar': true }),
    )
    await assertFails(
      updateDoc(doc(db(uid), 'usuarios', uid), { capabilities: capabilitiesDoPreset('master') }),
    )
    await assertFails(updateDoc(doc(db(uid), 'usuarios', uid), { ids_setor: [A, B, C, D, E] }))
    await assertFails(updateDoc(doc(db(uid), 'usuarios', uid), { ativo: false }))
    await assertFails(updateDoc(doc(db(uid), 'usuarios', uid), { preset: 'master' }))
    await assertFails(deleteDoc(doc(db(uid), 'usuarios', uid)))
  }
})

test('não persiste nome de preset: nenhum documento semeado tem campo de preset', async () => {
  const snap = await getDoc(doc(db('ro4'), 'usuarios', 'ro4'))
  const dados = snap.data()
  for (const chave of ['preset', 'perfil', 'origem_preset', 'personalizado']) {
    if (chave in dados) {
      throw new Error(`campo indevido: ${chave}`)
    }
  }
})

test('exceção de primeiro acesso preservada (só primeiro_acesso true -> false)', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'usuarios', 'ro4'), { primeiro_acesso: true })
  })
  await assertFails(
    updateDoc(doc(db('ro4'), 'usuarios', 'ro4'), {
      primeiro_acesso: false,
      'capabilities.usuarios_ver': true,
    }),
  )
  await assertSucceeds(updateDoc(doc(db('ro4'), 'usuarios', 'ro4'), { primeiro_acesso: false }))
})

test('exceção FCM preservada: readonly ativo registra o próprio FID', async () => {
  await assertSucceeds(
    setDoc(doc(db('ro4'), 'usuarios', 'ro4', 'fcm_ids', 'fid_1'), {
      data_atualizacao: serverTimestamp(),
    }),
  )
})
