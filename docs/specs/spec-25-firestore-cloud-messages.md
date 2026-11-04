# SPEC — FCM Web com Firebase Installation IDs (FIDs) + envio server-side via Cloud Functions

**Status:** **publicada em produção em 2026-11-03** e validada em desktop e Android (smoke após o deploy). Implementação e testes locais: unitários, regras via Docker e builds. No iOS o Web Push depende do PWA instalado na tela de início (§11.5) — validação no iPhone pendente. Pendências e riscos: §11.4 e §11.5. Roteiro de publicação: `docs/guias/guia-publicacao-v2.md`.  
**Projeto:** Secretaria Musical MVP (Vue/Vite + Firebase)  
**Baseline original:** 2026-10-26

> Spec orientada a execução por agente de IA; não substitui revisão humana, especialmente em segurança. Os guardrails reduzem riscos conhecidos, mas não permitem prometer ausência absoluta de falhas. O agente explicita riscos residuais e para diante de conflito de contrato ou falta de estratégia aprovada de idempotência.

## 0) Objetivo

Notificações FCM end-to-end na Secretaria Musical web: registrar FIDs no cliente, receber mensagens em primeiro e segundo plano, enviar push server-side por Cloud Functions a partir dos eventos aprovados (§6) e manter a regressão dos recursos existentes.

### 0.1) Decisões de planejamento (2026-10-30)

Prevalecem sobre qualquer redação anterior desta spec.

| Tema | Decisão | Motivo |
|---|---|---|
| Idempotência | Priorizar **não perder push**. Duplicata rara é aceita. Sem campo, coleção, outbox ou infraestrutura de deduplicação. A Function filtra as transições irrelevantes (§5) | Enviar ao FCM e gravar no Firestore não são atômicos; deduplicação durável exigiria contrato novo (§10) |
| Cancelamento | **Fora de escopo.** Reavaliar em spec própria | `solicitacoes` não guarda o autor da transição; status e auditoria são escritas separadas e não atômicas. Distinguir cancelamento por administrador do cancelamento pelo solicitante exigiria alterar contrato e fluxo |
| Runtime | **Node 22.23.3** em Functions (`engines`, `firebase.json`), Dockerfiles e emuladores | `firebase-admin` 14 exige Node >= 22 |
| Service Worker | **Arquivo estático** `public/firebase-messaging-sw.js` com a configuração pública fixa. Sem plugin nem geração no build | Menor impacto no build. O rewrite `**` → `/index.html` do Hosting só vale quando não existe arquivo; o guia de publicação confere o arquivo servido |

### 0.2) Baseline de versões e runtime

Fontes: `firebase.google.com/docs/cloud-messaging/web/get-started` (API `register`, `onRegistered`; não misturar FID com token) e os tipos publicados no npm de cada pacote, inspecionados em 2026-10-30.

| Item | Antes | Depois | Motivo |
|---|---|---|---|
| `firebase` (web) | 11.10.0 | `^13.1.0` | `register`, `onRegistered` e `onUnregistered` só existem em `@firebase/messaging` >= 0.13.0, que vem no `firebase` 13.x. As versões 11.x e 12.x trazem 0.12.x |
| `firebase-admin` | 12.7.0 | 14.5.0 | O campo `fid` não existe na 12.7.0. A 14.5.0 tem `fid` e `fids` e exige Node >= 22 |
| `firebase-functions` | 6.1.1 | 7.4.0 | A 6.1.1 declara peer `firebase-admin` até a 13, incompatível com a 14. É o único upgrade além do estritamente FID, aprovado por incompatibilidade comprovada |
| `@firebase/rules-unit-testing` | 4.0.1 | `^6.0.0` | A 4.0.1 pede `firebase` ^11; a 6.0.0 pede ^13 |
| Node (Functions, Dockerfiles) | 20 | 22.23.3 | Decisão do runtime (§0.1) |
| `firebase-tools` | 13.29.1 | 13.29.1 | `engines` cobre Node 22 e o CLI reconhece `nodejs22` |
| Script `test:rules` | `node --test ... tests/regras` | glob `'tests/regras/**/*.test.js'` | O Node 21+ não aceita diretório em `node --test`; o glob é o padrão de `test:unit` |

Pontos de atenção:
- A tabela de runtimes do `firebase-tools` 13.29.1 registra o descomissionamento do `nodejs20` em **2026-10-31** (`lib/deploy/functions/runtimes/supported/types.js`) e o do `nodejs22` em 2027-10-31. A produção ainda roda `syncClaimsFromUsuario` em `nodejs20`. Não foi verificado o que o Google faz com funções já publicadas depois da data.
- `@firebase/app` 0.16.x (dependência do `firebase` 13.x) declara Node >= 24.12. O npm só emite aviso (`EBADENGINE`); testes e builds rodaram em 22.23.3. Decisão pendente: aceitar, usar `overrides` ou subir o projeto para Node 24.
- As notas de breaking change de `firebase` 12 e 13 não foram lidas integralmente. Build e testes passam; o comportamento em browser real não foi testado.

### 0.3) Validação do upgrade (antes da feature)

Executada em 2026-10-30 em Node 22.23.3: testes unitários, regras via Docker, `eslint`, `build` e `build:prod` passaram. O resultado final, depois da feature, está em §11.3. Nenhuma dependência nova foi adicionada. `npm run format:check` já falhava em arquivos anteriores e não foi corrigido nesta entrega.

