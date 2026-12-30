# Gestão de usuários: fundação server-side (Spec 27)

Referência operacional da fundação que a interface da Spec 28 vai consumir. A interface ainda não existe: nada aqui é acessível ao usuário final.

## O que existe

| Peça | Onde | Função |
|---|---|---|
| Callables `usuarios*` | `functions/usuarios/endpoints.js` (`southamerica-east1`) | Listar, detalhar, criar, editar, alterar status, consultar/retomar operação e listar setores elegíveis |
| `syncClaimsFromUsuario` | `functions/index.js` (`us-central1`, mesmo nome) | Passa a exigir `usuarios_gerenciar`, alvo no escopo e sem operação pendente |
| Barreira de sessão | `usuarios/{uid}.sessao_valida_desde` + Rules | O token só vale se `auth_time > sessao_valida_desde` (Firestore e Storage) |
| Governança | `governanca/usuarios` | Total de gestores ativos (nunca abaixo de 1) |
| Operações | `usuarios_operacoes/{id_operacao}` | Idempotência e estado de cada operação sensível |
| Auditoria | `usuarios/{uid}/auditoria/{evento}` | Eventos append-only; sem acesso do cliente |
| Detecção no cliente | `usarSessao.js` + `sessaoObsoleta.js` | Encerra a sessão quando o próprio documento mostra barreira ou nega leitura |

Autorização sempre vem do **documento atual do executor** (`ativo`, capability, setores) e do token verificado com checagem de revogação. Nunca de `caps` do token.

## Interface (Spec 28)

A tela fica em `/usuarios` (`src/modulos/usuarios/`). Acesso por `usuarios_ver` (só lista) ou `usuarios_gerenciar` (lista, detalhes, criação, edição e situação). As alterações de e-mail, capabilities e situação encerram a sessão do usuário afetado; mudanças só de cadastro não. Resultado incerto aparece com o identificador da operação e oferece "Consultar estado" e "Tentar concluir" (mesmo id; nunca cria outra conta). Criação sem senha: a conta usa a senha provisória e exige troca no primeiro acesso.

## Regras de escopo

- Lista: usuários que compartilham ao menos um setor com o executor (`array-contains-any`), paginada por cursor, ordenável no servidor por `nome_completo`, `cargo` ou `ativo` (asc/desc, desempate pelo id), sem e-mail, celular, capabilities nem setores. Documentos sem o campo ordenado não aparecem naquela ordenação (confira `cargo` nos usuários legados antes de publicar).
- Detalhe e gestão: basta o alvo ter ao menos um setor em comum com o executor, mesmo que tenha outros setores fora do alcance dele. O detalhe mostra todos os setores do alvo, com nome.
- Os setores de um usuário existente não são editáveis pelo módulo (o servidor recusa `ids_setor` na edição). Se for preciso mudar, edite `usuarios/{uid}.ids_setor` no Firestore e sincronize os claims com `syncClaimsFromUsuario`. Na criação, os setores escolhidos precisam estar todos entre os do executor.
- `usuarios_ver` só lista: não há detalhe nem ação.

## Fluxo de uma operação sensível

Sensível = e-mail, setores, capabilities ou ativar/desativar. Edição só de cadastro (nome, celular, comum, cargo) é uma transação única, sem operação.

```
intencao        barreira sobe e operacao_pendente é marcado (tudo fecha para o alvo)
documento_ok    documento, governança e auditoria gravados numa transação
(Auth)          e-mail, claims, revogação de refresh tokens, verificação, habilitar/desabilitar
concluida       operacao_pendente limpo
```

Em `criar` a conta nasce desabilitada (`auth_criada`) e só é habilitada após o documento e as claims serem gravados e verificados.

Estados de falha: `falhou` (nada foi aplicado) e `incerta` (3 tentativas esgotadas, ou resposta perdida na criação da conta). `usuariosOperacao` com `retomar: true`:

| Estado | O que a retomada faz |
|---|---|
| `documento_ok` | Reexecuta a sincronização do Authentication a partir do documento (idempotente) |
| `intencao` em editar/status | Limpa a pendência; nada havia sido aplicado |
| `intencao`, `auth_criada` ou `incerta` | Recusa com `requer-intervencao-manual` |

Repetir a mesma chamada com o mesmo `id_operacao` e o mesmo payload retoma sem duplicar. O mesmo id com payload diferente retorna `conflito-idempotencia`.

## Runbooks

**Primeiro gestor (uma vez).** No Console, defina `capabilities.usuarios_gerenciar = true` no documento do usuário escolhido e rode o bootstrap abaixo (ele conta os gestores). Sem `governanca/usuarios`, as operações sensíveis respondem `governanca-nao-inicializada`.

