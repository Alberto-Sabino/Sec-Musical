# Fluxos principais

## Login e sessão

```mermaid
sequenceDiagram
    participant U as Usuário
    participant S as usarSessao
    participant A as Auth
    participant F as Firestore
    U->>S: login(email, senha)
    S->>A: autenticar
    A-->>S: ID token
    S->>F: observa usuarios/uid
    F-->>S: contexto (capabilities, ids_setor, primeiro_acesso)
    S-->>U: rota inicial, ou alterar-senha se primeiro_acesso
```

Enquanto o documento do usuário muda, `observarSessaoDoUsuario` compara com `auth_time` (`decidirEncerramentoPorSnapshot`). Se a barreira `sessao_valida_desde` ultrapassou o token, a sessão é encerrada e a tela vai ao login.

## Solicitação

```mermaid
stateDiagram-v2
    [*] --> em_aberto: solicitante cria
    em_aberto --> em_aberto: solicitante edita
    em_aberto --> cancelada: solicitante ou admin cancela
    em_aberto --> em_andamento: admin assume
    em_andamento --> em_andamento: responsável responde ou anexa
    em_andamento --> concluida: responsável conclui
    em_andamento --> cancelada: responsável cancela
    concluida --> [*]
    cancelada --> [*]
```

- Solicitante só edita e cancela enquanto `em_aberto`.
- Depois de assumida, **só o responsável** (`id_responsavel`) altera a solicitação.
- O admin nunca altera `nome_solicitante`, `nome_beneficiario` nem `descricao`.
- Cada ação grava auditoria. Visualizar o anexo final grava `anexo_visualizado` (só o solicitante, com a solicitação concluída).
- `assumir` usa transação (`assumirComTransacao`).

## Operação sensível de usuário

Criar, editar permissões ou setores de conta e ativar ou desativar passam por `executarOperacaoSensivel`. O objetivo é manter Firestore e Auth coerentes mesmo se a função cair no meio.

```mermaid
sequenceDiagram
    participant C as Cliente
    participant F as Função
    participant DB as Firestore
    participant AU as Auth
    C->>F: id_operacao (UUID), tipo, versão, mudanças
    F->>DB: transação 1: valida executor, escopo, versão, autoproteção; cria operação (intencao); marca operacao_pendente; avança sessao_valida_desde
    F->>DB: transação 2: aplica mudanças, atualiza governança, auditoria, estado documento_ok
    F->>AU: sincroniza e-mail, claims, revoga refresh tokens, habilita ou desabilita
    F->>DB: transação 3: limpa operacao_pendente, estado concluida, auditoria
    F-->>C: id_usuario, estado, versão
```

Propriedades que importam ao mexer neste código:

- **Idempotência**: reenviar o mesmo `id_operacao` com o mesmo `hash_payload` e o mesmo executor retorna a operação existente. Payload ou executor diferente gera `conflito-idempotencia`.
- **Versão otimista**: `versao` precisa bater com `data_atualizacao` do alvo, senão `conflito-versao`.
- **Erro de domínio antes de aplicar** abandona a operação (`abandonarOperacao`) e libera `operacao_pendente`.
- **Falha ao sincronizar a conta** incrementa `tentativas`. Ao chegar a 3, o estado vira `incerta` e o cliente recebe `resultado-incerto`. Retomar é `usuariosOperacao` com `retomar: true`.
- **Invariantes de gestor**: o executor não pode remover a própria gestão (`auto-protecao`) e o total de gestores ativos nunca cai abaixo de 1 (`ultimo-gestor`).
- **Escopo**: alvo precisa compartilhar ao menos um setor com o executor. Novos setores de uma criação devem estar dentro dos setores do executor e sem repetição.

### Criação de usuário

Ordem em `criar.js`, com cada etapa deixando um estado recuperável em `usuarios_operacoes`:

```mermaid
stateDiagram-v2
    [*] --> intencao: valida cadastro, setores ativos e dentro do escopo; e-mail livre
    intencao --> auth_criada: conta criada no Auth, desabilitada, com senha provisória
    auth_criada --> documento_ok: grava usuarios/uid e soma à governança
    documento_ok --> concluida: sincroniza claims, revoga tokens, habilita a conta
    documento_ok --> incerta: 3 falhas de sincronização
    intencao --> falhou: e-mail já existe
```

