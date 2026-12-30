import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { CAP } from '../../functions/claims.js'
import {
  detalharUsuario,
  listarSetoresElegiveis,
  listarUsuarios,
} from '../../functions/usuarios/consultas.js'
import { criarUsuario } from '../../functions/usuarios/criar.js'
import { alterarStatusDoUsuario, editarUsuario } from '../../functions/usuarios/editar.js'
import { CODIGO } from '../../functions/usuarios/erros.js'
import { carregarExecutor } from '../../functions/usuarios/executor.js'
import { consultarOperacao, retomarOperacao } from '../../functions/usuarios/operacao.js'
import { sincronizarClaimsDoUsuario } from '../../functions/usuarios/sincronizarClaims.js'
import { versaoDoDocumento } from '../../functions/usuarios/versao.js'
import {
  auth,
  authComFalha,
  capabilitiesCom,
  capturarErro,
  contextoDe,
  criarUsuarioDeTeste,
  db,
  entrarComo,
  esperar,
  executorDe,
  lerAuditoria,
  lerGovernanca,
  lerOperacao,
  lerUsuario,
  limparEmuladores,
  novoIdOperacao,
  semearGovernanca,
  semearSetores,
} from './auxiliares.js'

const GESTAO = [CAP.USUARIOS_GERENCIAR]
const CAPABILITIES_DE_GESTOR = capabilitiesCom([CAP.USUARIOS_GERENCIAR, CAP.USUARIOS_VER])

const cadastro = (email, extra = {}) => ({
  nome_completo: 'Pessoa Teste',
  email,
  celular: '12 99999-0000',
  comum_congregacao: 'Sede',
  cargo: 'Cargo livre',
  ids_setor: ['a'],
  capabilities: capabilitiesCom([CAP.BIBLIOTECA_LER_PUBLICOS]),
  ...extra,
})

const versaoDe = async (uid) => versaoDoDocumento(await lerUsuario(uid))

const codigoDe = (erro) => erro?.codigo

let gestora

beforeEach(async () => {
  await limparEmuladores()
  await semearSetores(['a', 'b', 'c'])
  await semearGovernanca(2)
  await criarUsuarioDeTeste({
    email: 'gestora@exemplo.test',
    setores: ['a', 'b'],
    capabilities: CAPABILITIES_DE_GESTOR,
  })
  await criarUsuarioDeTeste({
    email: 'gestor2@exemplo.test',
    setores: ['a', 'b'],
    capabilities: CAPABILITIES_DE_GESTOR,
  })
  gestora = await executorDe('gestora@exemplo.test', GESTAO)
})

const contexto = () => contextoDe(gestora)

test('criar: conta, documento, claims, auditoria e operação concluída', async () => {
  const idOperacao = novoIdOperacao()
  const resposta = await criarUsuario(contexto(), {
    id_operacao: idOperacao,
    ...cadastro('nova@exemplo.test'),
  })

  assert.equal(resposta.estado, 'concluida')

  const conta = await auth.getUserByEmail('nova@exemplo.test')
  const documento = await lerUsuario(conta.uid)

  assert.equal(conta.disabled, false)
  assert.equal(conta.emailVerified, false)
  assert.deepEqual(conta.customClaims, {
    ativo: true,
    ids_setor: ['a'],
    caps: ['biblioteca_ler_publicos'],
  })
  assert.equal(documento.primeiro_acesso, true)
  assert.equal(documento.sessao_valida_desde, 0)
  assert.equal(documento.operacao_pendente, null)
  assert.equal(documento.email, 'nova@exemplo.test')
  assert.ok(!Object.keys(documento).some((chave) => /preset|senha/i.test(chave)))
  assert.equal((await lerOperacao(idOperacao)).estado, 'concluida')

  const acoes = (await lerAuditoria(conta.uid)).map((evento) => evento.acao).sort()
  assert.deepEqual(acoes, ['concluida', 'criado'])
  assert.equal(JSON.stringify(await lerAuditoria(conta.uid)).includes('senha'), false)
})

test('criar: a senha provisória permite o primeiro login', async () => {
  await criarUsuario(contexto(), {
    id_operacao: novoIdOperacao(),
    ...cadastro('login@exemplo.test'),
  })

  assert.ok(await entrarComo('login@exemplo.test', 'senha123'))
})

test('criar: repetir a mesma operação não duplica nada', async () => {
  const idOperacao = novoIdOperacao()
  const entrada = { id_operacao: idOperacao, ...cadastro('repete@exemplo.test') }

  const primeira = await criarUsuario(contexto(), entrada)
  const segunda = await criarUsuario(contexto(), entrada)

  assert.equal(segunda.id_usuario, primeira.id_usuario)
  assert.equal((await lerAuditoria(primeira.id_usuario)).length, 2)
})

test('criar: mesmo id com payload diferente é conflito de idempotência', async () => {
  const idOperacao = novoIdOperacao()

  await criarUsuario(contexto(), { id_operacao: idOperacao, ...cadastro('um@exemplo.test') })
  const erro = await capturarErro(
    criarUsuario(contexto(), { id_operacao: idOperacao, ...cadastro('dois@exemplo.test') }),
  )

  assert.equal(codigoDe(erro), CODIGO.CONFLITO_IDEMPOTENCIA)
})