## 1) Decisões fixas

1. Usar o fluxo do Firebase baseado em FID: no Web SDK, `register`, `onRegistered`, `unregister` e `onUnregistered`; no Admin SDK, mensagens direcionadas a FID. Não implementar o fluxo de token de registro legado nem enviar por `token`/`tokens`.
2. Sem dependências novas. Só se atualizam dependências Firebase já existentes e apenas no necessário ao FID e ao runtime (§0.2). Qualquer upgrade fora desse escopo (`firebase-functions`, Firebase CLI ou outra biblioteca) exige evidência de incompatibilidade e aprovação humana.
3. O Admin SDK com FID exige Node >= 22. `engines`, runtime de deploy, `firebase.json`, Dockerfiles e emuladores usam Node 22.23.3.
4. Frontend modular: o código de `src/` não usa imports compat/namespaced. FCM é orquestrado por caso de uso e não é misturado à sessão/claims. Única exceção, confinada ao Service Worker estático (decisão 5): `importScripts` do SDK compat, porque um Service Worker sem bundler só carrega o SDK assim e o Firefox não suporta Service Worker em módulo (fontes consultadas em 2026-10-30: `firebase.google.com/docs/web/best-practices` e Mozilla Bugzilla 1360870).
5. Service Worker estático em `public/firebase-messaging-sw.js` (§0.1), copiado como está para `dist/` pelo Vite, sem etapa nova de build. A versão do SDK e a configuração pública do Firebase ficam escritas no arquivo e são conferidas por `tests/unit/serviceWorkerFcm.test.js` contra o `package-lock.json` e o `.env.prod`.
6. Cloud Functions são responsáveis pelo envio automático. Não disparar push por listener do cliente.
7. Notificações em primeiro plano usam componente próprio, distinto de `MensagemFeedback.vue`; não reutilizar o componente genérico de feedback para este caso.
8. O componente permite evolução futura de apresentação e ações, mas o primeiro escopo não inclui ações como baixar anexo nem um sistema genérico ou configurável de ações. A interação aprovada é abrir a solicitação correspondente.
9. Em segundo plano, o Service Worker exibe a notificação do browser com o mesmo conteúdo do componente de primeiro plano.
10. Administrador pode pertencer a vários setores por `ids_setor`, mas a interface opera com um setor ativo por vez. As notificações são do setor da solicitação: o push vai ao administrador elegível do setor mesmo que o setor ativo dele seja outro; o setor ativo nunca filtra nem suprime o push.
11. Ao abrir uma notificação como administrador, o app busca a solicitação e valida que o `id_setor` **do documento** pertence ao `ids_setor` do usuário, troca o setor ativo pelo mecanismo existente (`definirSetorAtivo`) e então abre os detalhes. O setor nunca vem do payload (o servidor nem o envia): a autorização depende só do documento e do contexto do usuário.
12. Sem caixa de entrada persistida no Firestore, preferências de notificação, topics, grupos ou DSL de templates.
13. Princípio para as decisões desta spec: soluções limpas, simples de manter e que permitam evolução futura; evitar overengineering, dependências novas e infraestrutura desnecessária.
14. Observabilidade por logs estruturados das Cloud Functions, sem coleção persistida de auditoria de envios e sem infraestrutura adicional. Os logs não expõem dados pessoais, FIDs nem conteúdo privado da solicitação (§5).
15. Não declarar "exactly once" nem ausência absoluta de duplicidade sem demonstrar como a deduplicação sobrevive a reinicializações, retries e falhas entre o envio externo e a gravação de estado. Se isso exigir campo, coleção ou infraestrutura não aprovada, parar e pedir decisão humana (§10).

Arquitetura existente a respeitar: Firebase inicializado em `src/servicos/firebase/index.js`; autenticação centralizada no repositório; casos de uso orquestram experiência e contexto operacional.

## 2) Escopo e comportamento do cliente

- Detecta suporte pelas APIs do browser e do FCM; não bloqueia login nem navegação.
- Pede a permissão do browser de forma não intrusiva (convite com clique, §11.2). Recusa, indisponibilidade ou erro de FCM não quebram o app.
- Registra a instalação e escuta `onRegistered`; persiste o FID e o timestamp no Firestore.
- Escuta `onUnregistered` e remove imediatamente o registro correspondente do usuário.
- Mensagens em primeiro plano são apresentadas pelo componente próprio; as de segundo plano, pelo Service Worker.
- Ao interagir com uma notificação, abre os detalhes da solicitação correspondente. Confirmado para solicitação criada e concluída; o mesmo padrão vale para as demais.
- Para administrador, se o setor da solicitação for diferente do setor ativo, verifica o setor no documento, confirma sua presença em `ids_setor`, troca o setor ativo e navega para os detalhes. Respeita os guards de autenticação e autorização e a proteção contra perda de formulário.
- O registro ocorre após autenticação e contexto operacional válidos, sem impedir o uso do produto.

### 2.1 Guardrails do ciclo de vida de registro

