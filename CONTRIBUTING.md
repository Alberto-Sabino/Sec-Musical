# Como contribuir

Guia rápido para quem for mexer no código do Secretaria Musical. A ideia aqui é
economizar o seu tempo: reunir num lugar só as convenções que já estão espalhadas
pelo projeto, para você não precisar descobrir tudo lendo arquivo por arquivo.

Se algo neste guia divergir do código, o código manda — mas avise/atualize aqui.

O "porquê" das decisões de UX e de estilo está em `docs/decisoes/decisoes-ux.md`.

## Stack

- Vue 3 (`<script setup>`) + Vue Router.
- Vite para dev/build.
- Firebase (Auth, Firestore, Storage, Cloud Functions e FCM Web). Em desenvolvimento
  tudo roda contra os emuladores locais (Docker), exceto o FCM, que não tem emulador —
  ver `docs/guias/setup-local.md`.
- Node 22.23.3 (frontend, Functions e imagens Docker). Versões das dependências:
  `package.json` e `functions/package.json`.

Sem biblioteca de UI, sem gerenciador de estado externo, sem lib de ícones. Se
for tentado a adicionar uma dependência, pense duas vezes: quase tudo aqui foi
feito com o mínimo de dependências de propósito.

## Como rodar

```bash
npm install
cp .env.example .env.local        # só define o modo emulador; nenhuma chave é necessária
docker compose up -d emuladores   # sobe Auth/Firestore/Storage/Functions
npm run seed:emulador             # setores + usuários (com claims)
npm run seed:clonar-arquivos      # opcional: clona arquivos entre setores
npm run dev                       # app (fala com os emuladores)
```

Antes de abrir um PR:

```bash
npm run build        # tem que passar
npm run test:unit    # helpers puros, backend de notificações, ciclo FCM e Service Worker
npm run lint         # eslint --fix (altera arquivos; use `npx eslint .` só para checar)
npm run format       # prettier
```

Testes de regras (Firestore + Storage) e de integração (Auth + Firestore) rodam em container isolado:

```bash
docker build -f Dockerfile.rules-test -t portal-musical-rules-test .
docker run --rm portal-musical-rules-test
```

## Organização das pastas

```
src/
  app/            # shell (App.vue), home (PaginaInicial.vue), bootstrap
  componentes/    # componentes reutilizáveis (Base*, modais, barra, ícones/)
  composables/    # estado/lógica reutilizável (usar*)
  modulos/        # telas por domínio: autenticacao, biblioteca, solicitacoes, admin, usuarios
  enums/          # fontes únicas: capabilities, presets, claims, ações de auditoria
  router/         # rotas e guards
  servicos/       # camadas de dados e integração (ver abaixo)
public/           # arquivos estáticos servidos na raiz (robots.txt, firebase-messaging-sw.js)
functions/        # Cloud Functions (pacote isolado; não importa de src/); usuarios/ = gestão de usuários
scripts/          # seed do emulador e utilitários
tests/            # unit, regras e integracao
docs/regressao/   # cenários de regressão manual, um arquivo por módulo
```

## A regra mais importante: camadas

O fluxo de dados segue sempre a mesma direção. Respeite isso e o resto se encaixa.

```
tela (.vue)  ->  caso de uso  ->  repositório       ->  Firestore
                              ->  infraestrutura     ->  Storage
```

- **Tela** (`modulos/`, `app/`): só apresentação e interação. Não fala com o
  Firebase direto.
- **Caso de uso** (`servicos/casos_de_uso/`): regra de negócio e orquestração.
  É aqui que ficam validações, transições de status, montagem de caminhos, etc.
- **Repositório** (`servicos/repositorios/`): as queries e escritas do Firestore.
- **Infraestrutura** (`servicos/infraestrutura_arquivos/`): upload/download/remoção
  no Storage.

Se precisar mudar uma regra de negócio, o lugar é o caso de uso — não a tela.

## Fontes únicas de verdade

Antes de criar uma constante ou repetir um valor, veja se já não existe:

- **Autorização (capabilities)**: `enums/capabilities.js` (`CAP`,
  `TODAS_CAPABILITIES`, `temCapability`, `capabilitiesParaLista`). É a **única**
  base de autorização por perfil. Nunca hardcode string de capability fora daqui.
