# Guia de publicação v2 — Spec 25 (notificações FCM) e upgrade de base

Roteiro para a próxima sessão. Ordem: **A** regressão local (você conduz), **B** preparar o
console, **C** publicar, **D** testar em produção, **E** monitorar, **F** reverter se preciso.
Não publique antes de fechar a Parte A e as decisões da seção 1.

> Este guia substitui a seção B.3.1 do `guia-publicacao-piloto.md`. O que a Spec 25 entregou e
> os riscos estão em `docs/specs/spec-25-firestore-cloud-messages.md` §11.
> Use sempre `npx firebase ...`: é o CLI do projeto (13.29.1). Um `firebase` global pode ter outra versão.

---

## 0. Situação de partida (verificada em 2026-10-30)

| Item | Estado |
|---|---|
| Funções em produção | só `syncClaimsFromUsuario` (v2, callable, `us-central1`, **`nodejs20`**) |
| Índices em produção | 11 índices, nenhum de `usuarios` |
| Firestore | `southamerica-east1` |
| Código com a Spec 25 | **sem commit** no repositório local |
| Hosting | `sec-musical-mvp.web.app` e `sec-musical-mvp.firebaseapp.com` |

**Urgência:** a tabela interna do `firebase-tools` 13.29.1 registra o descomissionamento do
`nodejs20` em **2026-10-31** (os docs antigos do repositório diziam 2026-10-30). O deploy de
Functions deste guia migra `syncClaimsFromUsuario` para `nodejs22`. Não verifiquei o que o
Google faz com funções já publicadas depois da data.

---

## 1. Antes de começar

### 1.1 Decisões que devem estar fechadas

| # | Decisão | Estado |
|---|---|---|
| 1 | Aviso de engines: `@firebase/app` 0.16.x declara Node >= 24.12; tudo rodou em 22.23.3. **Aceitar o aviso**, sem `overrides` nem upgrade para Node 24 (decisão de 2026-11-03: não fazer upgrades desnecessários) | [x] confirmado em 2026-11-03 |
| 2 | Chave VAPID: chave própria gerada e gravada em `VITE_FIREBASE_VAPID_KEY` no `.env.prod` (2026-11-03) | [x] confirmado em 2026-11-03 |
| 3 | Service Worker com SDK compat via `importScripts` (Firefox não suporta Service Worker em módulo) | [x] confirmado em 2026-11-03 |
| 4 | `retry: true`, descarte de evento com mais de 30 min, tetos de 500 administradores e 20 FIDs | [x] confirmado em 2026-11-03 |
| 5 | Índice composto em `usuarios` | [x] confirmado em 2026-11-03 |
| 6 | Convite "Ativar notificações" na Início | [x] confirmado em 2026-11-03 |
| 7 | `logout` chama o ciclo FCM (remove o FID e faz `unregister()`) | [x] confirmado em 2026-11-03 |
| 8 | Aparelho compartilhado: o FID do usuário anterior pode permanecer se o logout falhar | [x] confirmado em 2026-10-30 |
| 9 | Duplicata rara de push (sem "exactly once") | [x] confirmado em 2026-10-30 |

### 1.2 Marcar o ponto de retorno

O rollback de regras e de código depende de uma versão conhecida no git. As mudanças ainda não
têm commit. Depois da Parte A e antes da Parte C:
```bash
git add -A && git commit -m "feat: notificações FCM (Spec 25) e upgrade de base"
git tag publicacao-v2-fcm
```
> Antes de commitar, confira `git status`: `.env.prod` e `.env.local` não podem aparecer
> (estão no `.gitignore`).

---

## A. Regressão local (você conduz)

### A.1 Automatizados
Rode nesta ordem. O `npm run lint` do projeto usa `--fix` e **altera arquivos**; use `npx eslint .`.
```bash
npm run test:unit                 # esperado: 208 testes, 0 falhas
npx eslint .                      # esperado: sem saída, exit 0
npm run build && npm run build:prod
```
Regras de Firestore e Storage, em dois passos (o build é rápido; o run leva alguns minutos):
```bash
docker build -f Dockerfile.rules-test -t portal-musical-rules-test .
docker run --rm portal-musical-rules-test     # esperado: 162 testes, 0 falhas
```
> `npm run format:check` falha em arquivos anteriores à Spec 25. Não é critério de saída.

