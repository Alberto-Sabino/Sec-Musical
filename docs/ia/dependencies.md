# Dependências

O projeto é enxuto de propósito. Dependência nova exige confirmação.

## Frontend (`package.json`)

| Pacote | Uso |
| --- | --- |
| `vue` ^3.5 | UI (`<script setup>`) |
| `vue-router` ^4.5 | Rotas e guards |
| `firebase` ^13.1 | SDK web: Auth, Firestore, Storage, Functions, Messaging, Analytics |

Dev:

| Pacote | Uso |
| --- | --- |
| `vite` ^6, `@vitejs/plugin-vue` | Build e dev server (alias `@` → `src/`, chunks `vue` e `firebase`) |
| `eslint` 9.17, `eslint-plugin-vue`, `@vue/eslint-config-prettier` | Lint |
| `prettier` 3.4 | Formatação |
| `@firebase/rules-unit-testing` ^6 | Testes de regras e seed do emulador |
| `firebase-tools` 13.29.1 | CLI no host e na imagem de testes |

Não há biblioteca de UI, de estado, de ícones, de animação nem de testes além do runner nativo do Node.

## Cloud Functions (`functions/package.json`)

| Pacote | Versão |
| --- | --- |
| `firebase-admin` | 14.5.0 |
| `firebase-functions` | 7.4.0 |

Pacote isolado: `functions/` **não importa de `src/`**. Qualquer constante compartilhada (capabilities) é copiada e deve ficar idêntica.

## Runtime e ferramentas

| Item | Versão ou nota |
| --- | --- |
| Node | 22.23.3 (frontend, Functions e imagens Docker) |
| `firebase-tools` na imagem dos emuladores | 16.0.1 (Dockerfile.emuladores) |
| `firebase-tools` na imagem de testes | A do `package.json` (13.29.1). O `status-execucao.md` lista isso como pendência |
| JRE | 25 (emuladores), `default-jre-headless` (testes) |
| Docker Compose | Sobe o serviço `emuladores` com volume `emulador-dados` |

## Serviços Firebase usados

Auth, Firestore, Storage, Cloud Functions (callables e triggers de Firestore), FCM Web, Analytics (gtag, só em produção), Hosting (SPA com rewrite para `/index.html`, cabeçalhos de segurança e cache imutável em `/assets/**`).

Projeto: `sec-musical-mvp` (`.firebaserc`). Storage em produção depende do plano Blaze (já ativo, segundo o README).

## Portas dos emuladores

Auth 9099, Firestore 8080, Storage 9199, Functions 5001, Hosting 5000, UI 4000. Vite em 5173.

## Onde cada dependência é isolada

| Dependência | Ponto único de acesso |
| --- | --- |
| SDK Firebase no cliente | `src/servicos/firebase/`, repositórios e `infraestrutura_arquivos/` |
| Mensageria | `servicos/firebase/messaging.js` (carregamento sob demanda) |
| Admin SDK | `functions/index.js`, `usuarios/*`, `notificacoesAdaptadores.js` |