- O fluxo FCM inicia em um ponto estável e controlado, nunca em renderização de componente, watcher que dispare repetidamente, navegação de rota ou callback genérico de atualização de token.
- No máximo uma inicialização e um conjunto de listeners ativos por usuário e por instância da aplicação. Chamadas concorrentes de `register()` são protegidas por single-flight; os listeners são removidos ao sair ou trocar de usuário.
- Não se chama `register()` em loop, polling, clique de navegação ou mudança de rota.
- **Frequência esperada:** uma inicialização por usuário e por carga da página, após contexto válido; um `register()` por inicialização; uma escrita em `fcm_ids` por FID entregue por `onRegistered`. Callbacks repetidos do mesmo FID não escrevem de novo, e não há escrita periódica para "manter vivo".
- Retry de registro: no máximo 3 tentativas, espera exponencial de 1 s e 2 s com teto de 4 s, e nenhuma nova tentativa para erros permanentes (permissão, browser, Service Worker, chave VAPID). A gravação do FID não tem laço de retry: o próximo `onRegistered` ou a próxima carga tenta de novo.
- Os testes cobrem login repetido, refresh de token, remontagem, navegação, troca de usuário, logout e falha ou recusa do FCM, sem listeners duplicados nem escritas ilimitadas.

## 3) Contrato Firestore aprovado

Subcoleção `usuarios/{uid}/fcm_ids/{fid}`.

- Cada documento representa uma instalação; o ID do documento é o próprio FID. Um usuário pode ter vários FIDs, um por instalação ou navegador.
- Campo único: `data_atualizacao` (timestamp do servidor, atualizado a cada registro ou sincronização). Não duplicar o FID em campo, não persistir token legado e não acrescentar campos sem necessidade confirmada.
- O cliente cria, atualiza e remove apenas documentos da própria subcoleção, com campos estritos. Nunca há escrita no documento principal `usuarios/{uid}`.
- As regras exigem: FID de 1 a 128 caracteres `A-Za-z0-9_-`; `data_atualizacao` igual ao horário do servidor; usuário ativo para criar e atualizar; remoção sempre permitida ao dono; leitura negada ao cliente.
- Não há listener Firestore no cliente sobre essa coleção. A Function lê os registros no processamento do evento.

## 4) Service Worker

Arquivo estático `public/firebase-messaging-sw.js` (§0.1), servido na raiz do site. Recebe as mensagens em segundo plano (somente `data`, sem campo `notification`) e exibe a notificação com o título e o corpo enviados pelo servidor, usando a chave `evento:id_solicitacao` como `tag`. No clique, foca uma janela do app já aberta e envia a ela `postMessage` (`portal-musical:abrir-solicitacao`); sem janela aberta, abre `/?abrir_solicitacao={id}`. O destino e a troca de setor são decididos pela página, a partir do documento da solicitação (§1.11). O Hosting serve o arquivo com `Cache-Control: no-cache` (`firebase.json`).

Validação: `tests/unit/serviceWorkerFcm.test.js` executa o arquivo real numa sandbox do Node (mensagens, clique, versão do SDK, configuração, cabeçalho do Hosting) e, quando `dist/` existe, confere que o `npm run build` copiou o arquivo byte a byte. Não houve mudança na arquitetura de build.

## 5) Cloud Functions e segurança

- Triggers de `solicitacoes` (`notificarSolicitacaoCriada` e `notificarSolicitacaoAtualizada`) comparam `before` e `after` e processam só a criação inicial `em_aberto` e as transições da matriz (§6). Ignoram edições de conteúdo, `conclusao` antes de concluir, anexos, cancelamento e qualquer gravação técnica.
- **Destinatários:** administrador elegível = usuário ativo, com a capability `solicitacoes_agir_setor` e o setor do evento em `ids_setor`, independentemente do setor ativo da interface (§6). Usa o modelo vigente de capabilities, nunca campos legados.
- **Envio:** lê os documentos de `fcm_ids`, envia pelo alvo `fid` do Admin SDK (`sendEach`) e remove o documento quando o envio indica que o FID não está mais registrado (`messaging/installation-id-not-registered`). Remoção imediata, sem retenção, TTL ou job agendado. No cliente, `onUnregistered` também remove o documento.
- **Regras:** a escrita fica restrita à subcoleção do próprio UID, com formato mínimo validado (§3).
- **Sem escrita de volta:** a função não escreve em `solicitacoes`. A única escrita é remover o documento do FID inválido.
- **Sem varredura global:** só os administradores elegíveis do setor (ou o solicitante) e os FIDs desses destinatários. UIDs e FIDs são deduplicados antes do envio, e cada UID é consultado uma vez por invocação.
- **Limites** (constantes em `functions/notificacoes.js`): até 500 administradores por evento, até 20 FIDs por usuário (os mais recentes por `data_atualizacao`), lotes de 500 no envio e leitura de FIDs com concorrência 10. Atingir um limite registra `truncado: true` e o processamento continua, sem fila nem infraestrutura extra. São tetos de segurança: o piloto não chega perto deles (§11.6).
- **Configuração dos triggers:** `region: 'southamerica-east1'` (a do Firestore, verificada com `firebase firestore:databases:get`), `retry: true`, `timeoutSeconds: 120`, `maxInstances: 10` (limite de concorrência e de custo). A callable `syncClaimsFromUsuario` permanece em `us-central1`.
- **Logs:** um log agregado por evento (`notificacaoSolicitacao`), com tipo de evento, transição, identificador do evento da Function, identificador da solicitação, resultado (`enviado`, `ignorado` ou `falha`), contagens de destinatários, documentos lidos, envios bem-sucedidos e falhos, FIDs removidos, escritas, tentativas, código de erro sanitizado e duração. Nunca registra FIDs, tokens, nomes, e-mails, comentários, conclusões, payload completo nem documentos. Não há coleção de auditoria, métricas externas, alertas nem pipeline de logs.

