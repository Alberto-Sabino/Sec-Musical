# Informações básicas do código

Resumo do projeto para quem chega sem contexto. Para navegação, comece por [index.md](index.md).

## O que é

Secretaria Musical (pacote `sec-musical-mvp`, design system `portalmusical`): aplicação web mobile-first para uma secretaria musical organizada por **setores**. Oferece:

- **Biblioteca** de arquivos (PDF, XLSX, DOCX), com escopo global ou de setor e visibilidade pública ou privada.
- **Solicitações**: o usuário abre pedidos e o admin do setor trata numa fila, com anexo final em PDF.
- **Gestão de usuários**: criação, edição e ativação por gestores, com escopo por setor em comum.
- **Notificações push** (FCM) quando solicitações mudam de estado.

Estado do produto e do que está publicado: `docs/decisoes/status-execucao.md` (única fonte desse estado).

## Linguagens e stack

| Camada | Tecnologia |
| --- | --- |
| Frontend | Vue 3 (`<script setup>`), Vue Router 4, Vite 6, JavaScript ES modules (sem TypeScript) |
| Backend | Firebase Cloud Functions v2 (Node 22, ESM), `firebase-admin`, `firebase-functions` |
| Dados | Firestore (região `southamerica-east1`), Storage, Auth, FCM Web, Analytics |
| Estilo | CSS puro com custom properties (`src/componentes/tokens.css`). Sem Tailwind nem biblioteca de UI |
| Testes | `node:test` (runner nativo), `@firebase/rules-unit-testing`, emuladores Firebase |
| Qualidade | ESLint 9 (flat config), Prettier 3 |
| Infra local | Docker Compose (emuladores) e Docker para testes de regras e integração |
| Scripts auxiliares | Node (`.mjs`), Bash, Python (`gerar-kit-ia.py`) |

Os `.vue` e o `tokens.css` foram lidos na segunda passada (ver [review_notes.md](review_notes.md) para o que ainda ficou sem leitura detalhada).

## Mapa de diretórios

```mermaid
graph TD
    RAIZ[Raiz do repositório]
    RAIZ --> SRC[src/ SPA Vue]
    RAIZ --> FN[functions/ Cloud Functions]
    RAIZ --> PUB[public/ firebase-messaging-sw.js]
    RAIZ --> TST[tests/ unit, regras, integracao]
    RAIZ --> SCR[scripts/ seed, emuladores, kits de IA]
    RAIZ --> DOCS[docs/ master, steering, specs, guias, decisoes, regressao]
    RAIZ --> DS[design-system/portalmusical/MASTER.md]
    RAIZ --> RULES[firestore.rules, storage.rules, firestore.indexes.json]
    SRC --> APP[app/ shell e bootstrap]
    SRC --> COMP[componentes/ Base*, modais, icones, tokens.css]
    SRC --> COMPO[composables/ usar*]
    SRC --> MOD[modulos/ telas por domínio]
    SRC --> ENUM[enums/ fontes únicas]
    SRC --> ROT[router/ rotas e guards]
    SRC --> SERV[servicos/ casos_de_uso, repositorios, firebase, infraestrutura_arquivos]
    FN --> FNU[usuarios/ núcleo de gestão de usuários]
```

## Pontos de entrada

| Entrada | Arquivo |
| --- | --- |
| App (browser) | `index.html` → `src/app/main.js` → `src/app/App.vue` |
| Rotas | `src/router/index.js` (guards em `guards.js`) |
| Cloud Functions | `functions/index.js` |
| Service Worker de push | `public/firebase-messaging-sw.js` |
| Seed local | `scripts/seed-emulador.mjs` |
| Emuladores | `scripts/emuladores-entrypoint.sh` (via `Dockerfile.emuladores`) |

## Modos de execução

`VITE_APP_MODE` define o modo. `emulador` (padrão) usa só emuladores locais, sem chave real e sem gtag, Analytics ou FCM. `producao` exige `.env.prod` (não versionado) e é usado por `npm run build:prod`.

## Idioma

Identificadores, comentários e textos de UI em português, alinhados ao domínio (`solicitacao`, `setor`, `usarSessao`).
