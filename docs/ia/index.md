# Índice da base de conhecimento (docs/ia)

> **Para assistentes de IA**: este arquivo é o ponto de entrada. Leia-o primeiro, escolha na tabela os documentos que respondem à pergunta e abra só esses. O código e `design-system/portalmusical/MASTER.md` valem mais do que estes resumos. Em conflito, siga o código e avise o usuário. Para estado de entrega e publicação, a fonte é `docs/decisoes/status-execucao.md`.

Projeto: Secretaria Musical, SPA Vue 3 + Firebase (Auth, Firestore, Storage, Functions, FCM). Autorização 100% por capabilities. Nomes em português.

## Documentos

| Arquivo | Conteúdo | Consulte quando |
| --- | --- | --- |
| [codebase_info.md](codebase_info.md) | O que é o projeto, stack, mapa de diretórios, pontos de entrada, modos de execução | Primeira leitura, "onde fica X" |
| [architecture.md](architecture.md) | Camadas, padrões, modelo de autorização, barreira de sessão, guards, infraestrutura local | Decisão de design, "em que camada isto vai" |
| [components.md](components.md) | Telas, componentes, composables, casos de uso, módulos das Functions, scripts, detalhes de comportamento | Localizar o código de uma funcionalidade |
| [interfaces.md](interfaces.md) | Rotas, callables, códigos de erro, Rules do Firestore e do Storage, push | Mudar rota, endpoint, regra ou índice |
| [data_models.md](data_models.md) | Coleções, campos, capabilities, presets, estados de operação | Mexer em dado, Rules ou migração |
| [workflows.md](workflows.md) | Login, solicitação, operação sensível de usuário, notificação, upload | Entender ou alterar um fluxo ponta a ponta |
| [dependencies.md](dependencies.md) | Pacotes, versões, runtime, serviços Firebase, portas | Atualizar ou adicionar dependência |
| [review_notes.md](review_notes.md) | Inconsistências, riscos (código morto, senha provisória) e lacunas | Antes de confiar numa área pouco detalhada |

## Relações

```mermaid
graph LR
    I[index.md] --> CI[codebase_info]
    CI --> A[architecture]
    A --> C[components]
    A --> IF[interfaces]
    IF --> DM[data_models]
    C --> W[workflows]
    DM --> W
    A --> D[dependencies]
    W --> R[review_notes]
```

## Guia por tipo de pergunta

| Pergunta | Abra |
| --- | --- |
| Como adicionar uma capability? | `AGENTS.md` (raiz) e [architecture.md](architecture.md) |
| Quem pode ler um arquivo privado? | [interfaces.md](interfaces.md) (Rules) e [data_models.md](data_models.md) |
| Por que uma operação de usuário ficou `incerta`? | [workflows.md](workflows.md) |
| Qual transição de solicitação é válida? | [workflows.md](workflows.md) e [interfaces.md](interfaces.md) |
| Onde fica a regra de upload? | [components.md](components.md) (`regrasUpload.js`) |
| Qual índice o Firestore precisa? | [interfaces.md](interfaces.md) |
| O que está publicado em produção? | `docs/decisoes/status-execucao.md` |

## Outras fontes no repositório

- `AGENTS.md`: guia curto de navegação para agentes.
- `CONTRIBUTING.md`: convenções, camadas e armadilhas do Firebase.
- `README.md`: precedência de fontes e ordem de leitura exigida do Kiro.
- `docs/master`, `docs/steering` (01 a 05), `docs/specs` (01 a 28), `docs/guias`, `docs/regressao`.
- `design-system/portalmusical/MASTER.md` e `src/componentes/tokens.css`.

## Exemplos de perguntas

- "Quais rotas exigem `usuarios_gerenciar` e onde o guard as aplica?"
- "O que acontece se `aplicarMudancas` falhar com erro de domínio?"
- "Como o Storage decide se um usuário lê `nivel_2`?"
- "Que arquivos mudo para adicionar um novo tipo de solicitação?"

## Manutenção

Atualize os documentos que o seu diff tocar (rota, Rules, callable, coleção ou fluxo). Não copie contagens de teste, tamanhos de arquivo nem estado de publicação. Regenerar tudo com a SOP `codebase-summary` preserva a seção "Custom Instructions" do `AGENTS.md`.