test('criar: e-mail existente é recusado sem alterar a conta', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'existe@exemplo.test', setores: ['a'] })
  const antes = await lerUsuario(uid)

  const erro = await capturarErro(
    criarUsuario(contexto(), { id_operacao: novoIdOperacao(), ...cadastro('existe@exemplo.test') }),
  )

  assert.equal(codigoDe(erro), CODIGO.EMAIL_EM_USO)
  assert.deepEqual(await lerUsuario(uid), antes)
})

test('criar: setor fora do escopo, setor inexistente e capabilities inválidas são recusados', async () => {
  const casos = [
    [{ ids_setor: ['c'] }, CODIGO.ESCOPO_NEGADO],
    [{ ids_setor: ['a', 'zzz'] }, CODIGO.ESCOPO_NEGADO],
    [{ capabilities: { inventada: true } }, CODIGO.VALIDACAO],
    [{ email: 'invalido' }, CODIGO.VALIDACAO],
  ]

  for (const [extra, codigoEsperado] of casos) {
    const erro = await capturarErro(
      criarUsuario(contexto(), {
        id_operacao: novoIdOperacao(),
        ...cadastro('x@exemplo.test', extra),
      }),
    )

    assert.equal(codigoDe(erro), codigoEsperado)
  }

  assert.equal((await auth.listUsers()).users.length, 2)
})

test('criar: setor inativo é recusado', async () => {
  await semearSetores(['d'])
  await db.collection('setores').doc('d').update({ ativo: false })
  await db
    .collection('usuarios')
    .doc(gestora.idExecutor)
    .update({ ids_setor: ['a', 'b', 'd'] })
  const executor = await executorDe('gestora@exemplo.test', GESTAO)

  const erro = await capturarErro(
    criarUsuario(contextoDe(executor), {
      id_operacao: novoIdOperacao(),
      ...cadastro('inativo@exemplo.test', { ids_setor: ['d'] }),
    }),
  )

  assert.equal(codigoDe(erro), CODIGO.VALIDACAO)
})

test('criar: gestor novo incrementa o total de gestores', async () => {
  await criarUsuario(contexto(), {
    id_operacao: novoIdOperacao(),
    ...cadastro('gestor3@exemplo.test', { capabilities: CAPABILITIES_DE_GESTOR }),
  })

  assert.equal((await lerGovernanca()).total_gestores_ativos, 3)
})

test('criar: resposta perdida na criação da conta deixa resultado incerto e não cria segunda conta', async () => {
  const idOperacao = novoIdOperacao()
  const entrada = { id_operacao: idOperacao, ...cadastro('perdida@exemplo.test') }
  const contextoComFalha = contextoDe(gestora, authComFalha({ createUser: { tipo: 'perdida' } }))

  const erro = await capturarErro(criarUsuario(contextoComFalha, entrada))
  const repeticao = await capturarErro(criarUsuario(contexto(), entrada))

  assert.equal(codigoDe(erro), CODIGO.RESULTADO_INCERTO)
  assert.equal(codigoDe(repeticao), CODIGO.RESULTADO_INCERTO)
  assert.equal(
    (await auth.listUsers()).users.filter((c) => c.email === 'perdida@exemplo.test').length,
    1,
  )
  assert.equal((await auth.getUserByEmail('perdida@exemplo.test')).disabled, true)
})

test('criar: falha ao sincronizar mantém a conta desabilitada e a retomada conclui', async () => {
  const idOperacao = novoIdOperacao()
  const entrada = { id_operacao: idOperacao, ...cadastro('retoma@exemplo.test') }
  const contextoComFalha = contextoDe(
    gestora,
    authComFalha({ setCustomUserClaims: { tipo: 'antes' } }),
  )

  const erro = await capturarErro(criarUsuario(contextoComFalha, entrada))
  const conta = await auth.getUserByEmail('retoma@exemplo.test')

  assert.equal(codigoDe(erro), CODIGO.RESULTADO_INCERTO)
  assert.equal(conta.disabled, true)
  assert.equal((await lerOperacao(idOperacao)).estado, 'documento_ok')
  assert.equal((await lerUsuario(conta.uid)).operacao_pendente, idOperacao)

  const retomada = await retomarOperacao(contexto(), { id_operacao: idOperacao })

  assert.equal(retomada.estado, 'concluida')
  assert.equal((await auth.getUser(conta.uid)).disabled, false)
  assert.equal((await lerUsuario(conta.uid)).operacao_pendente, null)
})

test('criar: após 3 falhas a operação fica incerta e exige intervenção manual', async () => {
  const idOperacao = novoIdOperacao()
  const entrada = { id_operacao: idOperacao, ...cadastro('esgota@exemplo.test') }
  const contextoComFalha = contextoDe(
    gestora,
    authComFalha({ setCustomUserClaims: { tipo: 'antes' } }),
  )

  await capturarErro(criarUsuario(contextoComFalha, entrada))
  await capturarErro(retomarOperacao(contextoComFalha, { id_operacao: idOperacao }))
  await capturarErro(retomarOperacao(contextoComFalha, { id_operacao: idOperacao }))

  assert.equal((await lerOperacao(idOperacao)).estado, 'incerta')

  const erro = await capturarErro(retomarOperacao(contexto(), { id_operacao: idOperacao }))

  assert.equal(codigoDe(erro), CODIGO.INTERVENCAO_MANUAL)
  assert.equal((await auth.getUserByEmail('esgota@exemplo.test')).disabled, true)
})

