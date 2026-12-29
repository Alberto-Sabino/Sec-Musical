# Setup local — Secretaria Musical MVP

Guia curto para rodar o projeto localmente. Não cobre produção.

## Pré-requisitos
- Node 22.23.3 (LTS; runtime oficial do projeto, incluindo Cloud Functions e imagens Docker)
- npm
- Docker (apenas para os testes de regras)

## Instalação
```bash
npm install
cp .env.example .env.local   # preencher as chaves do Firebase
```

## Variáveis de ambiente
Ver `.env.example`. Destaques:
- `VITE_APP_MODE` — modo único da aplicação (flag única que deriva emuladores + destino dos arquivos):
  - `emulador` — emuladores locais ligados; upload/download/remoção reais via **Storage emulator**. Modo de desenvolvimento (padrão). O login e o desenvolvimento dependem dos emuladores.
  - `producao` — sem emuladores; **Cloud Storage real** de produção (Billing/Blaze ativo). Usado pela build `build:prod`.

- `VITE_FIREBASE_VAPID_KEY` — chave pública VAPID do FCM Web (opcional; Console do Firebase > Cloud Messaging > Web Push certificates). Sem ela o SDK usa a chave padrão.

## Notificações push (FCM Web, Spec 25)
- O FCM **não tem emulador**. Em desenvolvimento só dá para verificar a interface (convite "Ativar notificações", ciclo de registro, escrita em `usuarios/{uid}/fcm_ids` no emulador do Firestore). O envio real por Cloud Functions depende do projeto em produção.
- No `.env.local`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_MESSAGING_SENDER_ID` e `VITE_FIREBASE_APP_ID` precisam estar preenchidos com os valores públicos reais (ver `.env.example`), **mesmo no emulador**. O Auth aceitaria valores fictícios, mas o Firebase Installations (base do FCM) falha com `installations/missing-app-config-values` se faltarem, e o registro de FID não acontece.
- Service Worker e Push exigem contexto seguro: funcionam em `http://localhost` e HTTPS. Acessando por IP da rede em HTTP, o app detecta a falta de suporte e não registra nada.
- O Service Worker é o arquivo estático `public/firebase-messaging-sw.js`. Ele guarda a configuração pública do app web e a versão do SDK (`importScripts` do compat). Ao mudar a versão de `firebase` no `package-lock.json` ou as chaves do `.env.prod`, atualize o arquivo: `npm run test:unit` falha se divergirem (`tests/unit/serviceWorkerFcm.test.js`).
- Os triggers (`notificarSolicitacaoCriada` e `notificarSolicitacaoAtualizada`) ficam na região `southamerica-east1` e usam `firebase-admin` 14, que exige Node >= 22.
- O **disparo** dos triggers não é validável no emulador: o `firebase-tools` 13.29.1 mata a função ao invocá-la (chama `functions.config()`, removido no `firebase-functions` 7). É defeito só do emulador; produção não é afetada. O disparo e o envio são validados pelo smoke em produção (`guia-publicacao-v2.md` Parte D). Detalhes: Spec 25 §11.4.

## Executar a aplicação
```bash
npm run dev       # servidor de desenvolvimento (Vite)
npm run build     # build de produção
npm run preview   # pré-visualizar o build
```

## Emuladores Firebase (via Docker, com persistência)
Os emuladores (Auth, Firestore, Storage e Functions) rodam em container:
```bash
docker compose up -d emuladores   # sobe Auth/Firestore/Storage/Functions
docker compose down               # derruba (exporta o estado antes de sair)
```
Portas expostas: UI `4000`, Functions `5001`, Firestore `8080`, Auth `9099`,
Storage `9199`.

> As Cloud Functions (`functions/`) são copiadas e têm as dependências
> instaladas **dentro da imagem** (`Dockerfile.emuladores`). Ao alterar o código
> em `functions/`, refazer o build: `docker compose up -d --build emuladores`.
> A callable `syncClaimsFromUsuario` fica em
> `http://127.0.0.1:5001/sec-musical-mvp/us-central1/syncClaimsFromUsuario`. Os
> triggers de notificação são declarados pelo mesmo pacote e o emulador de Functions
> os carrega; o envio real exige o FCM, que não tem emulador (ver a seção de
> notificações abaixo). Não testei a execução desses triggers no emulador.
Persistência: os dados são mantidos entre reinícios num volume Docker
(`emulador-dados`, montado em `/data`). No `down`/`stop`, o entrypoint faz um
export explícito para `/data/export`; no `up` seguinte, reimporta esse estado.
Assim os dados não se perdem ao derrubar o container.

Para começar do zero (descartar os dados persistidos):
```bash
docker compose down
docker volume rm portalmusical_emulador-dados
docker compose up -d emuladores
```

Bucket do Storage: o seeder e a aplicação usam o mesmo bucket
(`VITE_FIREBASE_STORAGE_BUCKET`, ex.: `sec-musical-mvp.firebasestorage.app`).
Se divergirem, os arquivos são gravados num bucket que a app não consulta (404).

## Seeds do ambiente local
Com os emuladores no ar, popular dados de teste:
```bash
npm run seed:emulador          # setores + usuários (cria contas no Auth e injeta claims)
npm run seed:clonar-arquivos   # clona arquivos da Biblioteca entre setores (opcional)
```
O `seed:emulador` cria os 4 setores do piloto e os usuários (com `cargo`,
`capabilities` e claims `ativo`/`ids_setor`/`caps`). Não cria arquivos nem
solicitações: arquivos entram pela UI de admin ou via `seed:clonar-arquivos`;
solicitações nascem pelo uso na interface. Também cria contas **sintéticas** dos
presets da Spec 26 (`preset-master@`, `preset-admin@`, `preset-subadmin@`,
`preset-user@`, `preset-readonly@` — este com 4 setores — e `preset-personalizado@`,
todas `@exemplo.com`, senha `senha123`). O seed também grava `sessao_valida_desde: 0` e
`operacao_pendente: null` em todos e cria `governanca/usuarios` com a contagem de gestores
(Spec 27); sem esses campos as Rules negam o acesso. O nome do preset só gera o mapa no seed: não é gravado.

## Testes de unidade (sem emulador)
Helpers puros (formatação, regras de upload, navegação, caminhos da Biblioteca):
```bash
npm run test:unit
```

## Testes de regras (Firestore e Storage) via Docker
Rodam em container isolado (Node + JRE + firebase-tools), sem tocar o host:
```bash
docker build -f Dockerfile.rules-test -t portal-musical-rules-test .
docker run --rm portal-musical-rules-test
```
Os testes ficam em `tests/regras/` e validam cenários permitidos e bloqueados de
`usuarios`, `arquivos`, `solicitacoes` (Firestore) e dos caminhos de upload no
`storage.rules` (PDF/XLSX/DOCX na Biblioteca; PDF no anexo de Solicitações).

## Estado atual
- Em desenvolvimento, arquivos (upload/download) usam o **Storage real via SDK** apontando para o **Storage emulator** local (modo `emulador`). Em produção, apontam para o **Cloud Storage real** (Billing/Blaze ativo).
- Este ambiente é de ensaio local; a produção já está publicada e validada (ver `docs/decisoes/dia-da-virada.md`).
- Acompanhar progresso por lote em `docs/decisoes/status-execucao.md`.
