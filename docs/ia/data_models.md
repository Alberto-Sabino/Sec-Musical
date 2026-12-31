# Modelos de dados

Campos conforme `firestore.rules`, `storage.rules`, `functions/usuarios/*` e os casos de uso. O contrato completo está em `docs/master/documento-tecnico-mestre-portal-musical-mvp.md`. Campos que as Rules não citam podem existir e não estão listados aqui.

```mermaid
erDiagram
    SETORES ||--o{ USUARIOS : "ids_setor"
    SETORES ||--o{ ARQUIVOS : "id_setor"
    SETORES ||--o{ SOLICITACOES : "id_setor"
    USUARIOS ||--o{ SOLICITACOES : "id_solicitante"
    USUARIOS ||--o{ FCM_IDS : "subcoleção"
    USUARIOS ||--o{ AUDITORIA_USUARIO : "subcoleção"
    ARQUIVOS ||--o{ AUDITORIA_ARQUIVO : "subcoleção"
    SOLICITACOES ||--o{ AUDITORIA_SOLICITACAO : "subcoleção"
    USUARIOS ||--o{ USUARIOS_OPERACOES : "alvo_uid"
    GOVERNANCA ||--|| USUARIOS : "conta gestores ativos"
```

## `usuarios/{uid}`

| Campo | Tipo | Notas |
| --- | --- | --- |
| `id_usuario` | string | Igual ao uid. Gravado na criação |
| `ativo` | boolean | Inativo é negado em todas as Rules |
| `ids_setor` | array de string | Vínculos. Não editável após criação pelo módulo de usuários |
| `capabilities` | mapa string → boolean | Dez chaves oficiais. Ausente = false |
| `nome_completo`, `email`, `celular`, `cargo`, `comum_congregacao` | string | `cargo` é só rótulo. `comum_congregacao` é copiado para a solicitação |
| `primeiro_acesso` | boolean | `true` limita o usuário a `alterar-senha` e `perfil` |
| `sessao_valida_desde` | número (segundos) | Barreira de sessão. Documento sem o campo é negado pelas Rules |
| `operacao_pendente` | string ou null | `id_operacao` em andamento. Bloqueia nova operação sobre o alvo |
| `data_criacao`, `data_atualizacao` | timestamp | `data_atualizacao` serve também de versão otimista (`versaoDoDocumento`, formato `segundos.nanossegundos`) |

Subcoleções: `auditoria/{evento}` (só Admin SDK, ações `criado`, `aplicada`, `concluida`, `abandonada`, `cadastro_editado`) e `fcm_ids/{fid}` com o único campo `data_atualizacao`.

## Capabilities

`biblioteca_ler_publicos`, `biblioteca_ler_privados`, `biblioteca_gerenciar_setor`, `biblioteca_gerenciar_global`, `solicitacoes_criar`, `solicitacoes_ver_proprias`, `solicitacoes_ver_setor`, `solicitacoes_agir_setor`, `usuarios_ver`, `usuarios_gerenciar`.

Custom claims espelhados no token (`functions/claims.js` → `extrairClaims`): `ativo`, `ids_setor`, `caps` (lista das capabilities em `true`).

### Presets (matriz de partida)

| Preset | Capabilities ativadas |
| --- | --- |
| `master` | Todas de biblioteca (leitura, gerenciar setor e global), `solicitacoes_ver_proprias`, `ver_setor`, `agir_setor`, `usuarios_ver`, `usuarios_gerenciar` |
| `admin` | Igual ao master, sem as de usuários |
| `subadmin` | Biblioteca (leitura e gerenciar setor) e solicitações `ver_proprias`, `ver_setor`, `agir_setor` |
| `user` | `biblioteca_ler_publicos`, `solicitacoes_criar`, `solicitacoes_ver_proprias` |
| `readonly` | `biblioteca_ler_publicos`, `solicitacoes_ver_setor` |

## `setores/{id}`

`nome`, `ativo`. Leitura só por quem pertence ao setor.

## `arquivos/{id}`

| Campo | Notas |
| --- | --- |
| `escopo` | `global` ou `setor`. Ausente é tratado como `setor` |
| `id_setor` | Obrigatório em `setor`. **Ausente** em `global` (as Rules exigem) |
| `arquivo_privado` | `false` público, `true` privado. Ausente é público |
| `tipo` | `circulares`, `topicos`, `metodos`, `planos_aula`, `provas`, `modelos`, `outros` |
| `titulo` | Nome exibido |
| `extensao_arquivo`, `tamanho_bytes` | `pdf`, `xlsx` ou `docx`, e tamanho do binário |
| `id_usuario` | Autor, deve ser o uid na criação |
| `id_nuvem` | Caminho no Storage |
| `data_inclusao`, `data_atualizacao` | `data_atualizacao` é usada nos índices |

Auditoria do arquivo: `acao` (`criado`, `atualizado`, `removido`), `id_usuario`, `data`.

Caminho no Storage (`bibliotecaCaminhos.js`): `biblioteca/{id_setor}/nivel_1|nivel_2/{id_arquivo}.{ext}` ou `biblioteca_global/nivel_1|nivel_2/...`. `nivel_2` quando `arquivo_privado === true`.

## `solicitacoes/{id}`

| Campo | Notas |
| --- | --- |
| `id_setor`, `id_solicitante`, `nome_solicitante` | Imutáveis após a criação |
| `comum_congregacao` | Deve igualar o do solicitante na criação. Imutável |
| `tipo` | `avaliacao_exame`, `ingresso_gem`, `troca_instrumento`, `compra_manutencao`, `transferencia`, `novo_colaborador` |
| `nome_beneficiario`, `descricao` | Strings não vazias |
| `status` | `em_aberto`, `em_andamento`, `concluida`, `cancelada` |
| `id_responsavel`, `nome_responsavel` | Vazios na criação. Preenchidos ao assumir |
| `conclusao` | Texto da resposta. Nasce vazio. Só muda na transição `em_andamento` → `em_andamento` |
| `id_nuvem` | Caminho do anexo final (`solicitacoes/{id_setor}/{id_solicitante}/{id_solicitacao}/resposta.pdf`). Vazio na criação |
| `data_solicitacao`, `data_atualizacao` | Usadas nos índices |

Subcoleção `auditoria/{evento}`: `acao` (`criada`, `editada`, `cancelada`, `assumida`, `respondida`, `anexo_final`, `concluida`, `anexo_visualizado`), `id_usuario`, `status_anterior`, `status_novo`. Append-only.

## `governanca/usuarios`

`total_gestores_ativos`. Mantido nas transações que mudam gestores. Sustenta a regra do último gestor. Só Admin SDK.

## `usuarios_operacoes/{id_operacao}`

`tipo` (`criar`, `editar`, `status`), `executor_uid`, `alvo_uid` (nulo na criação até a conta existir), `email_normalizado` (só na criação), `hash_payload`, `estado`, `tentativas`, `criado_em`, `atualizado_em`. O `id_operacao` é um UUID gerado no cliente (`gerarIdOperacao`).

Estados: `intencao` → `auth_criada` → `documento_ok` → `concluida`, com desvios `falhou` e `incerta` (após `LIMITE_TENTATIVAS` = 3 falhas de sincronização).