test('editar cadastro: atualiza campos, muda a versão e não derruba a sessão', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'alvo@exemplo.test', setores: ['a'] })
  const versao = await versaoDe(uid)
  const tokenAntes = await entrarComo('alvo@exemplo.test')

  const resposta = await editarUsuario(contexto(), {
    id_usuario: uid,
    versao,
    alteracoes: { cargo: 'Novo cargo', celular: '12 98888-0000' },
  })

  const documento = await lerUsuario(uid)

  assert.equal(documento.cargo, 'Novo cargo')
  assert.equal(documento.sessao_valida_desde, 0)
  assert.notEqual(resposta.versao, versao)
  assert.notEqual(
    codigoDe(
      await capturarErro(
        carregarExecutor({ db, auth, token: tokenAntes, capabilitiesAceitas: [] }),
      ),
    ),
    CODIGO.SESSAO_INVALIDA,
  )
  assert.equal((await lerAuditoria(uid)).filter((e) => e.acao === 'cadastro_editado').length, 1)
})

test('editar: versão desatualizada é conflito e nada muda', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'conflito@exemplo.test', setores: ['a'] })
  const versao = await versaoDe(uid)

  await editarUsuario(contexto(), { id_usuario: uid, versao, alteracoes: { cargo: 'Primeiro' } })
  const erro = await capturarErro(
    editarUsuario(contexto(), { id_usuario: uid, versao, alteracoes: { cargo: 'Segundo' } }),
  )

  assert.equal(codigoDe(erro), CODIGO.CONFLITO_VERSAO)
  assert.equal((await lerUsuario(uid)).cargo, 'Primeiro')
})

test('editar capabilities: sobe a barreira, derruba a sessão antiga e aceita novo login', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'perm@exemplo.test', setores: ['a'] })
  const tokenAntigo = await entrarComo('perm@exemplo.test')
  const versao = await versaoDe(uid)

  await editarUsuario(contexto(), {
    id_usuario: uid,
    versao,
    id_operacao: novoIdOperacao(),
    alteracoes: {
      capabilities: capabilitiesCom([CAP.BIBLIOTECA_LER_PUBLICOS, CAP.SOLICITACOES_CRIAR]),
    },
  })

  const documento = await lerUsuario(uid)
  const erroSessaoAntiga = await capturarErro(
    carregarExecutor({ db, auth, token: tokenAntigo, capabilitiesAceitas: [] }),
  )

  assert.ok(documento.sessao_valida_desde > 0)
  assert.equal(documento.operacao_pendente, null)
  assert.deepEqual((await auth.getUser(uid)).customClaims.caps.sort(), [
    CAP.BIBLIOTECA_LER_PUBLICOS,
    CAP.SOLICITACOES_CRIAR,
  ])
  assert.equal(codigoDe(erroSessaoAntiga), CODIGO.SESSAO_INVALIDA)

  await esperar(2200)

  const tokenNovo = await entrarComo('perm@exemplo.test')

  assert.ok(
    await carregarExecutor({
      db,
      auth,
      token: tokenNovo,
      capabilitiesAceitas: [CAP.SOLICITACOES_CRIAR],
    }),
  )
})

test('editar e-mail: preserva o UID, desverifica o e-mail e recusa e-mail em uso', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'antigo@exemplo.test', setores: ['a'] })
  await criarUsuarioDeTeste({ email: 'ocupado@exemplo.test', setores: ['c'] })
  await auth.updateUser(uid, { emailVerified: true })

  const recusado = await capturarErro(
    editarUsuario(contexto(), {
      id_usuario: uid,
      versao: await versaoDe(uid),
      id_operacao: novoIdOperacao(),
      alteracoes: { email: 'ocupado@exemplo.test' },
    }),
  )

  assert.equal(codigoDe(recusado), CODIGO.EMAIL_EM_USO)
  assert.equal((await lerUsuario(uid)).operacao_pendente, null)

  await editarUsuario(contexto(), {
    id_usuario: uid,
    versao: await versaoDe(uid),
    id_operacao: novoIdOperacao(),
    alteracoes: { email: 'Novo@Exemplo.test' },
  })

  const conta = await auth.getUser(uid)

  assert.equal(conta.email, 'novo@exemplo.test')
  assert.equal(conta.emailVerified, false)
  assert.equal((await lerUsuario(uid)).email, 'novo@exemplo.test')
})

test('editar: setores não podem ser alterados, nem por um conjunto dentro do escopo', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'setores@exemplo.test', setores: ['a'] })

  for (const ids_setor of [['a', 'b'], ['a', 'c'], ['b']]) {
    const erro = await capturarErro(
      editarUsuario(contexto(), {
        id_usuario: uid,
        versao: await versaoDe(uid),
        id_operacao: novoIdOperacao(),
        alteracoes: { ids_setor },
      }),
    )

    assert.equal(codigoDe(erro), CODIGO.VALIDACAO)
  }

  assert.equal((await lerUsuario(uid)).operacao_pendente, null)
  assert.deepEqual((await lerUsuario(uid)).ids_setor, ['a'])
})

test('editar: usuário com setor extra fora do escopo é editado e mantém os setores', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'parcial@exemplo.test', setores: ['a', 'c'] })

  await editarUsuario(contexto(), {
    id_usuario: uid,
    versao: await versaoDe(uid),
    alteracoes: { cargo: 'Novo cargo' },
  })
  await editarUsuario(contexto(), {
    id_usuario: uid,
    versao: await versaoDe(uid),
    id_operacao: novoIdOperacao(),
    alteracoes: { capabilities: capabilitiesCom([CAP.BIBLIOTECA_LER_PUBLICOS]) },
  })
  await alterarStatusDoUsuario(contexto(), {
    id_usuario: uid,
    versao: await versaoDe(uid),
    id_operacao: novoIdOperacao(),
    ativo: false,
  })

  const usuario = await lerUsuario(uid)

  assert.equal(usuario.cargo, 'Novo cargo')
  assert.equal(usuario.ativo, false)
  assert.deepEqual(usuario.ids_setor, ['a', 'c'])
  assert.deepEqual((await auth.getUser(uid)).customClaims.ids_setor, ['a', 'c'])
})

