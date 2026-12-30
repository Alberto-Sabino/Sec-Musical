// Seed opcional para o EMULADOR local (ensaio do piloto).
// NÃO usar em produção.
//
// Cria usuários no Auth (client SDK) e grava documentos no Firestore
// contornando as regras via @firebase/rules-unit-testing (devDependency),
// pois as regras reais bloqueiam escrita direta em `usuarios`/`setores`.
//
// Uso:
//   1) subir emuladores:  docker compose up emuladores   (ou npm run emulators)
//   2) em outro terminal: npm run seed:emulador
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword } from 'firebase/auth'
import { doc, setDoc, serverTimestamp } from 'firebase/firestore'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { capabilitiesParaLista } from '../src/enums/capabilities.js'
import { CLAIM } from '../src/enums/claims.js'
import { capabilitiesDoPreset, capabilitiesPersonalizadas } from '../src/enums/presets.js'

const PROJETO = 'sec-musical-mvp'
const EMU_HOST = process.env.EMULATOR_HOST || '127.0.0.1'

const SETORES = [
  { id: 'cachoeira', nome: 'Cachoeira Paulista - SP' },
  { id: 'cruzeiro', nome: 'Cruzeiro - SP' },
  { id: 'queluz', nome: 'Queluz - SP' },
  { id: 'sjbarreiro', nome: 'São José do Barreiro - SP' },
  { id: 'lorena', nome: 'Lorena - SP' },
  { id: 'aparecida', nome: 'Aparecida - SP' },
]

const SENHA = 'senha123'

const USUARIOS = [
  {
    email: 'preset-master@exemplo.com',
    nome: 'Teste Preset Master',
    cargo: 'Cargo livre A',
    preset: 'master',
    setores: ['cachoeira', 'cruzeiro', 'queluz'],
  },
  {
    email: 'preset-master-b@exemplo.com',
    nome: 'Teste Preset Master B',
    cargo: 'Cargo livre G',
    preset: 'master',
    setores: ['sjbarreiro', 'aparecida', 'lorena'],
  },
  {
    email: 'preset-admin@exemplo.com',
    nome: 'Teste Preset Admin',
    cargo: 'Cargo livre B',
    preset: 'admin',
    setores: ['cachoeira', 'cruzeiro', 'lorena'],
  },
  {
    email: 'preset-subadmin@exemplo.com',
    nome: 'Teste Preset Subadmin',
    cargo: 'Cargo livre C',
    preset: 'subadmin',
    setores: ['cruzeiro', 'queluz'],
  },
  {
    email: 'preset-user@exemplo.com',
    nome: 'Teste Preset User',
    cargo: 'Cargo livre D',
    preset: 'user',
    setores: ['cachoeira'],
  },
  {
    email: 'preset-readonly@exemplo.com',
    nome: 'Teste Preset Readonly (6 setores)',
    cargo: 'Cargo livre E',
    preset: 'readonly',
    setores: ['cachoeira', 'cruzeiro', 'queluz', 'sjbarreiro', 'lorena', 'aparecida'],
  },
  {
    email: 'preset-personalizado@exemplo.com',
    nome: 'Teste Combinação Personalizada',
    cargo: 'Cargo livre F',
    capabilities: {
      biblioteca_ler_publicos: true,
      biblioteca_ler_privados: true,
      solicitacoes_ver_setor: true,
    },
    setores: ['sjbarreiro', 'aparecida'],
  },
]

function capabilitiesDoUsuarioSeed(usuario) {
  return usuario.preset
    ? capabilitiesDoPreset(usuario.preset)
    : capabilitiesPersonalizadas(usuario.capabilities)
}

const app = initializeApp({ projectId: PROJETO, apiKey: 'demo' })
const auth = getAuth(app)
connectAuthEmulator(auth, `http://${EMU_HOST}:9099`, { disableWarnings: true })

async function criarUsuarioAuth(email) {
  const cred = await createUserWithEmailAndPassword(auth, email, SENHA)
  return cred.user.uid
}