### 5.1 Mapeamento do código real (resultado de 2026-10-30)

Fatos verificados no repositório antes da implementação, que sustentam as decisões de §0.1:

1. Os casos de uso gravam o status e a auditoria em chamadas separadas (`atualizarSolicitacao` e depois `registrarAuditoria`). Só `assumirComTransacao` usa transação, e a auditoria vem fora dela.
2. `solicitacoes` não tem campo de autor da transição; o autor só consta na subcoleção `auditoria`.
3. A autorização é por capabilities e por claims `ativo`, `ids_setor` e `caps`. Não há `nivel_acesso` nem `admin_global`.
4. Só existia a callable `syncClaimsFromUsuario` (`us-central1`); nenhum trigger.
5. A sessão observa `onIdTokenChanged` uma única vez, e o callback também dispara em refresh de token. Por isso o registro FCM não depende dele (§2.1).
6. Não havia FCM nem Service Worker no projeto, e o FCM não tem emulador.
7. As consultas de solicitações usam `getDoc` e `getDocs`; não há `onSnapshot` capaz de emitir push pelo cliente.

### 5.2 Guardrails de consumo Firestore e escala

- O custo cresce com os eventos relevantes e com os documentos dos destinatários, sem leitura contínua por push nem varredura global por evento.
- Para a solicitação criada, o fan-out vai só aos administradores elegíveis do setor e seus FIDs; nos demais eventos, só ao solicitante e seus FIDs.
- A leitura cresce no máximo linearmente com os destinatários e FIDs do evento, sem laço aninhado que repita leitura nem recursão de trigger. Os testes instrumentam esses contadores com escalas crescentes (§11.3). Não é benchmark de produção.
- Um evento de auditoria não gera push por si só. Qualquer trigger adicional precisa de escopo estreito, correlação explícita e teste contra duplicidade.
- A remoção de um FID inválido atinge só aquele documento: não atualiza a solicitação, não relança o fan-out e não entra em ciclo de limpeza.

### 5.3 Estratégia de idempotência, falhas e custo

Prioridade aprovada (§0.1): **não perder push**. Duplicata rara é aceita.

**Ponto de deduplicação durável:** nenhum. Não há campo, coleção ou outbox novo.
**Chave estável do evento:** `{evento}:{id_solicitacao}`, com `evento` em `criada`, `assumida`, `concluida`. Cada transição ocorre no máximo uma vez por solicitação: a criação é única; `em_aberto` → `em_andamento` exige `em_aberto` (transação em `assumirComTransacao` e regras); `em_andamento` → `concluida` exige `em_andamento`. A chave vai no payload (`evento` e `id_solicitacao`) e nos logs.

**Mitigação de duplicata sem estado durável:**
1. O Service Worker usa a chave como `tag`: uma duplicata substitui a notificação já exibida e não empilha outra.
2. O componente de primeiro plano ignora uma chave já exibida na sessão da página.
3. Dentro de uma invocação, só os envios com falha transitória são tentados de novo (até 2 tentativas extras, com espera de 0,5 s e 1 s).

**Comportamento por janela de falha:**

| Janela | O que acontece | Perda | Duplicata |
|---|---|---|---|
| J1: falha antes de qualquer envio (consulta de administradores ou FIDs) | A função lança erro e o runtime reentrega | Não | Não |
| J2: falha transitória persistente depois de envio parcial | A função lança erro e a reentrega reenvia a todos | Não | Sim, para quem já recebeu (colapsada pela `tag`) |
| J3: queda ou timeout depois do envio e antes da confirmação | A reentrega reenvia a todos | Não | Sim (colapsada pela `tag`) |
| J4: o Eventarc entrega o mesmo evento duas vezes (at-least-once) | O processamento roda duas vezes | Não | Sim (colapsada pela `tag`) |
| J5: evento com mais de 30 minutos | Descartado e registrado como `ignorado` | Sim, por decisão | Não |
| Erro permanente (`invalid-argument`, `authentication-error`, `third-party-auth-error`, `mismatched-credential`, payload inválido) | Registra `falha` e retorna sem lançar | Sim (não adianta repetir) | Não |
| `installation-id-not-registered` | Remove apenas o documento do FID e segue | Não conta como falha | Não |

**Retry:** `retry: true` nos dois triggers. Em 2ª geração o runtime reentrega por até 24 horas, com espera exponencial de 10 a 600 segundos (fonte: `firebase.google.com/docs/functions/retries`, consultada em 2026-10-30). A função descarta eventos com mais de 30 minutos (`IDADE_MAXIMA_EVENTO_MS`, comparando `event.time` com o relógio). A checagem ocorre no trigger, antes de qualquer outra operação, para que até uma exceção inesperada deixe de ser reentregue depois da janela. Resultado: cerca de 8 reentregas no pior caso, cada uma lendo no máximo os mesmos documentos. A função só lança erro para falha transitória (`server-unavailable`, `internal-error`, `message-rate-exceeded`, `device-message-rate-exceeded`, falha de leitura do Firestore); um código desconhecido também conta como transitório, para não perder push. Erros permanentes encerram sem retry.