### A.2 Subir o ambiente
As Functions mudaram (Node 22, `firebase-admin` 14), então reconstrua a imagem:
```bash
docker compose up -d --build emuladores
npm run seed:emulador
npm run dev
```
Emulator UI em `http://localhost:4000`. Acesse o app por **`http://localhost:5173`**: Service Worker
e Push só funcionam em `localhost` ou HTTPS (por IP da rede, o app apenas deixa de registrar).

### A.3 Regressão do produto (Spec 25 §9)
Marque cada item. Os perfis vêm do seed.

- [ ] Login e logout; sessão persiste ao recarregar
- [ ] Primeiro acesso: troca obrigatória de senha; recuperação de senha
- [ ] Permissões, claims e navegação por perfil; troca de setor ativo (qualquer usuário com mais de um setor)
- [ ] Biblioteca: listagem, tipo, busca, acesso por setor e perfil, download
- [ ] Biblioteca admin: cadastrar, editar e remover arquivo
- [ ] Solicitações do solicitante: criar, editar e cancelar
- [ ] Fila do administrador: assumir, responder, anexar, concluir e cancelar
- [ ] Anexo final: o solicitante baixa; o administrador não lê
- [ ] Carregamento do app com a permissão de notificação **negada** e em navegador sem suporte

### A.4 Verificações específicas do FCM (emulador)
O FCM **não tem emulador**: aqui você valida o cliente e as escritas no Firestore do emulador, não
o envio.

> Pré-requisito: a API **FCM Registration** precisa estar habilitada no projeto (item B.1). Sem ela,
> o `register()` falha e a fase termina em erro. Se a chave de API do `.env.local` tiver restrição
> de referenciador, inclua `http://localhost:5173/*` ou o registro também falha.