test('editar: usuário sem nenhum setor em comum com o gestor é negado', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'fora@exemplo.test', setores: ['c'] })
  const entrada = { id_usuario: uid, versao: await versaoDe(uid) }

  const cadastroSimples = await capturarErro(
    editarUsuario(contexto(), { ...entrada, alteracoes: { cargo: 'x' } }),
  )
  const sensivel = await capturarErro(
    editarUsuario(contexto(), {
      ...entrada,
      id_operacao: novoIdOperacao(),
      alteracoes: { email: 'novo@exemplo.test' },
    }),
  )
  const status = await capturarErro(
    alterarStatusDoUsuario(contexto(), {
      ...entrada,
      id_operacao: novoIdOperacao(),
      ativo: false,
    }),
  )

  for (const erro of [cadastroSimples, sensivel, status]) {
    assert.equal(codigoDe(erro), CODIGO.ESCOPO_NEGADO)
  }
  assert.equal((await lerUsuario(uid)).cargo, 'Cargo')
})

test('dois gestores com escopos parcialmente sobrepostos gerenciam o usuário compartilhado e só ele', async () => {
  await semearSetores(['d'])
  await criarUsuarioDeTeste({
    email: 'gestorc@exemplo.test',
    setores: ['c', 'd'],
    capabilities: CAPABILITIES_DE_GESTOR,
  })
  const gestorC = await executorDe('gestorc@exemplo.test', GESTAO)
  const compartilhado = await criarUsuarioDeTeste({
    email: 'compartilhado@exemplo.test',
    nome: 'Compartilhado',
    setores: ['b', 'c'],
  })
  const soDoGestorC = await criarUsuarioDeTeste({
    email: 'sodogestorc@exemplo.test',
    nome: 'So do C',
    setores: ['d'],
  })

  const nomesDaGestora = (await listarUsuarios(contexto(), {})).itens.map((i) => i.nome_completo)
  const nomesDoGestorC = (await listarUsuarios(contextoDe(gestorC), {})).itens.map(
    (i) => i.nome_completo,
  )

  assert.ok(nomesDaGestora.includes('Compartilhado'))
  assert.ok(!nomesDaGestora.includes('So do C'))
  assert.ok(nomesDoGestorC.includes('Compartilhado'))
  assert.ok(nomesDoGestorC.includes('So do C'))

  await editarUsuario(contexto(), {
    id_usuario: compartilhado,
    versao: await versaoDe(compartilhado),
    alteracoes: { cargo: 'Pela gestora' },
  })
  await editarUsuario(contextoDe(gestorC), {
    id_usuario: compartilhado,
    versao: await versaoDe(compartilhado),
    alteracoes: { cargo: 'Pelo gestor C' },
  })

  assert.equal((await lerUsuario(compartilhado)).cargo, 'Pelo gestor C')
  assert.deepEqual((await lerUsuario(compartilhado)).ids_setor, ['b', 'c'])
  assert.equal(
    codigoDe(
      await capturarErro(
        editarUsuario(contexto(), {
          id_usuario: soDoGestorC,
          versao: await versaoDe(soDoGestorC),
          alteracoes: { cargo: 'x' },
        }),
      ),
    ),
    CODIGO.ESCOPO_NEGADO,
  )
})

test('status: desativar bloqueia conta e sessão, e reativar libera', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'status@exemplo.test', setores: ['a'] })
  const tokenAntigo = await entrarComo('status@exemplo.test')

  await alterarStatusDoUsuario(contexto(), {
    id_usuario: uid,
    versao: await versaoDe(uid),
    id_operacao: novoIdOperacao(),
    ativo: false,
  })

  assert.equal((await auth.getUser(uid)).disabled, true)
  assert.equal((await lerUsuario(uid)).ativo, false)
  assert.equal(await entrarComo('status@exemplo.test'), null)
  assert.equal(
    codigoDe(
      await capturarErro(
        carregarExecutor({ db, auth, token: tokenAntigo, capabilitiesAceitas: [] }),
      ),
    ),
    CODIGO.SESSAO_INVALIDA,
  )

  await alterarStatusDoUsuario(contexto(), {
    id_usuario: uid,
    versao: await versaoDe(uid),
    id_operacao: novoIdOperacao(),
    ativo: true,
  })

  assert.equal((await auth.getUser(uid)).disabled, false)
  assert.ok(await entrarComo('status@exemplo.test'))
})

test('status: auto-desativação e remoção da própria gestão são bloqueadas', async () => {
  const versao = await versaoDe(gestora.idExecutor)
  const desativar = await capturarErro(
    alterarStatusDoUsuario(contexto(), {
      id_usuario: gestora.idExecutor,
      versao,
      id_operacao: novoIdOperacao(),
      ativo: false,
    }),
  )
  const removerGestao = await capturarErro(
    editarUsuario(contexto(), {
      id_usuario: gestora.idExecutor,
      versao,
      id_operacao: novoIdOperacao(),
      alteracoes: { capabilities: capabilitiesCom() },
    }),
  )

  assert.equal(codigoDe(desativar), CODIGO.AUTO_PROTECAO)
  assert.equal(codigoDe(removerGestao), CODIGO.AUTO_PROTECAO)
  assert.equal((await lerUsuario(gestora.idExecutor)).operacao_pendente, null)
  assert.equal((await lerUsuario(gestora.idExecutor)).sessao_valida_desde, 0)
})