**Recursão:** os triggers escutam `solicitacoes/{id}`. A auditoria (`solicitacoes/{id}/auditoria`) e a gravação de FID não alteram o documento pai e não acionam os triggers. O trigger de atualização só age em `em_aberto` → `em_andamento` e `em_andamento` → `concluida`.

**Estimativa de leituras e escritas** (A = administradores elegíveis, F = soma dos FIDs lidos, R = FIDs removidos):

| Evento | Consulta de destinatários | Docs de usuário | Docs de setor | Docs FID | Escritas |
|---|---|---|---|---|---|
| `criada` | 1 consulta em `usuarios` | A | 1 | F, com A consultas | R |
| `assumida` | nenhuma | 0 | 0 | F do solicitante, 1 consulta | R |
| `concluida` | nenhuma | 0 | 0 | F do solicitante, 1 consulta | R |

**Consulta de administradores:** `usuarios` com `ids_setor` `array-contains` o setor, `ativo == true` e `capabilities.solicitacoes_agir_setor == true`. O índice composto correspondente está em `firestore.indexes.json`.

## 6) Matriz de eventos e destinatários (aprovada em 2026-10-29)

| Evento | Condição | Destinatário | Ação |
|---|---|---|---|
| Solicitação criada | estado inicial `em_aberto` | Todos os administradores elegíveis do setor | Enviar push |
| Assumida | `em_aberto` → `em_andamento` | Solicitante | Enviar push |
| Concluída | `em_andamento` → `concluida` | Solicitante | Enviar push |
| Cancelada (qualquer autor) | — | — | Fora do escopo (§0.1) |
| Campo `conclusao` alterado antes da conclusão | status permanece `em_andamento` | — | Não enviar |

Administrador elegível: ver §5. Esta matriz trata de pushes FCM e não implementa o sininho ou caixa de entrada do backlog C1.

## 7) Apresentação, conteúdo e navegação das notificações (decisões P5/P6 de 2026-10-29)

### Apresentação e interação

- Componente próprio para notificações FCM, separado de `MensagemFeedback.vue`, com estrutura visual apropriada e passível de evolução.
- Sem sistema genérico de ações, slot ou DSL de ações, botão de download nem caixa de entrada; ações futuras dependem de decisão e escopo próprios.
- Tocar em qualquer notificação de solicitação abre os detalhes dela (confirmado para criada e concluída; estendido às demais para manter o comportamento uniforme).
- Reutiliza a rota e a tela de detalhe e os controles de autenticação e autorização existentes; não cria rota nem fluxo paralelo. A regra de setor está em §1.11.

### Conteúdo visível mínimo

| Evento | Conteúdo da notificação |
|---|---|
| Solicitação criada | Título "Nova solicitação"; setor; tipo de solicitação (com o ícone do tipo no componente) |
| Solicitação assumida | Título "Solicitação em andamento"; tipo/ícone; responsável; status "Em andamento" |
| Solicitação concluída | Título "Solicitação concluída"; tipo/ícone; responsável; status "Concluída" |

Os rótulos usam dados já existentes da solicitação; nenhum campo é acrescentado ao contrato Firestore para compor notificações.

### Payload

Mensagem **somente `data`** (sem campo `notification`), todos os valores em texto: `evento`, `id_solicitacao`, `tipo`, `titulo` e `corpo`, com as linhas do corpo separadas por `\n`. Título e corpo saem prontos do servidor, então primeiro e segundo plano exibem o mesmo conteúdo. O payload não leva `id_setor` nem texto livre da solicitação (descrição, conclusão, nomes do solicitante e do beneficiário). O `webpush` define `TTL` de 86400 s e `Urgency: high`.

## 9) Critérios de aceite e regressão

A spec só termina após o FCM, os guardrails de consumo e a regressão integral passarem. O resultado está em §11.3 e o que ainda falta, em §11.4.

### Automatizada

- `npm run test:unit`.
- Testes de Firestore e Storage Rules pelo fluxo Docker documentado.
- `npx eslint .`, checagem Prettier dos arquivos novos, `npm run build` e `npm run build:prod`.
- Testes novos para persistência e revogação de FID, regras da subcoleção, eventos, destinatários, idempotência, navegação e troca de setor via notificação, e limpeza de FIDs inválidos.
- Evento duplicado, concorrência e retry, falha parcial do fan-out e retomada após falha: o comportamento aprovado de não perder push (e de colapsar a duplicata) fica comprovado.
- Alterações sem transição aprovada (escrita técnica, edição de `conclusao` antes de concluir, eventos de auditoria) não geram push nem nova cadeia de processamento.
- Ausência de recursão: gravação de FID, remoção de FID inválido e qualquer escrita auxiliar não reprocessam `solicitacoes`.
- Ciclo de vida do cliente com login, refresh, navegação, remontagem e logout: uma inicialização, um conjunto de listeners e nenhuma escrita repetitiva.
- Leituras e escritas instrumentadas para escalas crescentes (crescimento linear, sem consulta global nem reentrada).
- Estrutura dos logs: sem FIDs, tokens, dados pessoais, conteúdo privado nem payload completo.
- Lockfiles sem dependências diretas novas e diff de dependências e runtime conferido.