**Bootstrap (`functions/bootstrap-usuarios.mjs`, não versionado).** Cloud Shell, em `functions/`, com `GOOGLE_CLOUD_PROJECT` definido:

```bash
node bootstrap-usuarios.mjs            # simulação: mostra o que faria
node bootstrap-usuarios.mjs --aplicar  # grava (pede o ID do projeto)
```

Completa `sessao_valida_desde: 0` e `operacao_pendente: null` nos usuários que não têm e cria `governanca/usuarios` com a contagem real. É idempotente. Se o total registrado divergir do real, **não altera nada** e sai com código 2: corrija a divergência manualmente e documente.

**Operação pendente ou incerta.** Consulte com `usuariosOperacao` (sem `retomar`) ou direto em `usuarios_operacoes/{id}`:
1. `documento_ok`: tente `retomar`. Se falhar de novo, veja os logs (`codigo_erro`) e o estado da conta no Authentication.
2. `incerta` ou `auth_criada`: confira no Authentication se a conta existe (pelo e-mail em `email_normalizado`), se está desabilitada e se o documento existe. Decida o reparo manualmente: **nada é apagado nem reativado automaticamente**. A conta fica bloqueada (desabilitada, barreira alta) até a decisão.
3. Depois de reparar à mão, ajuste `operacao_pendente` para `null` e registre o motivo.

**Divergência do contador.** Qualquer edição manual de `ativo` ou `usuarios_gerenciar` no Console não passa pela transação. Rode o bootstrap (simulação): ele relata `divergente` com o total real; corrija `governanca/usuarios.total_gestores_ativos` à mão.

## Ordem de publicação proposta (não executada)

1. Spec 26 publicada (ou sequência equivalente) e conferência dos documentos de usuário.
2. Cadastrar o primeiro gestor pelo Console.
3. Publicar os índices novos (`usuarios`: `ids_setor` + `nome_completo`/`cargo`/`ativo`, ASC e DESC) e as Functions (callables novas e `syncClaimsFromUsuario` restrita). As Rules antigas continuam: nada fica permissivo.
4. Bootstrap (simulação, conferir, `--aplicar`).
5. Conceder ao agente de serviço do Storage o papel de acesso ao Firestore para Rules (**autorização específica**, ver abaixo) e publicar as Rules do Firestore e do Storage. Hosting por último.
6. Smoke com contas sintéticas: criar usuário, trocar senha, editar e-mail, remover capability (sessão antiga em dois dispositivos cai), desativar, tentar desativar o último gestor, recuperar uma operação pendente.

**IAM.** O Storage consulta o Firestore nas Rules (`firestore.get`). Em produção isso exige o papel `roles/firebaserules.firestoreServiceAgent` para o agente de serviço do Cloud Storage do projeto. É a única permissão nova e **não deve ser concedida sem autorização**. Sem ela, todo acesso ao Storage é negado depois da publicação das novas Rules.

**Custo.** Cada requisição ao Storage faz 1 leitura no Firestore; cada leitura do Firestore sob Rules faz a leitura do documento do usuário que já fazia. Cada operação sensível faz de 10 a 15 leituras e escritas.

## Rollback

Reverter Hosting e Rules para o release anterior **não desfaz** contas, claims, barreiras nem operações pendentes. Os campos novos são ignorados pelas Rules antigas (compatível). Reverter as Rules reabre o acesso por token até a expiração (até 1 hora). Se o retorno não for seguro, corrigir para a frente depois de decisão humana.

## Limites conhecidos

- **Emulador x produção.** No emulador não dá para provar: a diferença entre `verifyIdToken` com e sem `checkRevoked`; a recusa do refresh com refresh token revogado; a verificação de assinatura do token (o emulador aceita tokens sem assinatura); o IAM do Storage; o custo real. Esses pontos ficam como pendência de produção.
- **Callables no emulador de Functions.** `firebase-tools` 13.29.1 com `firebase-functions` 7 não carregava as funções (`functions.config()`); a imagem dos emuladores usa agora o 16.0.1 e as callables rodam no emulador. Os endpoints são finos e o núcleo é testado direto contra os emuladores de Auth e Firestore.
- **Barreira com granularidade de 1 segundo.** Um login feito no mesmo segundo da barreira é negado e precisa ser repetido.
- **Requisições já autorizadas** antes da barreira não são canceladas.
- **Ordenação da lista** pelo valor gravado: acentos e maiúsculas podem ordenar fora do esperado.
- **Segurança da senha provisória.** A conta nova usa `senha123` (pública) até o primeiro acesso; a senha nunca entra em resposta, log ou auditoria.
- **Cobertura.** Testes de integração e de Rules rodam no Docker (`Dockerfile.rules-test`); a UI de gestão e a regressão no navegador pertencem à Spec 28.