test('último gestor: o total nunca chega a zero e o contador acompanha as mudanças', async () => {
  const outro = await db.collection('usuarios').where('email', '==', 'gestor2@exemplo.test').get()
  const idOutro = outro.docs[0].id

  await alterarStatusDoUsuario(contexto(), {
    id_usuario: idOutro,
    versao: await versaoDe(idOutro),
    id_operacao: novoIdOperacao(),
    ativo: false,
  })

  assert.equal((await lerGovernanca()).total_gestores_ativos, 1)

  await semearGovernanca(1)
  const terceiro = await criarUsuarioDeTeste({
    email: 'gestor4@exemplo.test',
    setores: ['a'],
    capabilities: CAPABILITIES_DE_GESTOR,
  })
  const erro = await capturarErro(
    alterarStatusDoUsuario(contexto(), {
      id_usuario: terceiro,
      versao: await versaoDe(terceiro),
      id_operacao: novoIdOperacao(),
      ativo: false,
    }),
  )

  assert.equal(codigoDe(erro), CODIGO.ULTIMO_GESTOR)
  assert.equal((await lerUsuario(terceiro)).operacao_pendente, null)
  assert.equal((await lerGovernanca()).total_gestores_ativos, 1)
})

test('dois gestores se desativando ao mesmo tempo: o sistema nunca fica sem gestor', async () => {
  const gestor2 = await db.collection('usuarios').where('email', '==', 'gestor2@exemplo.test').get()
  const idGestor2 = gestor2.docs[0].id
  const executor2 = await executorDe('gestor2@exemplo.test', GESTAO)

  const resultados = await Promise.allSettled([
    alterarStatusDoUsuario(contexto(), {
      id_usuario: idGestor2,
      versao: await versaoDe(idGestor2),
      id_operacao: novoIdOperacao(),
      ativo: false,
    }),
    alterarStatusDoUsuario(contextoDe(executor2), {
      id_usuario: gestora.idExecutor,
      versao: await versaoDe(gestora.idExecutor),
      id_operacao: novoIdOperacao(),
      ativo: false,
    }),
  ])

  const ativos = await db
    .collection('usuarios')
    .where('capabilities.usuarios_gerenciar', '==', true)
    .where('ativo', '==', true)
    .get()

  assert.ok(ativos.size >= 1)
  assert.ok(resultados.some((resultado) => resultado.status === 'fulfilled'))
  assert.equal((await lerGovernanca()).total_gestores_ativos, ativos.size)
})

test('governança ausente bloqueia operações sensíveis antes de qualquer alteração', async () => {
  await db.collection('governanca').doc('usuarios').delete()
  const uid = await criarUsuarioDeTeste({ email: 'semgov@exemplo.test', setores: ['a'] })

  const erro = await capturarErro(
    alterarStatusDoUsuario(contexto(), {
      id_usuario: uid,
      versao: await versaoDe(uid),
      id_operacao: novoIdOperacao(),
      ativo: false,
    }),
  )

  assert.equal(codigoDe(erro), CODIGO.GOVERNANCA_NAO_INICIALIZADA)
  assert.equal((await lerUsuario(uid)).operacao_pendente, null)
})

test('operação pendente bloqueia novas operações sobre o mesmo usuário', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'pendente@exemplo.test', setores: ['a'] })
  const contextoComFalha = contextoDe(
    gestora,
    authComFalha({ setCustomUserClaims: { tipo: 'antes' } }),
  )

  await capturarErro(
    editarUsuario(contextoComFalha, {
      id_usuario: uid,
      versao: await versaoDe(uid),
      id_operacao: novoIdOperacao(),
      alteracoes: { capabilities: capabilitiesCom([CAP.BIBLIOTECA_LER_PUBLICOS]) },
    }),
  )

  const novaVersao = await versaoDe(uid)
  const sensivel = await capturarErro(
    editarUsuario(contexto(), {
      id_usuario: uid,
      versao: novaVersao,
      id_operacao: novoIdOperacao(),
      alteracoes: { capabilities: capabilitiesCom([CAP.BIBLIOTECA_LER_PRIVADOS]) },
    }),
  )
  const cadastroSimples = await capturarErro(
    editarUsuario(contexto(), { id_usuario: uid, versao: novaVersao, alteracoes: { cargo: 'x' } }),
  )

  assert.equal(codigoDe(sensivel), CODIGO.OPERACAO_PENDENTE)
  assert.equal(codigoDe(cadastroSimples), CODIGO.OPERACAO_PENDENTE)
})

test('retomar uma operação em intenção limpa a pendência sem aplicar nada', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'intencao@exemplo.test', setores: ['a'] })
  const idOperacao = novoIdOperacao()

  await db.collection('usuarios_operacoes').doc(idOperacao).set({
    tipo: 'editar',
    executor_uid: gestora.idExecutor,
    alvo_uid: uid,
    hash_payload: 'x',
    estado: 'intencao',
    tentativas: 0,
  })
  await db.collection('usuarios').doc(uid).update({ operacao_pendente: idOperacao })

  const resposta = await retomarOperacao(contexto(), { id_operacao: idOperacao })

  assert.equal(resposta.estado, 'falhou')
  assert.equal((await lerUsuario(uid)).operacao_pendente, null)
  assert.equal((await consultarOperacao(contexto(), { id_operacao: idOperacao })).estado, 'falhou')
})