### Manual de regressão do produto

Em emulador, registrando o resultado: login e logout e sessão; recuperação e troca obrigatória de senha; permissões, claims e navegação; Biblioteca (listagem, tipo, busca, acesso por setor e perfil, download e operações administrativas); Solicitações (criar, editar e cancelar pelo solicitante, fila do administrador, assumir, resposta e anexo, concluir e cancelar pelo administrador); regras de acesso do Firestore e do Storage; build e carregamento sem permissão FCM ou sem suporte do browser. O que depender de serviço real recebe um smoke test controlado em produção, sem alterar dados de usuários.

## 10) Stop conditions

Parar e pedir decisão humana se for necessário: adicionar dependência; atualizar `firebase-functions`, Firebase CLI ou outra biblioteca sem provar a necessidade e obter aprovação; abrir escrita em `usuarios/{uid}`; alterar o contrato de solicitações ou de auditoria; mudar a matriz de destinatários; introduzir caixa de entrada, topics, jobs ou infraestrutura extra; criar sistema genérico de ações; alterar a arquitetura de build do Service Worker de forma invasiva; introduzir campo, coleção ou outbox para deduplicação; ou se não for possível demonstrar uma estratégia de idempotência compatível com os limites do contrato e sem risco de reentrada. Parar também se o mapa do repositório revelar que as premissas desta spec não correspondem ao código.

Antes de qualquer novo upgrade de `firebase`, `firebase-admin`, `firebase-functions` ou do runtime, repetir a pré-validação: conferir versões declaradas e resolvidas nos `package.json` e lockfiles, os runtimes (`engines`, `firebase.json`, Dockerfiles, emuladores, comandos de deploy) e a compatibilidade na documentação oficial vigente, registrando data e fontes, e alinhar spec, guias e configuração antes de implementar.

## 11) Resultado da implementação (2026-10-30)

### 11.1 O que foi entregue

| Camada | Arquivos |
|---|---|
| Backend (núcleo puro, sem SDK) | `functions/notificacoes.js` |
| Backend (adaptadores Firestore e Admin) | `functions/notificacoesAdaptadores.js` |
| Triggers | `notificarSolicitacaoCriada` e `notificarSolicitacaoAtualizada` em `functions/index.js` |
| Regras e índice | subcoleção `usuarios/{uid}/fcm_ids/{fid}` em `firestore.rules`; índice composto de `usuarios` em `firestore.indexes.json` |
| Cliente: ciclo de vida (puro) | `src/servicos/casos_de_uso/notificacoesFcm.js` |
| Cliente: destino da notificação (puro) | `src/servicos/casos_de_uso/destinoNotificacao.js` |
| Cliente: adaptadores | `src/servicos/firebase/messaging.js`, `src/servicos/repositorios/repositorioFcm.js` |
| Cliente: interface | `src/composables/usarNotificacoesFcm.js`, `src/componentes/NotificacaoFcm.vue`, `src/componentes/AtivarNotificacoes.vue`, ligação em `App.vue`, `main.js`, `PaginaInicial.vue` e `usarSessao.js` (logout) |
| Service Worker | `public/firebase-messaging-sw.js`; cabeçalho `no-cache` em `firebase.json` |
| PWA (pré-requisito do Web Push no iOS) | `public/manifest.webmanifest` (`display: standalone`, `theme_color`/`background_color` `#2456c4`); ícones em `public/icons/` (192/512, 192/512 maskable, `apple-touch-icon` 180, favicons 32/16 e `favicon.svg`); `index.html` com `rel="manifest"`, `apple-touch-icon` e metatags `apple-mobile-web-app-*` |

### 11.2 Comportamento implementado no cliente

As regras de frequência e retry estão em §2.1. Além delas:

- O ciclo é dirigido por um único valor derivado em `App.vue`: o UID, quando há sessão com contexto válido e fora do primeiro acesso. O valor só muda em login, logout e troca de usuário; refresh de token, navegação e re-render não o alteram.
- A permissão do browser **não** é pedida automaticamente. Com a permissão `default`, a Início mostra um convite com o botão "Ativar notificações", e o pedido só ocorre no clique. Permissão negada ou browser sem suporte não afetam o app.
- Logout: remove o documento do FID e chama `unregister()` enquanto a sessão ainda é válida, limitado a 3 s, sem nunca impedir o logout.
- Primeiro plano: `NotificacaoFcm.vue` exibe a notificação; a duplicata do mesmo evento é ignorada na sessão da página.
- Abrir a notificação: busca a solicitação, decide a rota pelo documento (`solicitacao-detalhe` para o solicitante, `fila-detalhe` para o administrador cujo `ids_setor` contém o `id_setor` do documento), troca o setor ativo antes de navegar e restaura o setor anterior se a navegação for cancelada (guarda de formulário).
- Corrida de geração no registro (corrigido em 2026-11-03): se os listeners forem cancelados (encerramento ou troca de usuário) enquanto `register()` está em voo, o SDK rejeita com `messaging/invalid-on-registered-handler` porque o handler de `onRegistered` foi zerado. O ciclo detecta que a geração mudou e trata a falha como benigna — sem logar `registro_falhou` nem escalar para `FASE.ERRO`; a geração atual reinicializa e registra. Ocorria no primeiro acesso, pois concluir a troca obrigatória de senha reautentica e faz o UID derivado oscilar. Coberto por teste em `tests/unit/cicloFcm.test.js`.