- **Nomes de claims**: `enums/claims.js` (`CLAIM`: `ativo`, `ids_setor`, `caps`).
- **Presets de capabilities** (Spec 26): `enums/presets.js` (`PRESET`, `PRESETS`,
  `capabilitiesDoPreset`, `capabilitiesPersonalizadas`). Preset é só uma cópia inicial:
  nunca persista nem consulte o nome do preset para autorizar.
- **Setor ativo** (Spec 26): `servicos/casos_de_uso/setorAtivo.js` (alternância por
  vínculo, não por capability); `composables/usarSessao.js` só consome essas regras.
- **Tipos e status**: `servicos/casos_de_uso/solicitacoes.js`
  (`STATUS`, `STATUS_ROTULOS`, `TIPOS_SOLICITACAO`) e
  `servicos/casos_de_uso/biblioteca.js` (`TIPOS_ARQUIVO`, `ARQUIVO_PRIVADO_OPCOES`,
  `rotuloArquivoPrivado`). Nunca faça array/enum paralelo.
- **Escopo e visibilidade do arquivo**: `enums/escopoArquivos.js` (`ESCOPO_ARQUIVO`,
  `podeGerenciarArquivo`). Visibilidade é `arquivo_privado` (boolean): `false` =
  público, `true` = privado. Não existe mais `nivel_acesso`.
- **Ações de auditoria**: `enums/acoesAuditoria.js` (`ACAO_AUDITORIA`,
  `rotuloAcaoAuditoria`).
- **Regras de upload** (formatos, limites, exceção de Métodos): só em
  `servicos/casos_de_uso/regrasUpload.js`.
- **Navegação por módulos** (destino de cada módulo, mapa rota → módulo ativo,
  quais rotas são "iniciais"): `composables/usarNavegacaoModulos.js`.
- **Design system** (cores, espaçamentos, tipografia, foco visível, utilitários):
  `componentes/tokens.css`.
- **Caminho do arquivo no Storage** (`id_nuvem`): montado em
  `servicos/casos_de_uso/bibliotecaCaminhos.js`. Formato oficial:
  `biblioteca/{id_setor}/nivel_1|nivel_2/{id_arquivo}.{extensao}`
  (`nivel_2` quando `arquivo_privado === true`).

## Padrões de código

- **Autoexplicativo**: nomes claros, funções curtas, bem indentado. Comentário só para o porquê não óbvio; nada que repita o que o código já diz.
- **Sem overengineering (YAGNI)**: nada de abstração, opção ou camada sem uso real hoje.
- **Escopo e autorização no servidor** ficam em um único ponto: `functions/usuarios/escopo.js`. A UI nunca é a barreira; esconder botão não protege nada.
- **Estados de tela**: toda tela com dados trata carregando, erro e vazio. Quando a sessão termina, a tela sai da rota (login); nunca fica em branco.
- **Callables no cliente** levam timeout explícito (`TEMPO_LIMITE_MS` em `repositorioUsuarios.js`).
- **Modo emulador nunca toca produção**: nenhuma chave real em desenvolvimento (valores fixos `emulador-local`) e nenhum gtag, FCM ou Analytics fora de `VITE_APP_MODE=producao`.
- **Regressão manual**: novo cenário vai para `docs/regressao/` (arquivo do módulo, identificador estável, resultado).

## Gestão de usuários (Specs 27 e 28)

- `functions/usuarios/`: núcleo puro (escopo, barreira, validação, gestores) separado dos casos de uso que falam com o Admin SDK.
- Autorização das callables: só pelo documento atual do executor; nunca por `caps` do token.
- Escopo: alvo com ao menos um setor em comum com o executor; `ids_setor` de usuário existente não é editável.
- Testes: `tests/unit` (núcleo puro), `tests/regras` (Rules) e `tests/integracao` (Auth e Firestore reais nos emuladores). Tudo roda no Docker:

```bash
docker build -f Dockerfile.rules-test -t portal-musical-rules-test .
docker run --rm portal-musical-rules-test
```

## Convenções que já estão no código

Coisas que você vai encontrar e é bom seguir para manter a consistência:

- **Idioma**: nomes de variáveis, funções e componentes em português, alinhados
  ao domínio (ex.: `solicitacao`, `carregar`, `nomeSetorAtivo`).