- A senha provisória é fixa no código (`SENHA_PROVISORIA`). O usuário entra com `primeiro_acesso` e precisa trocá-la.
- Se a operação parar em `auth_criada` e o documento já existir, o resultado é `requer-intervencao-manual`.
- O e-mail é checado antes (`exigirEmailDisponivel`) e a recusa vira `email-em-uso`.

### Edição em dois caminhos

- **Cadastro** (`nome_completo`, `celular`, `comum_congregacao`, `cargo`): transação única, com versão otimista, escopo e `operacao_pendente` verificados, e auditoria `cadastro_editado`.
- **Sensível** (`email`, `capabilities`, `ativo`): máquina de estados acima. Avança a barreira de sessão do alvo.

## Bootstrap de governança

`bootstrap.js` planeja: preenche `sessao_valida_desde` (0) e `operacao_pendente` (null) em documentos legados e compara o total de gestores com `governanca`. Deve rodar antes de publicar as Rules novas, porque documentos sem `sessao_valida_desde` são negados. Roteiro: `docs/guias/gestao-usuarios-operacao.md`.

## Notificação de solicitação

Eventos que notificam (`classificarEvento`):

| Evento | Quando | Destinatários |
| --- | --- | --- |
| `criada` | Solicitação criada com status `em_aberto` | Administradores ativos do setor com `solicitacoes_agir_setor` (até 500) |
| `assumida` | `em_aberto` → `em_andamento` | Solicitante |
| `concluida` | `em_andamento` → `concluida` | Solicitante |

Cancelamento e edição não notificam.

1. Trigger recebe criação ou atualização.
2. `classificarEvento` decide se a transição notifica. Sem transição aprovada, ignora.
3. Evento antigo (`eventoExpirado`) é ignorado, para o retry não reenviar push velho.
4. `processarEvento` resolve destinatários (admins elegíveis do setor ou solicitante), lê os FIDs, monta a mensagem, divide em lotes e envia com concorrência limitada.
5. FIDs inválidos são removidos de todos os donos.
6. Falha transitória lança erro e o runtime reentrega. Nunca grava em `solicitacoes` a partir do trigger.

Novo evento notificável: atualizar a matriz da Spec 25, `classificarEvento` e os testes.

## Ciclo FCM no cliente

`notificacoesFcm.js` é um módulo puro com portas injetadas e fases. `App.vue` o dirige por um único valor (o UID). Não chame `register()` em watcher de rota, em render ou no callback de token. No logout, `encerrarNotificacoesNoLogout` remove o FID. Clique na notificação: `destinoNotificacao.decidirDestino` valida o ID e abre a solicitação, guardando como pendente se a sessão ainda não carregou.

## Upload de arquivo

`regrasUpload.js` valida extensão e tamanho no cliente. Biblioteca: PDF, XLSX e DOCX, 2 MB por padrão e 50 MB para o tipo `metodos`. Solicitações: PDF até 2 MB. As Storage Rules repetem MIME e extensão, mas o teto da biblioteca nelas é 50 MB para todos os tipos, então o limite de 2 MB dos demais tipos existe só no cliente. O caminho vem de `bibliotecaCaminhos.js`. Ao mudar visibilidade ou escopo, o binário é movido (`sincronizarBinario`).

## Listagens

- **Solicitações** (minhas e fila): o cliente carrega a lista do escopo e filtra, ordena (mais recente primeiro) e pagina em memória (15 por página). Padrão: `em_aberto` e `em_andamento`. Mudar filtro volta à página 1.
- **Usuários**: servidor ordena e pagina por cursor (15 por página na tela). Mudar ordenação ou busca zera a pilha de cursores. Respostas antigas são descartadas.
- **Biblioteca**: consulta por setor ativo e por escopo global, unindo e removendo duplicatas no repositório. Quem não vê privados filtra `arquivo_privado == false`.

## Primeiro acesso

`primeiro_acesso == true` restringe a `alterar-senha` e `perfil`. Ao trocar a senha, `concluirPrimeiroAcesso` grava `primeiro_acesso: false`, a única escrita do cliente em `usuarios`.

## Testes e publicação

```mermaid
graph LR
    U[npm run test:unit] --> P[puros e portas falsas]
    R[test:rules] --> EM[emuladores Firestore e Storage]
    I[test:integracao] --> EM2[emuladores Auth e Firestore]
    D[Docker rules-test] --> R
    D --> I
```

Publicação: `docs/guias/gestao-usuarios-operacao.md`. Estado do que já está em produção: `docs/decisoes/status-execucao.md`.
