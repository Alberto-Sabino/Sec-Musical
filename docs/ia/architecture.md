# Arquitetura

## Visão geral

SPA Vue sem backend tradicional. O navegador fala direto com Auth, Firestore e Storage, protegido por Security Rules. Operações que o cliente não pode fazer sozinho (gestão de usuários, claims, push) passam por Cloud Functions.

```mermaid
graph TB
    subgraph Navegador
        UI[Telas .vue] --> CU[Casos de uso]
        CU --> REPO[Repositórios]
        CU --> INFRA[Infra de arquivos]
        SW[Service Worker FCM]
    end
    REPO -->|SDK| FS[(Firestore)]
    REPO -->|callables| CF[Cloud Functions]
    INFRA -->|SDK| ST[(Storage)]
    UI -->|SDK| AU[Auth]
    CF -->|Admin SDK| FS
    CF -->|Admin SDK| AU
    FS -->|trigger solicitacoes| CF
    CF -->|envio| FCM[FCM]
    FCM --> SW
    FS -.Rules.- RF[firestore.rules]
    ST -.Rules.- RS[storage.rules]
```

## Camadas do frontend

Regra principal: o fluxo vai sempre em uma direção.

```mermaid
graph LR
    T[Tela modulos/ e app/] --> C[Caso de uso servicos/casos_de_uso]
    C --> R[Repositório servicos/repositorios]
    C --> I[Infra servicos/infraestrutura_arquivos]
    R --> F[servicos/firebase]
    I --> F
    T --> CP[composables]
    CP --> C
    C --> E[enums]
```

- **Tela**: só apresentação e interação. Não chama o SDK do Firebase.
- **Caso de uso**: regra de negócio, validações, transições de status e montagem de caminhos. Muitos são funções puras testáveis sem Firebase.
- **Repositório**: queries e escritas do Firestore e chamadas às callables.
- **Composable** (`usar*`): estado reativo e ciclo de vida. Consome os casos de uso.

## Padrões que se repetem

- **Portas e adaptadores**: lógica de notificações e ciclo FCM recebem dependências injetadas (`criarPortas`, `criarAdaptadores`). Os testes substituem as portas por falsos.
- **Núcleo puro + casos de uso**: `functions/usuarios/` separa funções puras (escopo, barreira, gestores, validação, diferença, cursor) dos casos que falam com o Admin SDK.
- **Fontes únicas de verdade**: capabilities, claims, presets, escopo de arquivo, ações de auditoria, tipos e status. Nunca duplicar strings (ver [components.md](components.md)).
- **Fail-closed**: capability ausente significa negado, nas Rules, no servidor e na UI.
- **Defesa em profundidade**: a UI esconde ações, mas a barreira real é Rules e Functions.

## Modelo de autorização

Autorização exclusivamente por **capabilities** (mapa booleano em `usuarios/{uid}.capabilities`). Não existe mais papel nem `nivel_acesso`. O `cargo` é só rótulo.

| Onde | Fonte da decisão |
| --- | --- |
| Firestore Rules | Documento `usuarios/{uid}` (lido com `get`) |
| Storage Rules | Custom claims no ID token: `ativo`, `ids_setor`, `caps` (o Storage lê também `usuarios/{uid}` para `ativo` e a barreira de sessão) |
| Callables `usuarios*` | Documento atual do executor. Nunca o `caps` do token |
| Rotas | `meta.requerCapability` e `meta.requerAlgumaCapability` em `router/index.js` |

A matriz de capabilities existe em **três formas** que devem ficar alinhadas: `src/enums/capabilities.js`, `functions/claims.js` (cópia, porque `functions/` não importa de `src/`) e as Rules CEL.

Presets (`master`, `admin`, `subadmin`, `user`, `readonly`) são cópias iniciais. O nome do preset nunca é gravado nem usado para autorizar.

### Escopo por setor

- Usuário tem `ids_setor`. Dados de arquivos e solicitações são isolados por setor.
- Biblioteca tem `escopo` (`global` ou `setor`) e `arquivo_privado` (`false` público, `true` privado).
- Gestor administra usuário que compartilha ao menos um setor com ele. `ids_setor` de usuário existente não é editável pelo módulo.
- Troca de setor ativo na UI é por vínculo (`setorAtivo.js`), não por capability.

### Barreira de sessão

`usuarios.sessao_valida_desde` (segundos) e `auth_time` do token. Rules e Functions negam token emitido antes da barreira. Alterações sensíveis avançam a barreira (`calcularBarreira`), o que encerra as sessões do alvo. O cliente detecta sessão obsoleta (`sessaoObsoleta.js`) e volta ao login.

## Guards de rota

`router/guards.js`, em ordem: confirmação de saída com formulário sujo, espera da inicialização da sessão, exigência de login, restrição do primeiro acesso a `alterar-senha` e `perfil`, checagem de capability (volta ao `inicio`). Depois de cada navegação dispara o evento de analytics de tela.

## Regiões

Firestore e triggers de solicitação em `southamerica-east1`. Callables `usuarios*` também em `southamerica-east1`.

## Infraestrutura local

```mermaid
graph LR
    HOST[Host WSL: npm run dev, Vite :5173] --> EMU
    subgraph Docker
        EMU[emuladores: Auth 9099, Firestore 8080, Storage 9199, Functions 5001, UI 4000]
        VOL[(volume emulador-dados)]
    end
    EMU --- VOL
    SEED[npm run seed:emulador] --> EMU
```

Dados persistem no volume Docker (export ao parar, import ao subir). Regras e índices são montados por volume. O código de `functions/` é copiado para a imagem, então mudar `functions/` exige `docker compose up -d --build emuladores`. O FCM não tem emulador.

## Onde a lógica roda

| Operação | Onde |
| --- | --- |
| Filtro, ordenação e paginação de solicitações | Cliente, em memória |
| Ordenação, paginação e busca de usuários | Servidor (callable). A busca varre até 1000 documentos em memória |
| Gravação de solicitações e arquivos | Cliente, com Rules como barreira. A auditoria é uma segunda escrita, não transacional |
| Gestão de usuários e claims | Cloud Functions com Admin SDK |
| Envio de push | Cloud Functions (trigger) |

## Design system

`design-system/portalmusical/MASTER.md` e `src/componentes/tokens.css` (vence em divergência). Sempre `var(--token)`. Componentes `Base*` antes de criar novos.
