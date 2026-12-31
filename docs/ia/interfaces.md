# Interfaces e pontos de integração

## Rotas do app

Nomes de rota são estáveis: `usarNavegacaoModulos` e os guards dependem deles. Evite renomear.

| Rota | Nome | Exigência |
| --- | --- | --- |
| `/login`, `/esqueci-senha`, `/redefinir-senha` | `login`, `esqueci-senha`, `redefinir-senha` | Pública |
| `/alterar-senha`, `/perfil` | `alterar-senha`, `perfil` | Login (únicas liberadas no primeiro acesso) |
| `/` | `inicio` | Login |
| `/biblioteca`, `/biblioteca/tipo/:tipo`, `/biblioteca/busca` | `biblioteca`, `biblioteca-tipo`, `biblioteca-busca` | Login |
| `/biblioteca/novo`, `/biblioteca/:id/editar` | `arquivo-novo`, `arquivo-editar` | `biblioteca_gerenciar_setor` |
| `/solicitacoes`, `/solicitacoes/:id`, `/solicitacoes/:id/editar` | `minhas-solicitacoes`, `solicitacao-detalhe`, `solicitacao-editar` | `solicitacoes_ver_proprias` |
| `/solicitacoes/nova` | `solicitacao-nova` | `solicitacoes_criar` |
| `/fila`, `/fila/:id` | `fila-solicitacoes`, `fila-detalhe` | `solicitacoes_ver_setor` |
| `/usuarios` | `usuarios` | `usuarios_ver` OU `usuarios_gerenciar` |
| `/usuarios/novo`, `/usuarios/:id/editar` | `usuario-novo`, `usuario-editar` | `usuarios_gerenciar` |

## Cloud Functions

Callables exigem `Authorization: Bearer <ID token>` (extraído do cabeçalho em `extrairToken`). O handler verifica o token com revogação (`verifyIdToken(token, true)`).

| Função | Capability aceita | Observação |
| --- | --- | --- |
| `usuariosListar` | `usuarios_ver` ou `usuarios_gerenciar` | `limite` (padrão 25, máx. 50), `cursor`, `ordenar_por` (`nome_completo`, `cargo`, `ativo`), `direcao`, `busca_campo` (`nome_completo` ou `cargo`) e `busca_texto` (até 80 caracteres). Devolve só `id_usuario`, `nome_completo`, `cargo`, `ativo` |
| `usuariosSetoresElegiveis` | `usuarios_gerenciar` | Setores que o executor pode atribuir |
| `usuariosDetalhar` | `usuarios_gerenciar` | Devolve `setores` com nome |
| `usuariosCriar` | `usuarios_gerenciar` | Operação sensível, idempotente por `id_operacao`. Conta nasce desabilitada com senha provisória fixa |
| `usuariosEditar` | `usuarios_gerenciar` | Campos de cadastro (nome, celular, comum, cargo) sem `id_operacao`. `email` e `capabilities` exigem `id_operacao`. `ids_setor` é recusado. Sempre com `versao` |
| `usuariosAlterarStatus` | `usuarios_gerenciar` | Ativar e desativar. Exige `id_operacao`, `versao` e `ativo` boolean |
| `usuariosOperacao` | `usuarios_gerenciar` | Consulta o estado de uma operação. Com `retomar: true`, tenta concluí-la |
| `notificarSolicitacaoCriada`, `notificarSolicitacaoAtualizada` | Trigger Firestore | `solicitacoes/{idSolicitacao}`, `retry: true`, `maxInstances: 10` |

Código de erro de domínio → `HttpsError`:

| Código (`CODIGO`) | HTTPS |
| --- | --- |
| `sessao-invalida` | `unauthenticated` |
| `sem-permissao`, `escopo-negado`, `auto-protecao` | `permission-denied` |
| `validacao` | `invalid-argument` |
| `email-em-uso` | `already-exists` |
| `resultado-incerto` | `unavailable` |
| demais (`conflito-versao`, `conflito-idempotencia`, `ultimo-gestor`, `operacao-pendente`, `requer-intervencao-manual`, `governanca-nao-inicializada`, `nao-encontrado`) | `failed-precondition` |
| erro inesperado | `internal` (`erro-interno`) |