- **Carregamento vs. recarga**: telas com dados usam `carregandoInicial` para o
  spinner de tela cheia (só no primeiro carregamento). Recarregar após uma ação
  (salvar, anexar, remover) é silencioso: reatribui os dados e deixa o Vue
  atualizar no lugar, sem trocar a tela nem pular pro topo. O "processando" fica
  no próprio botão (`:carregando`).
- **Linhas de ação (botões)**: use a classe utilitária `.acoes-responsivas`
  (definida em `tokens.css`). Mobile empilha em largura total; desktop fica lado
  a lado com a ação destrutiva à direita.
- **Botões**: um CTA primário por contexto; apoio é secundário; ação destrutiva
  usa `destrutivo` (ou `destrutivo-sutil` em listas, para pesar menos). Quando o
  botão só muda de estilo conforme o estado, um único `<BaseBotao>` com
  `:variante` basta; quando muda o texto/intenção, prefira dois botões com
  `v-if/v-else` (fica mais legível que empilhar ternários).
- **Voltar**: a navegação de retorno é o `← Voltar` do cabeçalho (aparece só em
  telas internas). Não coloque botão "Voltar" redundante no rodapé de formulário.
- **Modais**: use o composable `usarModalAcessivel` (Esc fecha, foco preso
  enquanto aberta, foco devolve ao abrir). Confirmação destrutiva cita o nome do
  item afetado.
- **Rótulo acessível**: cards clicáveis levam `aria-label` descritivo quando a
  leitura do conteúdo puder ficar ambígua.
- **Ícones**: são SVGs locais em `componentes/icones/` (copiados do Lucide). Não
  instale biblioteca de ícones. Para um ícone novo, crie um componente no mesmo
  padrão dos existentes.

## Firebase: o que dá mais trabalho

É a parte que exige mais cuidado. Um resumo para não tropeçar:

- **Regras de segurança** (`firestore.rules`, `storage.rules`) impõem o isolamento
  por setor/perfil e as transições de status válidas. Mudou regra? Rode os testes
  de regras (comando acima) antes de confiar.
- **Autorização por capabilities (Spec 23).** O Firestore autoriza lendo o mapa
  `usuarios/{uid}.capabilities`. O Storage **não lê o Firestore**, então autoriza
  por Custom Claims no token: `ativo`, `ids_setor` e `caps` (lista de capabilities),
  gravados pelas callables `usuarios*` (`sincronizarConta` em
  `functions/usuarios/operacaoSensivel.js`) e injetados pelo seeder no emulador. Não há mais `nivel_acesso`/`admin_global`. Capability ausente =
  negado (fail-closed).
- **Notificações push (Spec 25).** O envio é feito só por Cloud Functions
  (`functions/notificacoes.js` é puro e testável; `index.js` liga os triggers). No
  cliente, o ciclo de registro é um módulo puro com portas injetadas
  (`servicos/casos_de_uso/notificacoesFcm.js`), e `App.vue` o dirige por um único valor
  derivado (o UID). Não chame `register()` em watchers de rota, em render ou no
  callback de token. O Service Worker (`public/firebase-messaging-sw.js`) é estático:
  a versão do SDK e a configuração ficam nele, e o teste unitário garante que batem
  com `package-lock.json` e `.env.prod`. Ao criar um novo evento notificável, atualize
  a matriz da Spec 25, `classificarEvento` e os testes; nunca grave em `solicitacoes` a
  partir do trigger.
- **Bucket**: em modo emulador o app usa o bucket fixo
  `sec-musical-mvp.firebasestorage.app`, o mesmo do `seed:clonar-arquivos`. Se
  divergirem, o arquivo vai para um bucket que o app não consulta (404 no
  download/remoção).
- **Mudou `functions/`? Reconstrua a imagem dos emuladores**
  (`docker compose up -d --build emuladores`): as functions são copiadas para a imagem
  (`Dockerfile.emuladores`); só regras e índices são montados por volume. A imagem usa
  `firebase-tools` 16.0.1 e JRE 25; a de testes (`Dockerfile.rules-test`) usa o
  `firebase-tools` do `package.json`.
- **Emulador é persistente**: os dados ficam num volume Docker (exporta ao
  derrubar, importa ao subir). Para começar limpo, remova o volume — ver
  `docs/guias/setup-local.md`.
- **Publicação.** Storage e a callable de claims já estão em produção; as funções de
  notificação e as callables `usuarios*` ainda não. Estado: `docs/decisoes/status-execucao.md`. Ordem de
  publicação das callables de usuários: `docs/guias/gestao-usuarios-operacao.md`.