### 11.3 Validação executada (Node 22.23.3)

| Verificação | Resultado |
|---|---|
| `npm run test:unit` | 208 testes, 0 falhas (inclui 52 do backend, 41 do ciclo de vida, 18 do destino e 18 do Service Worker) |
| Regras de Firestore e Storage via Docker (build e run em passos separados) | 162/162 (10 novos de `fcm_ids`) |
| `npx eslint .` | exit 0 |
| Prettier | aplicado nos arquivos novos e em `functions/index.js`. `npm run format:check` continua falhando em arquivos anteriores não tocados |
| `npm run build` e `npm run build:prod` | concluídos; `dist/firebase-messaging-sw.js` idêntico ao de `public/`; `firebase/messaging` em chunk carregado sob demanda (38 KB) |
| Dependências | nenhuma dependência nova; diff limitado ao upgrade aprovado (§0.2) |

Escala (`tests/unit/notificacoesFcm.test.js`): o evento `criada` com 3, 30 e 300 administradores lê exatamente `A + 1 + F` documentos, com 1 consulta de administradores e A consultas de FIDs, sem repetir consulta por UID e sem escrita. `assumida` e `concluida` leem só os FIDs do solicitante. Escritas = FIDs removidos.

### 11.4 Não validado (exige ambiente real ou ação humana)