// Injeta custom claims no usuário do Auth emulator (Spec 23), espelhando o
// cadastro: { ativo, ids_setor, caps }. Usa o endpoint REST
// `accounts:update` do emulador (o mesmo que o Admin SDK usa internamente),
// autenticado com o bearer "owner" aceito pelos emuladores — sem Admin SDK e
// sem dependências novas. Assim o ambiente local roda com as MESMAS Storage
// Rules de produção (que exigem claims).
async function definirClaimsEmulador(uid, claims) {
  const url = `http://${EMU_HOST}:9099/identitytoolkit.googleapis.com/v1/projects/${PROJETO}/accounts:update`
  const resposta = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer owner',
    },
    body: JSON.stringify({
      localId: uid,
      customAttributes: JSON.stringify(claims),
    }),
  })
  if (!resposta.ok) {
    const texto = await resposta.text()
    throw new Error(`Falha ao definir claims de ${uid}: ${resposta.status} ${texto}`)
  }
}

async function main() {
  // Cria as contas no Auth e guarda os UIDs.
  const comUid = []
  for (const u of USUARIOS) {
    const uid = await criarUsuarioAuth(u.email)
    comUid.push({ ...u, uid })
  }

  // Ambiente de escrita com regras desativadas (apenas para seed).
  const testEnv = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: { host: EMU_HOST, port: 8080 },
  })

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore()

    // Setores
    for (const s of SETORES) {
      await setDoc(doc(db, 'setores', s.id), {
        id_setor: s.id,
        nome: s.nome,
        ativo: true,
        data_criacao: serverTimestamp(),
        data_atualizacao: serverTimestamp(),
      })
    }

    // Usuários
    for (const u of comUid) {
      await setDoc(doc(db, 'usuarios', u.uid), {
        id_usuario: u.uid,
        nome_completo: u.nome,
        email: u.email,
        celular: '12900000000',
        comum_congregacao: 'Sede',
        cargo: u.cargo,
        ativo: true,
        ids_setor: u.setores,
        // capabilities (Spec 23): fonte única de autorização, derivada do perfil.
        capabilities: capabilitiesDoUsuarioSeed(u),
        sessao_valida_desde: 0,
        operacao_pendente: null,
        data_criacao: serverTimestamp(),
        data_atualizacao: serverTimestamp(),
      })
    }

    const totalDeGestores = comUid.filter(
      (u) => capabilitiesDoUsuarioSeed(u).usuarios_gerenciar === true,
    ).length

    await setDoc(doc(db, 'governanca', 'usuarios'), {
      total_gestores_ativos: totalDeGestores,
      atualizado_em: serverTimestamp(),
    })
  })

  await testEnv.cleanup()

  // Injeta os custom claims espelhando o cadastro (Spec 23): ativo, ids_setor e
  // caps (lista) derivada do mesmo mapa de capabilities. Sem legado no token.
  for (const u of comUid) {
    await definirClaimsEmulador(u.uid, {
      [CLAIM.ATIVO]: true,
      [CLAIM.IDS_SETOR]: u.setores,
      [CLAIM.CAPS]: capabilitiesParaLista(capabilitiesDoUsuarioSeed(u)),
    })
  }

  console.log('Seed do emulador concluído.')
  console.log('Usuários (nome - email - senha - perfil):')
  const larguraNome = Math.max(...USUARIOS.map((u) => u.nome.length))
  const larguraEmail = Math.max(...USUARIOS.map((u) => u.email.length))
  for (const u of USUARIOS) {
    const papel = u.preset ? `preset ${u.preset}` : 'personalizado'
    const nome = u.nome.padEnd(larguraNome)
    const email = u.email.padEnd(larguraEmail)
    console.log(`  - ${nome}  ${email}  ${SENHA}  ${papel}`)
  }
  process.exit(0)
}

main().catch((e) => {
  console.error('Falha no seed:', e)
  process.exit(1)
})
