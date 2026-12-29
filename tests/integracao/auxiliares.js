import { createRequire } from 'node:module'
import { carregarExecutor } from '../../functions/usuarios/executor.js'
import { TODAS_CAPABILITIES } from '../../functions/claims.js'

const exigirDeFunctions = createRequire(new URL('../../functions/package.json', import.meta.url))
const { initializeApp } = exigirDeFunctions('firebase-admin/app')
const { getAuth } = exigirDeFunctions('firebase-admin/auth')
const { getFirestore, FieldValue } = exigirDeFunctions('firebase-admin/firestore')

export const PROJETO = 'sec-musical-mvp'
export const SENHA_DE_TESTE = 'senha-de-teste-1'

initializeApp({ projectId: PROJETO })

export const db = getFirestore()
export const auth = getAuth()

export const capabilitiesCom = (ativas = []) =>
  Object.fromEntries(
    TODAS_CAPABILITIES.map((capability) => [capability, ativas.includes(capability)]),
  )

export const esperar = (milissegundos) =>
  new Promise((resolver) => setTimeout(resolver, milissegundos))

export const ID_OPERACAO_BASE = '0b9c3e0e-6a47-4c7e-9b2d-1f6d2d4c8a'

let contadorDeOperacoes = 10

export function novoIdOperacao() {
  contadorDeOperacoes += 1

  return `${ID_OPERACAO_BASE}${contadorDeOperacoes}`
}

async function chamarEmulador(metodo, caminho) {
  const resposta = await fetch(caminho, { method: metodo })

  if (!resposta.ok) {
    throw new Error(`falha ao limpar emulador: ${resposta.status}`)
  }
}

export async function limparEmuladores() {
  await chamarEmulador(
    'DELETE',
    `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${PROJETO}/databases/(default)/documents`,
  )
  await chamarEmulador(
    'DELETE',
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${PROJETO}/accounts`,
  )
}

export async function semearSetores(ids) {
  for (const id of ids) {
    await db
      .collection('setores')
      .doc(id)
      .set({ id_setor: id, nome: `Setor ${id}`, ativo: true })
  }
}

export async function semearGovernanca(total) {
  await db
    .collection('governanca')
    .doc('usuarios')
    .set({ total_gestores_ativos: total, atualizado_em: FieldValue.serverTimestamp() })
}

export async function criarUsuarioDeTeste({
  email,
  nome = email,
  setores,
  capabilities = capabilitiesCom(),
  ativo = true,
}) {
  const conta = await auth.createUser({ email, password: SENHA_DE_TESTE, disabled: !ativo })
  const documento = {
    id_usuario: conta.uid,
    nome_completo: nome,
    email,
    celular: '12999990000',
    comum_congregacao: 'Sede',
    cargo: 'Cargo',
    ativo,
    ids_setor: setores,
    capabilities,
    primeiro_acesso: false,
    sessao_valida_desde: 0,
    operacao_pendente: null,
    data_criacao: FieldValue.serverTimestamp(),
    data_atualizacao: FieldValue.serverTimestamp(),
  }

  await db.collection('usuarios').doc(conta.uid).set(documento)
  await auth.setCustomUserClaims(conta.uid, {
    ativo,
    ids_setor: setores,
    caps: TODAS_CAPABILITIES.filter((capability) => capabilities[capability] === true),
  })

  return conta.uid
}

async function chamarAuthRest(caminho, corpo) {
  const resposta = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/${caminho}?key=demo`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo),
    },
  )

  return { ok: resposta.ok, corpo: await resposta.json() }
}

export async function entrarComo(email, senha = SENHA_DE_TESTE) {
  const { ok, corpo } = await chamarAuthRest('accounts:signInWithPassword', {
    email,
    password: senha,
    returnSecureToken: true,
  })

  return ok ? corpo.idToken : null
}

export async function executorDe(email, capabilitiesAceitas) {
  const token = await entrarComo(email)

  return carregarExecutor({ db, auth, token, capabilitiesAceitas })
}

export function contextoDe(executor, authAlternativo = auth) {
  return { db, auth: authAlternativo, agora: Date.now, executor }
}

export async function lerUsuario(uid) {
  return (await db.collection('usuarios').doc(uid).get()).data()
}

export async function lerOperacao(idOperacao) {
  return (await db.collection('usuarios_operacoes').doc(idOperacao).get()).data()
}

export async function lerGovernanca() {
  return (await db.collection('governanca').doc('usuarios').get()).data()
}

export async function lerAuditoria(uid) {
  const { docs } = await db.collection('usuarios').doc(uid).collection('auditoria').get()

  return docs.map((snapshot) => snapshot.data())
}

export function authComFalha(falhas) {
  const chamadasPorMetodo = {}

  return new Proxy(auth, {
    get(alvo, propriedade) {
      const original = alvo[propriedade].bind(alvo)
      const modo = falhas[propriedade]

      if (!modo) {
        return original
      }

      return async (...argumentos) => {
        chamadasPorMetodo[propriedade] = (chamadasPorMetodo[propriedade] ?? 0) + 1

        const deveFalhar = !modo.naChamada || modo.naChamada === chamadasPorMetodo[propriedade]

        if (!deveFalhar) {
          return original(...argumentos)
        }

        if (modo.tipo === 'antes') {
          throw Object.assign(new Error('falha injetada'), { code: 'app/falha-injetada' })
        }

        const resultado = await original(...argumentos)

        if (modo.tipo === 'perdida') {
          throw Object.assign(new Error('resposta perdida'), { code: 'app/timeout' })
        }

        return resultado
      }
    },
  })
}

export async function capturarErro(promessa) {
  try {
    await promessa
  } catch (erro) {
    return erro
  }

  return null
}