- [ ] Início mostra "Ativar notificações" quando a permissão ainda não foi decidida
- [ ] Clicar em ativar abre o diálogo do navegador; ao permitir, o convite some
- [ ] No Emulator UI existe `usuarios/{uid}/fcm_ids/{fid}` com **só** `data_atualizacao`
- [ ] DevTools > Application > Service Workers: `firebase-messaging-sw.js` ativado, sem erro no console
- [ ] Recarregar 5 vezes mantém **um** documento de FID (sem duplicar)
- [ ] Navegar entre telas e esperar um refresh de token não cria novos documentos
- [ ] Logout remove o documento do FID
- [ ] Trocar de usuário (logout e login com outro) cria o documento só para o novo usuário
- [ ] Usuário em primeiro acesso não vê o convite e não registra
- [ ] Permissão negada: o app funciona normalmente e não mostra o convite
- O **disparo** dos triggers não é validável no emulador: o `firebase-tools` 13.29.1 mata a função ao invocá-la (`functions.config()` removido no `firebase-functions` 7; firebase/firebase-tools#8925). É defeito só do emulador — produção não é afetada. Validar o disparo e o envio no smoke em produção (Parte D). Detalhes: Spec 25 §11.4.

### A.5 Critério de saída
Todos os itens das seções A.1, A.3 e A.4 marcados. Qualquer falha: não siga para a Parte B.

---

## B. Preparar o console (antes do deploy)

### B.1 APIs
- [ ] Habilitar **FCM Registration API** (`fcmregistrations.googleapis.com`):
  `https://console.cloud.google.com/apis/library/fcmregistrations.googleapis.com?project=sec-musical-mvp`
- [ ] Console do Firebase > Configurações do projeto > Cloud Messaging: confirmar que a
  **Firebase Cloud Messaging API (V1)** está habilitada (é a que o Admin SDK usa para enviar)

### B.2 Chave VAPID (opcional)
- [ ] Console do Firebase > Cloud Messaging > Web Push certificates > gerar o par de chaves
- [ ] Gravar a chave **pública** em `VITE_FIREBASE_VAPID_KEY` no `.env.prod`. Sem ela, o SDK usa a padrão

### B.3 Chave de API web
- [ ] Console do Google Cloud > APIs e serviços > Credenciais: restringir a chave web por
  referenciador (`https://sec-musical-mvp.web.app/*` e `https://sec-musical-mvp.firebaseapp.com/*`)
- [ ] Se a chave tiver **restrição de API**, incluir a Firebase Installations API e a FCM Registration
  API na lista; sem elas o registro falha em produção

### B.4 Conferir o `.env.prod` e o Service Worker
```bash
node --test tests/unit/serviceWorkerFcm.test.js   # esperado: tudo passando
```
O teste compara a configuração e a versão do SDK de `public/firebase-messaging-sw.js` com o
`.env.prod` e o `package-lock.json`. Se falhar, atualize o arquivo antes de continuar.

---

## C. Publicar

### C.0 Confirmar conta e projeto
```bash
npx firebase login:list
npx firebase use sec-musical-mvp
git status --short        # sem alterações não commitadas
```

### C.1 Índice composto
```bash
npx firebase deploy --only firestore:indexes --project sec-musical-mvp
```
- [ ] Console > Firestore > Índices: aguardar o índice de `usuarios` ficar **Ativado**.
  (`npx firebase firestore:indexes` lista os índices, mas **não mostra o estado**.)

Sem o índice pronto, o evento `criada` falha ao consultar os administradores e é reentregue por até 30 min.

### C.2 Regras
```bash
npx firebase deploy --only firestore:rules --project sec-musical-mvp
```
- [ ] Regra publicada. (As regras de Storage não mudaram.)

### C.3 Functions
```bash
npx firebase deploy --only functions --project sec-musical-mvp --message "Spec 25: triggers FCM e nodejs22"
npx firebase functions:list --project sec-musical-mvp
```
Esperado em `functions:list`:

| Função | Trigger | Região | Runtime |
|---|---|---|---|
| `syncClaimsFromUsuario` | callable | `us-central1` | `nodejs22` |
| `notificarSolicitacaoCriada` | Firestore | `southamerica-east1` | `nodejs22` |
| `notificarSolicitacaoAtualizada` | Firestore | `southamerica-east1` | `nodejs22` |

- [ ] As 3 funções listadas como esperado
- [ ] Callable ainda funciona (guia do piloto §B.4, chamada de `syncClaimsFromUsuario` por um administrador)

> Se o primeiro deploy de trigger falhar por permissão do Eventarc ou do Pub/Sub, espere alguns
> minutos e repita. O projeto nunca teve trigger de 2ª geração; é a explicação provável, mas não a
> verifiquei. Leia a mensagem de erro antes de repetir.

### C.4 Hosting
Opcional, mas recomendado: prévia em canal temporário, sem trocar o site:
```bash
npm run build:prod
npx firebase hosting:channel:deploy teste-fcm --expires 1d --project sec-musical-mvp
```
Publicar de fato:
```bash
npm run build:prod
npx firebase deploy --only hosting --project sec-musical-mvp
```
Conferir o Service Worker servido (deve ser JavaScript, não o `index.html`):
```bash
curl -sI https://sec-musical-mvp.web.app/firebase-messaging-sw.js | grep -iE "^HTTP|content-type|cache-control"
curl -s https://sec-musical-mvp.web.app/firebase-messaging-sw.js | head -3
```
- [ ] `HTTP 200`, `content-type` de JavaScript e `cache-control: no-cache`
- [ ] O corpo começa com `/* Service Worker do FCM`

---

## D. Teste em produção

Use contas de teste: um administrador do setor e um solicitante. Não use usuários reais.
Solicitações não podem ser excluídas (as regras negam `delete`); crie com descrição "TESTE" e
cancele ao final. Use dois navegadores, ou um navegador e o celular.

| # | Cenário | Esperado |
|---|---|---|
| 1 | Administrador abre o app e ativa as notificações | Existe `usuarios/{uid}/fcm_ids/{fid}` com só `data_atualizacao` |
| 2 | Solicitante cria uma solicitação | Administradores do setor recebem o push "Nova solicitação": app fechado, em segundo plano e em primeiro plano (componente no topo) |
| 3 | Administrador clica na notificação com o app **fechado** | App abre, faz login se preciso e vai para o detalhe na fila |
| 4 | Idem com o app **aberto**, estando em outra tela | Navega para o detalhe sem recarregar |
| 5 | Administrador com setor ativo **diferente** do da solicitação clica | Setor ativo muda para o do documento e o detalhe abre |
| 6 | Administrador assume | Solicitante recebe "Solicitação em andamento" |
| 7 | Administrador conclui | Solicitante recebe "Solicitação concluída" |
| 8 | Cancelar (pelo solicitante e pelo administrador), editar descrição, gravar resposta e anexar | **Nenhum** push |
| 9 | Logout do administrador | Documento do FID removido |
| 10 | Permissão negada em outro navegador | App funciona; sem convite |

### D.1 Logs
```bash
npx firebase functions:log --only notificarSolicitacaoCriada,notificarSolicitacaoAtualizada -n 50 --project sec-musical-mvp
```
No Logs Explorer, filtre pela mensagem `notificacaoSolicitacao`. Um log bom tem
`resultado: "enviado"`, `envios_ok` igual ao número de aparelhos e `repetir: false`.

- [ ] Um log agregado por evento
- [ ] Nenhum FID, nome, e-mail ou texto da solicitação nos logs
- [ ] Nenhum `resultado: "falha"` inesperado

---

## E. Monitorar nas primeiras 24 horas
- [ ] Console > Firestore > Uso: leituras e escritas por dia bem abaixo de 50 mil e 20 mil
  (estimativa do piloto: Spec 25 §11.6)
- [ ] Logs com `resultado: "falha"`: se aparecerem, veja `motivo` e `codigos_erro`
- [ ] Funções: invocações por dia coerentes com o uso (sem crescimento sem causa)
- [ ] Faturamento: nenhum item novo inesperado

---

## F. Reverter

| Problema | Ação |
|---|---|
| Pushes indesejados ou erro nos triggers | Desligar só os pushes: `npx firebase functions:delete notificarSolicitacaoCriada notificarSolicitacaoAtualizada --region southamerica-east1 --project sec-musical-mvp`. O cliente continua registrando FIDs, sem efeito |
| Problema no frontend | `hosting:rollback` **não existe** no CLI 13.29.1 (verificado). Use Console > Hosting > Histórico de versões > Reverter, ou publique de novo a tag anterior |
| Regra errada | Restaurar o arquivo da versão anterior e publicar de novo: `git show <tag-anterior>:firestore.rules > firestore.rules`, depois `npx firebase deploy --only firestore:rules`. Sem as regras de `fcm_ids`, as gravações do cliente falham em silêncio (aviso no console) |
| Índice | Não precisa reverter |
| `syncClaimsFromUsuario` | Não volte para `nodejs20` (descomissionamento). Corrija para a frente |

---

## G. Depois de publicar
- [ ] `docs/decisoes/status-execucao.md`: marcar a Spec 25 como publicada, com a data
- [ ] Spec 25 §11.4: marcar os itens executados (deploy, smoke test, regressão)
- [ ] Registrar no `status-execucao.md` o resultado do smoke test (tabela D)
- [ ] `git tag` da versão publicada

---

## Apêndice: o que foi e o que não foi verificado
**Verificado em 2026-10-30:** funções, índices e região em produção (leitura); `nodejs22` e as datas
de descomissionamento no `firebase-tools` 13.29.1; existência dos comandos citados; inexistência de
`hosting:rollback`; que `firestore:indexes` não mostra estado; testes, lint, builds e regras (Docker).

**Não verificado:** envio real pelo FCM; Service Worker em navegador real; deploy; cobrança de
Eventarc e Cloud Logging no volume do piloto; o que o Google faz com funções `nodejs20` já publicadas
depois do descomissionamento; comportamento dos triggers no emulador sem credenciais do FCM.