1. **Envio real pelo FCM.** Não há emulador de FCM. O envio por `fid` com `sendEach` foi validado por tipos e por testes com portas falsas. Falta o smoke test em produção.
2. **Disparo dos triggers no emulador.** O emulador de Functions do `firebase-tools` 13.29.1 chama `functions.config()`, removido no `firebase-functions` 7, e mata a função ao ser invocada (firebase/firebase-tools#8925; corrigido no CLI ≥ 14). É um defeito **só do emulador** — o runtime de produção do Google não é afetado. Decisão de 2026-11-03: não subir o CLI agora (stop condition §10); o disparo dos triggers é coberto pelo smoke em produção (guia Parte D), junto do envio real.
3. **Deploy.** Funções em `nodejs22` e `southamerica-east1`, regras e índice composto não foram publicados.
4. **Smoke em produção.** Executado em 2026-11-03 após o deploy: notificações validadas em **desktop** e **Android** (primeiro/segundo plano/app fechado, clique abrindo o detalhe, troca de setor, assumir e concluir). No **iOS** depende do PWA instalado na tela de início (§11.5); o PWA mínimo foi adicionado e a validação no iPhone fica pendente.
5. **Regressão manual do produto (§9)** em emulador: executada em 2026-11-03, sem regressões.
6. **Pré-requisitos de console:** chave VAPID gerada e gravada em `VITE_FIREBASE_VAPID_KEY`; FCM Registration API habilitada e chave de API web restringida (2026-11-03).

### 11.5 Riscos residuais e decisões pendentes

- **Duplicata rara de push** (J2 a J4, §5.3): aceita por decisão e colapsada por `tag` e pela deduplicação no primeiro plano. Não há garantia de "exactly once".
- **Perda por decisão:** evento com mais de 30 minutos é descartado (J5) e erros permanentes não são repetidos.
- **Dispositivo compartilhado:** se o logout não conseguir remover o FID (rede fora, sessão expirada), o documento do usuário anterior permanece e o aparelho pode receber os avisos dele até o servidor receber `installation-id-not-registered`. Mitigado pela remoção no logout e pelo `unregister()`; não eliminado. Risco aceito.
- **Sessão expirada sem logout explícito:** a limpeza é só local, porque a sessão já não permite escrever.
- **FID em mais de um usuário:** o envio ocorre uma vez ao FID e a limpeza remove o documento de todos os donos.
- **Service Worker com SDK compat** (§1.4) e **versão do SDK escrita no arquivo:** ao subir `firebase` no `package-lock.json`, atualizar o arquivo; o teste falha se divergir.
- **Aviso de engines** do `@firebase/app` (§0.2).
- **iOS (Safari/Chrome):** o Web Push só funciona com o app **instalado como PWA** na tela de início (iOS/iPadOS 16.4+); numa aba comum o navegador não suporta push e o convite "Ativar notificações" nem aparece. Por isso o app traz um PWA mínimo (manifest `display: standalone`, `apple-touch-icon`, metatags `apple-mobile-web-app-*`); sem precache nem offline (fora de escopo). Validado em desktop e Android em 2026-11-03; no iOS depende de "Adicionar à Tela de Início" e abrir pelo ícone. Implementação e geração dos ícones: §12.
- **Revisão humana pendente** das decisões derivadas: `retry: true`, janela de 30 minutos, tetos de 500 administradores e 20 FIDs, índice composto em `usuarios`, convite "Ativar notificações" na Início e chamada do ciclo FCM no `logout`.

### 11.6 Custo do piloto e verificação de loops (2026-10-30)

**Loops no cliente.** Uma simulação com o Vue real, repetindo a sequência de `aplicarUsuarioAuth` em 50 refreshes de token, troca de setor, recriação do contexto, logout e novo login, disparou o ciclo 3 vezes (iniciar A, encerrar, iniciar B). `tests/unit/cicloFcm.test.js` confirma um `register()` e um conjunto de listeners mesmo com 10 chamadas repetidas de `iniciar`. Os loops no servidor estão cobertos em §5.3 (recursão) e pelo teste `as portas não oferecem escrita em solicitacoes`.

**Custo de um evento que falha para sempre:** cerca de 8 reentregas, cada uma lendo no máximo os mesmos documentos (teste `cada reentrega gasta, no máximo, as mesmas leituras`).

**Custo no piloto** (4 setores, 25 usuários). Cenário pessimista, medido com o núcleo real e contadores: 4 administradores por setor e 3 aparelhos por usuário. Os volumes de uso são premissas, não medições.

| Item | Valor medido ou calculado | Limite gratuito (Blaze) |
|---|---|---|
| Leituras de `criada` | 17 (4 administradores + 1 setor + 12 FIDs) | 50 mil por dia |
| Leituras de `assumida` e de `concluida` | 3 cada | 50 mil por dia |
| Leituras por solicitação (ciclo completo) | 23 | |
| 20 solicitações por dia | 460 leituras por dia (0,9%) e cerca de 4.200 invocações por mês (0,2%) | 2 milhões de invocações por mês |
| 100 solicitações por dia | 2.300 leituras por dia (4,6%) e cerca de 21.000 invocações por mês (1%) | |
| Cliente: 25 usuários com 10 cargas de página por dia | 250 escritas por dia (1,3%) e 250 leituras de regra por dia (0,5%) | 20 mil escritas e 50 mil leituras por dia |
| Cliente: 25 usuários com 50 cargas por dia | 1.250 escritas (6,3%) e 1.250 leituras de regra (2,5%) | |

Fontes dos limites: `firebase.google.com/pricing`, consultada em 2026-10-30. FCM é gratuito. Cada gravação em `fcm_ids` custa uma leitura de regra, porque `estaAtivo()` lê o documento do usuário. Não foi verificada a cobrança de Eventarc nem de Cloud Logging para esse volume.

## 12) PWA e ícones (pré-requisito do Web Push no iOS, 2026-11-03)

O Web Push no iOS/iPadOS (16.4+) só funciona com o app instalado como PWA na tela de início
(§11.5). Para isso foi adicionado um PWA mínimo — manifest, ícones e metatags — **sem** offline,
precache ou `vite-plugin-pwa` (fora de escopo; evolução futura).

### 12.1 Arquivos

- `public/manifest.webmanifest`: `name` "Secretaria Musical", `short_name` "Sec. Musical",
  `display: standalone`, `start_url`/`scope` `/`, `theme_color`/`background_color` `#2456c4`
  (token `--cor-primaria`), e os ícones (192, 512 e as versões `maskable`).
- `index.html`: `link rel="manifest"`, `apple-touch-icon`, favicons e metatags
  `apple-mobile-web-app-capable`/`-status-bar-style`/`-title`; `theme-color` `#2456c4`.
- `public/icons/`: ícones gerados (tabela abaixo).

Firebase Hosting serve `.webmanifest` e os ícones diretamente (o rewrite `**` → `/index.html`
só atua quando o arquivo não existe), sem configuração extra.

### 12.2 Ícones

| Arquivo | Tamanho | Uso | Observação |
|---|---|---|---|
| `icon-192.png`, `icon-512.png` | 192, 512 | PWA (`purpose: any`) | logo completo |
| `icon-192-maskable.png`, `icon-512-maskable.png` | 192, 512 | PWA (`purpose: maskable`) | símbolo a ~78% sobre o azul de fundo, com margem segura para o recorte do SO |
| `apple-touch-icon.png` | 180 | tela de início do iOS | PNG sem transparência |
| `favicon-32.png`, `favicon-16.png` | 32, 16 | aba do navegador | derivados do `favicon.svg` |
| `favicon.svg` | vetorial | favicon moderno | documento com colcheia, branco sobre `#2456c4`; símbolo simples, legível em 16px (o logo completo não lê nesse tamanho) e sem margem de corte (o favicon não sofre máscara do SO) |

### 12.3 Geração (reprodutível)

Ícone de origem do app: `repomix-out/logo2.png` (1254×1254; pasta aberta com documentos, clave
de sol e a sigla "CCB", branco sobre azul ~`#0D46B8`). O arquivo fica em `repomix-out/`, que é
ignorado pelo git; guardar a origem ao regenerar.

Processo (sem instalar nada no host; containers efêmeros `docker run --rm`):

1. Ícones PNG a partir do `logo2.png` com Pillow (Python): resize direto para 192/512/180/32/16;
   as versões `maskable` reduzem o símbolo a ~78% e preenchem a borda com a cor amostrada do
   canto do próprio logo, para a emenda ficar invisível.
2. `favicon.svg` desenhado à mão (documento + colcheia) e rasterizado para `favicon-16/32.png`
   com `librsvg2-bin` (`rsvg-convert`).
3. Ao final, as imagens Docker usadas são removidas; nada permanece no host.

O favicon é propositalmente distinto do ícone do app: nos tamanhos pequenos o logo completo
(documentos + clave + "CCB") fica ilegível, então o favicon usa só documento + colcheia.