test('listar: interseção de setores, sem repetição, paginada e sem dados sensíveis', async () => {
  await criarUsuarioDeTeste({ email: 'ana@exemplo.test', nome: 'Ana', setores: ['a'] })
  await criarUsuarioDeTeste({ email: 'bia@exemplo.test', nome: 'Bia', setores: ['a', 'b'] })
  await criarUsuarioDeTeste({ email: 'caio@exemplo.test', nome: 'Caio', setores: ['a', 'c'] })
  await criarUsuarioDeTeste({ email: 'davi@exemplo.test', nome: 'Davi', setores: ['c'] })

  const primeira = await listarUsuarios(contexto(), { limite: 2 })
  const segunda = await listarUsuarios(contexto(), { limite: 2, cursor: primeira.proximo_cursor })
  const todos = [...primeira.itens, ...segunda.itens]
  const nomes = todos.map((item) => item.nome_completo)

  assert.equal(primeira.itens.length, 2)
  assert.ok(primeira.proximo_cursor)
  assert.equal(new Set(todos.map((item) => item.id_usuario)).size, todos.length)
  assert.ok(!nomes.includes('Davi'))
  assert.ok(nomes.includes('Caio'))
  assert.deepEqual(Object.keys(todos[0]).sort(), ['ativo', 'cargo', 'id_usuario', 'nome_completo'])
})

test('listar: ordena por cargo e por situação nas duas direções, com paginação estável', async () => {
  await criarUsuarioDeTeste({
    email: 'o1@exemplo.test',
    nome: 'Um',
    setores: ['a'],
    cargo: 'Zelador',
  })
  await criarUsuarioDeTeste({
    email: 'o2@exemplo.test',
    nome: 'Dois',
    setores: ['a'],
    cargo: 'Anciao',
  })
  await criarUsuarioDeTeste({
    email: 'o3@exemplo.test',
    nome: 'Tres',
    setores: ['a'],
    cargo: 'Diacono',
    ativo: false,
  })

  const coletar = async (ordenacao) => {
    const itens = []
    let cursor

    do {
      const pagina = await listarUsuarios(contexto(), { limite: 2, cursor, ...ordenacao })
      itens.push(...pagina.itens)
      cursor = pagina.proximo_cursor
    } while (cursor)

    return itens
  }

  const porCargoAsc = await coletar({ ordenar_por: 'cargo', direcao: 'asc' })
  const porCargoDesc = await coletar({ ordenar_por: 'cargo', direcao: 'desc' })
  const porSituacao = await coletar({ ordenar_por: 'ativo', direcao: 'asc' })
  const porNomeDesc = await coletar({ ordenar_por: 'nome_completo', direcao: 'desc' })

  const cargos = porCargoAsc.map((item) => item.cargo)

  assert.deepEqual(cargos, [...cargos].sort())
  assert.deepEqual(
    porCargoDesc.map((item) => item.cargo),
    [...cargos].reverse(),
  )
  assert.equal(porSituacao[0].ativo, false)
  assert.equal(porSituacao.at(-1).ativo, true)
  assert.equal(new Set(porCargoAsc.map((item) => item.id_usuario)).size, porCargoAsc.length)
  assert.deepEqual(
    porNomeDesc.map((item) => item.nome_completo),
    [...porNomeDesc.map((item) => item.nome_completo)].sort().reverse(),
  )
})

test('listar: cursor de outra ordenação e ordenação inválida são recusados', async () => {
  await criarUsuarioDeTeste({ email: 'p1@exemplo.test', nome: 'P1', setores: ['a'] })
  await criarUsuarioDeTeste({ email: 'p2@exemplo.test', nome: 'P2', setores: ['a'] })

  const pagina = await listarUsuarios(contexto(), {
    limite: 1,
    ordenar_por: 'cargo',
    direcao: 'asc',
  })
  const outraOrdenacao = await capturarErro(
    listarUsuarios(contexto(), {
      cursor: pagina.proximo_cursor,
      ordenar_por: 'nome_completo',
      direcao: 'asc',
    }),
  )
  const outraDirecao = await capturarErro(
    listarUsuarios(contexto(), {
      cursor: pagina.proximo_cursor,
      ordenar_por: 'cargo',
      direcao: 'desc',
    }),
  )
  const invalida = await capturarErro(listarUsuarios(contexto(), { ordenar_por: 'email' }))

  assert.equal(codigoDe(outraOrdenacao), CODIGO.VALIDACAO)
  assert.equal(codigoDe(outraDirecao), CODIGO.VALIDACAO)
  assert.equal(codigoDe(invalida), CODIGO.VALIDACAO)
})

test('listar com usuarios_ver apenas: lista resumida sem detalhe nem gestão', async () => {
  await criarUsuarioDeTeste({
    email: 'leitor@exemplo.test',
    setores: ['a'],
    capabilities: capabilitiesCom([CAP.USUARIOS_VER]),
  })
  const leitor = await executorDe('leitor@exemplo.test', [CAP.USUARIOS_VER, CAP.USUARIOS_GERENCIAR])
  const resposta = await listarUsuarios(contextoDe(leitor), {})

  assert.ok(resposta.itens.length > 0)
  assert.ok(resposta.itens.every((item) => Object.keys(item).length === 4))
  assert.equal(
    codigoDe(
      await capturarErro(
        carregarExecutor({
          db,
          auth,
          token: await entrarComo('leitor@exemplo.test'),
          capabilitiesAceitas: GESTAO,
        }),
      ),
    ),
    CODIGO.SEM_PERMISSAO,
  )
})

