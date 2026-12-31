# AGENTS.md

Secretaria Musical: SPA Vue 3 + Firebase (Auth, Firestore, Storage, Cloud Functions, FCM), sem backend tradicional. Nomes de código, comentários e textos de UI em português.

Documentação detalhada: [docs/ia/index.md](docs/ia/index.md). Convenções: [CONTRIBUTING.md](CONTRIBUTING.md). Ordem de leitura e precedência de fontes (mestre → steering → spec → `docs/decisoes/status-execucao.md` → código): [README.md](README.md). Em conflito real entre documentos, pare e pergunte.

## Mapa

| Caminho                                                      | O que há                                                                                                            |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `src/app/`                                                   | Shell (`App.vue`), home, `main.js`                                                                                  |
| `src/modulos/`                                               | Telas por domínio: `autenticacao`, `biblioteca`, `solicitacoes`, `admin` (fila e formulário de arquivo), `usuarios` |
| `src/servicos/casos_de_uso/`                                 | Regra de negócio (lugar certo para mudar regra)                                                                     |
| `src/servicos/repositorios/`                                 | Firestore e callables                                                                                               |
| `src/servicos/infraestrutura_arquivos/`                      | Storage                                                                                                             |
| `src/composables/`                                           | Estado reativo (`usar*`)                                                                                            |
| `src/enums/`                                                 | Fontes únicas (capabilities, presets, claims, escopo, auditoria, analytics)                                         |
| `src/router/`                                                | Rotas (`meta.requerCapability`, `requerAlgumaCapability`) e guards                                                  |
| `src/componentes/`                                           | `Base*`, modais, ícones SVG locais e `tokens.css`                                                                   |
| `functions/`                                                 | Pacote isolado. **Não importa de `src/`**                                                                           |
| `functions/usuarios/`                                        | Gestão de usuários: núcleo puro + casos que usam o Admin SDK                                                        |
| `firestore.rules`, `storage.rules`, `firestore.indexes.json` | Segurança e índices                                                                                                 |
| `public/firebase-messaging-sw.js`                            | Service Worker estático de push                                                                                     |
| `tests/`                                                     | `unit`, `regras` (emuladores), `integracao` (emuladores)                                                            |
| `docs/`                                                      | `master`, `steering`, `specs` (01 a 28), `guias`, `decisoes`, `regressao`, `ia`                                     |
| `design-system/portalmusical/MASTER.md`                      | Design system. `tokens.css` vence em divergência                                                                    |

Entradas: `index.html` → `src/app/main.js`; `functions/index.js`; `src/router/index.js`.

## Regras que desviam do padrão

- **Camadas**: tela → caso de uso → repositório ou infra. Tela não chama o SDK do Firebase.
- **Autorização é só por capabilities**. Sem papéis, sem `nivel_acesso`, sem `admin_global`. `cargo` é rótulo. Capability ausente = negado. Nunca escreva string de capability fora de `src/enums/capabilities.js`.
- **Preset** (`src/enums/presets.js`) é cópia inicial. Não grave nem consulte o nome do preset para autorizar. Capability nova nasce desligada em todos os presets até ser aprovada.
- **A UI nunca é a barreira**. A barreira real são as Rules e as Functions.
- **Callables de usuários** autorizam pelo documento atual do executor, nunca por `caps` do token. Escopo por setor em comum fica só em `functions/usuarios/escopo.js`.
- **Operações sensíveis de usuário** passam por `executarOperacaoSensivel` (idempotência por `id_operacao` UUID, versão otimista, barreira `sessao_valida_desde`, último gestor). Não grave `usuarios` por fora desse fluxo.
- **Criar e editar usuário** é a tela `PaginaUsuarioForm.vue` (não há modal de usuário).
- **Conta nova** nasce com senha provisória fixa (`SENHA_PROVISORIA` em `functions/usuarios/criar.js`) e `primeiro_acesso`. Não replique essa constante em outro lugar.
- **Storage não lê capabilities do Firestore**: usa as claims `ativo`, `ids_setor`, `caps`, geradas por `extrairClaims` em `functions/claims.js`.
- **Visibilidade** de arquivo é `arquivo_privado` (boolean). Caminho no Storage: `biblioteca/{id_setor}/nivel_1|nivel_2/{id}.{ext}` (`nivel_2` = privado), via `bibliotecaCaminhos.js`.
- **Regras de upload** só em `regrasUpload.js` (biblioteca 2 MB, `metodos` 50 MB; solicitação PDF 2 MB). As Storage Rules só impõem o teto de 50 MB da biblioteca. Tipos e status só em `solicitacoes.js` e `biblioteca.js`.
- **FCM**: não chame `register()` em watcher de rota, render nem callback de token. O ciclo é dirigido por um único valor (UID) em `App.vue`. O trigger nunca grava em `solicitacoes`.
- **Modo emulador nunca toca produção**: sem chave real, sem gtag, Analytics ou FCM fora de `VITE_APP_MODE=producao`.
- **Estados de tela**: toda tela com dados trata carregando, erro e vazio. Recarga após ação é silenciosa (`carregandoInicial` só no primeiro carregamento).
- **Sem dependência nova** (UI, estado, ícones) sem confirmação. Ícones novos viram componente SVG em `componentes/icones/`.
- **UI**: leia o `MASTER.md` antes. Use `var(--token)` e componentes `Base*`. Token ou componente novo só com aprovação e atualiza `tokens.css` e `MASTER.md` juntos.

## Mudanças que exigem mais de um arquivo

- **Nova capability**: `src/enums/capabilities.js` e a cópia em `functions/claims.js` (idênticas), Rules (`temCap`), derivado `pode*` em `usarSessao.js`, `meta` da rota, seed, testes em `tests/unit/capabilities.test.js` e `tests/regras/`.
- **Mudou Rules, contrato de dado ou índice**: atualize Rules, testes e docs na mesma entrega.
- **Mudou `functions/`**: reconstrua a imagem dos emuladores (`docker compose up -d --build emuladores`). Só Rules e índices são montados por volume.
- **Novo evento de notificação**: matriz da Spec 25, `classificarEvento` e testes.

## Ambiente

- Roda no WSL com Docker. Emuladores em container; Vite no host.
- Testes de Rules e integração rodam em container: `docker build -f Dockerfile.rules-test -t portal-musical-rules-test .` e `docker run --rm portal-musical-rules-test`.
- `npm run lint` usa `--fix` e altera arquivos. Para só checar: `npx eslint .`.
- FCM não tem emulador. Bucket em modo emulador: `sec-musical-mvp.firebasestorage.app`.
- Dados do emulador persistem em volume Docker. Para recomeçar, remova o volume (`docs/guias/setup-local.md`).
- Seed: `npm run seed:emulador` (6 setores, usuários de preset).

## Custom Instructions

<!-- This section is for human and agent-maintained operational knowledge.
     Add repo-specific conventions, gotchas, and workflow rules here.
     This section is preserved exactly as-is when re-running codebase-summary. -->