## Como evoluir (autorização e novos recursos)

A autorização é 100% baseada em **capabilities** (Spec 22/23). Isso torna a maior
parte da evolução declarativa. Regras práticas:

### Adicionar uma nova capability (permissão)

Capability é a unidade de autorização. Para introduzir uma:

1. Declare a chave em `enums/capabilities.js` (`CAP`) — fonte única; sem magic
   strings fora daqui.
2. Reflita a chave na **cópia espelhada** da Cloud Function
   (`functions/claims.js`): `functions/` é um pacote de deploy isolado e **não
   importa de `src/`**, então a lista de capabilities oficiais é mantida nas duas.
   Mantenha-as idênticas.
3. Aplique o gate nas regras onde fizer sentido:
   - Firestore: `temCap('<cap>')` em `firestore.rules`.
   - Storage: `temCap('<cap>')` em `storage.rules` (lê a claim `caps`).
4. Exponha um derivado em `composables/usarSessao.js` (`pode*`) para gating de UI
   (defesa em profundidade — a barreira real são as regras).
5. Proteja rotas com `meta.requerCapability` em `router/index.js` (o guard já lê).
6. Preencha a capability no seed (`scripts/seed-emulador.mjs`) e, em produção, no
   mapa `capabilities` do documento `usuarios/{uid}` + ressincronizar claims.
7. Cubra com teste: unit em `tests/unit/capabilities.test.js` e cenários de regra
   em `tests/regras/`.

> Capability ausente = **negado**. Nunca dependa só do gate de UI; a regra é quem
> protege.

### Mudar o que um perfil pode fazer

Não crie "papéis" no código. Ajuste o mapa `capabilities` do usuário (no seed e no
documento). O perfil (`cargo`) é só rótulo de exibição e **não autoriza nada**.

### Visibilidade de arquivo

Use `arquivo_privado` (boolean). `false` = público (`biblioteca_ler_publicos`,
caminho `nivel_1`); `true` = privado (`biblioteca_ler_privados`, caminho `nivel_2`).
Não reintroduza `nivel_acesso`.

### Onde cada mudança "dói"

- **Baixo esforço**: nova tela/listagem (padrão tela → caso de uso → repositório);
  nova capability puramente de UI.
- **Médio / cuidado**: mudar a matriz de capabilities (ela vive em 3 formas —
  `src/enums` JS, `functions/claims.js` JS e as regras CEL — por limite do
  Firebase; alinhe as três). Qualquer mudança de contrato de dados ou de regra de
  segurança exige atualizar **rules + testes + docs na mesma entrega**.
- **Fora do escopo atual**: edição de setores de usuário existente; hierarquia
  Administração/Regional e novos perfis (Ancião/Regional).

### Antes de adicionar dependência

Pense duas vezes. O projeto é propositalmente enxuto (sem lib de UI, estado ou
ícones). Dependência nova relevante é decisão que pede confirmação (ver README).

## Ao terminar

- `npm run build` passando, `lint` e `format` aplicados.
- Se mexeu em regra/dado, os testes de regras passando.
- Se mexeu em `functions/`, a imagem dos emuladores reconstruída e os testes de integração passando.
- Se criou um cenário de regressão manual, registrado em `docs/regressao/`.
- Textos de interface: curtos e claros (mobile-first). Marcações
  `// TODO: revisar mensagem` sinalizam copy provisória — sinta-se livre para
  fechar o texto e remover a marcação.

## Histórico de versões:

- Master: manter o código em produção - iniciou somente com as funcionalidades base mas sem aprimoramento de UI.
- feature/v0.1.0: CTA, UX, aprimoramento visual (ícones, navigation, reset/update de senha) + rules, indexes e hosting.
- feature/v0.2.0: Google Analytics, eventos de negócio.
- feature/v0.3.0: Spec 19 — UI Motion (animações leves e padronizadas).
- feature/v0.4.0: Spec 20 (primeiro acesso: troca obrigatória de senha) + Spec 21 (auditoria `anexo_visualizado`).
- feature/v0.5.0: Spec 22 (capabilities + claim `caps[]`, migração compatível) + Spec 23 (hard cut: remoção de `nivel_acesso`/`admin_global`; `cargo` + `arquivo_privado`; autorização 100% por capabilities/caps).