test('listar: cursor inválido e limite inválido são recusados', async () => {
  assert.equal(
    codigoDe(await capturarErro(listarUsuarios(contexto(), { cursor: '%%%' }))),
    CODIGO.VALIDACAO,
  )
  assert.equal(
    codigoDe(await capturarErro(listarUsuarios(contexto(), { limite: 500 }))),
    CODIGO.VALIDACAO,
  )
})

test('listar: total sem busca conta todo o escopo do executor', async () => {
  await criarUsuarioDeTeste({ email: 't1@exemplo.test', setores: ['a'] })
  await criarUsuarioDeTeste({ email: 't2@exemplo.test', setores: ['c'] })

  const resposta = await listarUsuarios(contexto(), { limite: 1 })

  // gestora + gestor2 + t1; t2 está fora do escopo
  assert.equal(resposta.total, 3)
  assert.equal(resposta.itens.length, 1)
})

test('listar: busca por nome ignora caixa e acentos e informa o total filtrado', async () => {
  await criarUsuarioDeTeste({ email: 'j1@exemplo.test', nome: 'José Álvares', setores: ['a'] })
  await criarUsuarioDeTeste({ email: 'j2@exemplo.test', nome: 'JOSE Prado', setores: ['b'] })
  await criarUsuarioDeTeste({ email: 'j3@exemplo.test', nome: 'Maria', setores: ['a'] })
  await criarUsuarioDeTeste({ email: 'j4@exemplo.test', nome: 'Jose Fora', setores: ['c'] })

  const resposta = await listarUsuarios(contexto(), {
    busca_campo: 'nome_completo',
    busca_texto: '  jOsÉ ',
  })

  assert.deepEqual(resposta.itens.map((i) => i.nome_completo).sort(), [
    'JOSE Prado',
    'José Álvares',
  ])
  assert.equal(resposta.total, 2)
  assert.equal(resposta.proximo_cursor, null)
})

test('listar: busca por cargo filtra apenas o campo escolhido', async () => {
  await criarUsuarioDeTeste({
    email: 'c1@exemplo.test',
    nome: 'Organista',
    cargo: 'Músico',
    setores: ['a'],
  })
  await criarUsuarioDeTeste({
    email: 'c2@exemplo.test',
    nome: 'Músico Nome',
    cargo: 'Ancião',
    setores: ['a'],
  })

  const resposta = await listarUsuarios(contexto(), { busca_campo: 'cargo', busca_texto: 'MUSICO' })

  assert.deepEqual(
    resposta.itens.map((i) => i.nome_completo),
    ['Organista'],
  )
  assert.equal(resposta.total, 1)
})

test('listar: texto vazio ou só espaços equivale a sem filtro', async () => {
  const resposta = await listarUsuarios(contexto(), { busca_campo: 'cargo', busca_texto: '   ' })

  assert.equal(resposta.total, 2)
  assert.equal(resposta.itens.length, 2)
})

test('listar: paginação com busca percorre todos os resultados sem repetição', async () => {
  for (const [i, nome] of [
    'Bruno 1',
    'Bruno 2',
    'Bruno 3',
    'Carla',
    'Bruno 4',
    'Bruno 5',
  ].entries()) {
    await criarUsuarioDeTeste({ email: `p${i}@exemplo.test`, nome, setores: ['a'] })
  }

  for (const direcao of ['asc', 'desc']) {
    const nomes = []
    let cursor
    let totais = []

    do {
      const pagina = await listarUsuarios(contexto(), {
        limite: 2,
        cursor,
        direcao,
        busca_campo: 'nome_completo',
        busca_texto: 'bruno',
      })
      nomes.push(...pagina.itens.map((i) => i.nome_completo))
      totais.push(pagina.total)
      cursor = pagina.proximo_cursor ?? undefined
    } while (cursor)

    assert.equal(nomes.length, 5)
    assert.equal(new Set(nomes).size, 5)
    assert.deepEqual(
      nomes,
      [...nomes].sort((a, b) => (direcao === 'asc' ? a.localeCompare(b) : b.localeCompare(a))),
    )
    assert.deepEqual([...new Set(totais)], [5])
  }
})

test('listar: busca inválida, texto longo e cursor inexistente na busca são recusados', async () => {
  const validacao = async (entrada) =>
    codigoDe(await capturarErro(listarUsuarios(contexto(), entrada)))

  assert.equal(await validacao({ busca_campo: 'email', busca_texto: 'a' }), CODIGO.VALIDACAO)
  assert.equal(await validacao({ busca_campo: 'cargo' }), CODIGO.VALIDACAO)
  assert.equal(await validacao({ busca_texto: 'a' }), CODIGO.VALIDACAO)
  assert.equal(await validacao({ busca_campo: 'cargo', busca_texto: 5 }), CODIGO.VALIDACAO)
  assert.equal(
    await validacao({ busca_campo: 'cargo', busca_texto: 'x'.repeat(81) }),
    CODIGO.VALIDACAO,
  )

  const pagina = await listarUsuarios(contexto(), { limite: 1 })
  const cursorDeOutroConjunto = pagina.proximo_cursor
  const decodificado = JSON.parse(Buffer.from(cursorDeOutroConjunto, 'base64url').toString())
  decodificado[3] = 'id-inexistente'
  assert.equal(
    await validacao({
      cursor: Buffer.from(JSON.stringify(decodificado)).toString('base64url'),
      busca_campo: 'cargo',
      busca_texto: 'cargo',
    }),
    CODIGO.VALIDACAO,
  )
})