O cliente chama as callables com timeout explícito (`TEMPO_LIMITE_MS` em `repositorioUsuarios.js`).

## Firestore Rules (`firestore.rules`)

| Coleção | Cliente |
| --- | --- |
| `usuarios/{uid}` | Lê só o próprio (com sessão válida). Única escrita: `primeiro_acesso` de `true` para `false` |
| `usuarios/{uid}/fcm_ids/{fid}` | Dono cria, atualiza (usuário ativo) e remove. Sem leitura. Campo único `data_atualizacao == request.time` |
| `usuarios/{uid}/auditoria`, `governanca`, `usuarios_operacoes` | Negado ao cliente (só Admin SDK) |
| `setores/{id}` | Lê quem é ativo e pertence ao setor. Sem escrita |
| `arquivos/{id}` | Leitura por `biblioteca_ler_publicos` ou `_privados` + (global ou do setor). Escrita por `biblioteca_gerenciar_setor` (no setor) ou `_global` |
| `arquivos/{id}/auditoria` | Só quem gerencia o arquivo. Append-only |
| `solicitacoes/{id}` | Criação com estado inicial fixo. Transições validadas (ver [workflows.md](workflows.md)). Sem exclusão |
| `solicitacoes/{id}/auditoria` | Leitura pelo solicitante ou `ver_setor`. Criação pelo dono ou `agir_setor`. Append-only |

Índices compostos: `firestore.indexes.json` (`arquivos`, `solicitacoes`, `usuarios`). Query nova com filtro e ordenação normalmente exige índice novo.

## Storage Rules (`storage.rules`)

| Caminho | Leitura | Escrita |
| --- | --- | --- |
| `biblioteca/{idSetor}/{nivel}/{arquivo}` | Pertence ao setor + `ler_publicos` (`nivel_1`) ou `ler_privados` (`nivel_2`) | `biblioteca_gerenciar_setor` no setor. PDF, XLSX ou DOCX. Extensão coerente. Teto de 50 MB (o cliente limita a 2 MB, exceto `metodos`) |
| `biblioteca_global/{nivel}/{arquivo}` | Mesmas capabilities de leitura, sem setor | `biblioteca_gerenciar_global`. Mesmos limites |
| `solicitacoes/{idSetor}/{idSolicitante}/{idSolicitacao}/{arquivo}` | Só o solicitante | `solicitacoes_agir_setor` no setor. PDF até 2 MB |
| Demais caminhos | Negado | Negado |

As Rules do Storage não distinguem o tipo `metodos`: o limite de 2 MB para os demais tipos é só do cliente (`regrasUpload.js`). `nivel` só aceita `nivel_1` (público) e `nivel_2` (privado).

## Notificações push (FCM)

```mermaid
sequenceDiagram
    participant App as App (usarNotificacoesFcm)
    participant FS as Firestore
    participant CF as Trigger de solicitacoes
    participant FCM as FCM
    participant SW as Service Worker
    App->>FS: grava usuarios/uid/fcm_ids/fid
    FS->>CF: solicitação criada ou atualizada
    CF->>FS: lê FIDs dos destinatários (Admin SDK)
    CF->>FCM: envia em lotes
    FCM->>SW: mensagem em segundo plano
    SW->>App: clique abre a solicitação (destinoNotificacao)
```

O Service Worker é estático. A versão do SDK e a configuração ficam nele, e um teste unitário confere com `package-lock.json` e `.env.prod`.

## Variáveis de ambiente

`VITE_APP_MODE` (`emulador` ou `producao`). Em produção, as chaves `VITE_FIREBASE_*` vêm de `.env.prod` (não versionado). `EMULATOR_HOST` é usado por `seed-emulador.mjs`.

## Analytics

`dispararEvento` só atua em produção. Eventos e telas: `src/enums/eventosAnalytics.js`. Evento de tela é disparado no `afterEach` do router com `{ tela, origem, destino }`.