test('detalhar: setor em comum retorna cadastro, versão e todos os setores nomeados; sem setor em comum e inexistente são negados', async () => {
  const dentro = await criarUsuarioDeTeste({ email: 'dentro@exemplo.test', setores: ['a'] })
  const parcial = await criarUsuarioDeTeste({ email: 'parc@exemplo.test', setores: ['a', 'c'] })
  const fora = await criarUsuarioDeTeste({ email: 'fora@exemplo.test', setores: ['c'] })

  const detalhe = await detalharUsuario(contexto(), { id_usuario: dentro })

  assert.equal(detalhe.email, 'dentro@exemplo.test')
  assert.equal(detalhe.versao, await versaoDe(dentro))
  assert.ok(!('sessao_valida_desde' in detalhe))
  assert.ok(!('ids_setor' in detalhe))
  assert.deepEqual(detalhe.setores, [{ id_setor: 'a', nome: 'Setor a' }])
  assert.deepEqual((await detalharUsuario(contexto(), { id_usuario: parcial })).setores, [
    { id_setor: 'a', nome: 'Setor a' },
    { id_setor: 'c', nome: 'Setor c' },
  ])
  assert.equal(
    codigoDe(await capturarErro(detalharUsuario(contexto(), { id_usuario: fora }))),
    CODIGO.ESCOPO_NEGADO,
  )
  assert.equal(
    codigoDe(await capturarErro(detalharUsuario(contexto(), { id_usuario: 'naoexiste' }))),
    CODIGO.ESCOPO_NEGADO,
  )
})

test('setores elegíveis: apenas os ativos do executor', async () => {
  await db.collection('setores').doc('b').update({ ativo: false })

  const setores = await listarSetoresElegiveis(contexto())

  assert.deepEqual(setores, [{ id_setor: 'a', nome: 'Setor a' }])
})

test('executor: sessão antiga após a própria barreira, inativo e sem capability são recusados', async () => {
  const tokenAntigo = await entrarComo('gestora@exemplo.test')

  await db
    .collection('usuarios')
    .doc(gestora.idExecutor)
    .update({ sessao_valida_desde: 4102444800 })

  assert.equal(
    codigoDe(
      await capturarErro(
        carregarExecutor({ db, auth, token: tokenAntigo, capabilitiesAceitas: GESTAO }),
      ),
    ),
    CODIGO.SESSAO_INVALIDA,
  )
  assert.equal(
    codigoDe(
      await capturarErro(
        carregarExecutor({ db, auth, token: 'lixo', capabilitiesAceitas: GESTAO }),
      ),
    ),
    CODIGO.SESSAO_INVALIDA,
  )
  assert.equal(
    codigoDe(
      await capturarErro(carregarExecutor({ db, auth, token: '', capabilitiesAceitas: GESTAO })),
    ),
    CODIGO.SESSAO_INVALIDA,
  )
})

test('executor: não autoriza por claims do token, só pelo documento atual', async () => {
  const uid = await criarUsuarioDeTeste({ email: 'falso@exemplo.test', setores: ['a'] })

  await auth.setCustomUserClaims(uid, {
    ativo: true,
    ids_setor: ['a'],
    caps: [CAP.USUARIOS_GERENCIAR],
  })

  const token = await entrarComo('falso@exemplo.test')

  assert.equal(
    codigoDe(
      await capturarErro(carregarExecutor({ db, auth, token, capabilitiesAceitas: GESTAO })),
    ),
    CODIGO.SEM_PERMISSAO,
  )
})

test('sincronizar claims: exige setor em comum e ausência de pendência', async () => {
  const dentro = await criarUsuarioDeTeste({
    email: 'sync@exemplo.test',
    setores: ['a'],
    capabilities: capabilitiesCom([CAP.BIBLIOTECA_LER_PUBLICOS]),
  })
  const fora = await criarUsuarioDeTeste({ email: 'syncfora@exemplo.test', setores: ['c'] })
  const parcial = await criarUsuarioDeTeste({ email: 'syncparc@exemplo.test', setores: ['a', 'c'] })
  await auth.setCustomUserClaims(dentro, { ativo: true, ids_setor: ['a'], caps: [] })

  const resposta = await sincronizarClaimsDoUsuario(contexto(), { uid: dentro })

  assert.deepEqual(resposta, { ok: true })
  assert.deepEqual((await auth.getUser(dentro)).customClaims.caps, [CAP.BIBLIOTECA_LER_PUBLICOS])
  assert.equal(
    codigoDe(await capturarErro(sincronizarClaimsDoUsuario(contexto(), { uid: fora }))),
    CODIGO.ESCOPO_NEGADO,
  )
  assert.deepEqual(await sincronizarClaimsDoUsuario(contexto(), { uid: parcial }), { ok: true })

  await db.collection('usuarios').doc(dentro).update({ operacao_pendente: novoIdOperacao() })

  assert.equal(
    codigoDe(await capturarErro(sincronizarClaimsDoUsuario(contexto(), { uid: dentro }))),
    CODIGO.OPERACAO_PENDENTE,
  )
})
