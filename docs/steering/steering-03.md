# Steering 03 — Dados, autorização e segurança

## Objetivo
Manter toda implementação aderente ao contrato de dados, às regras de acesso e ao modelo de segurança oficial do MVP.

## Fonte de verdade
Usar como referência principal:
- o documento técnico mestre (contrato de dados e segurança);
- as specs de domínio e de segurança (`docs/specs/`);
- as regras publicadas (`firestore.rules` e `storage.rules`).

## Princípios obrigatórios
- negar tudo por padrão;
- liberar apenas o necessário;
- não confiar na interface para segurança;
- tratar o documento do usuário como fonte real de perfil e setor;
- impedir elevação de privilégio pelo cliente;
- manter coerência entre Firestore, Storage e `id_nuvem`.

## Coleções oficiais
- `usuarios`
- `setores`
- `arquivos`
- `solicitacoes`
- `governanca` e `usuarios_operacoes` (só servidor, Spec 27)

## Subcoleções oficiais
- `arquivos/{id_arquivo}/auditoria`
- `solicitacoes/{id_solicitacao}/auditoria`
- `usuarios/{id_usuario}/auditoria` (só servidor, Spec 27)
- `usuarios/{id_usuario}/fcm_ids` (Spec 25): documento por instalação, ID = FID, único campo `data_atualizacao`

## Campos estruturais que não podem ser inventados sem aprovação
### `usuarios`
- `id_usuario`
- `nome_completo`
- `email`
- `celular`
- `comum_congregacao`
- `cargo`
- `ativo`
- `ids_setor`
- `capabilities`
- `primeiro_acesso`
- `sessao_valida_desde` (Spec 27)
- `operacao_pendente` (Spec 27)
- `data_criacao`
- `data_atualizacao`

### `arquivos`
- `id_arquivo`
- `id_setor`
- `escopo`
- `tipo`
- `titulo`
- `arquivo_privado`
- `id_nuvem`
- `id_usuario`
- `data_inclusao`
- `data_atualizacao`

### `solicitacoes`
- `id_solicitacao`
- `id_setor`
- `id_solicitante`
- `nome_solicitante`
- `comum_congregacao`
- `nome_beneficiario`
- `id_responsavel`
- `nome_responsavel`
- `tipo`
- `status`
- `descricao`
- `conclusao`
- `id_nuvem`
- `data_solicitacao`
- `data_atualizacao`

## Valores técnicos oficiais
### `capabilities` (autorização) - chaves booleanas: `biblioteca_ler_publicos`, `biblioteca_ler_privados`, `biblioteca_gerenciar_setor`, `biblioteca_gerenciar_global`, `solicitacoes_criar`, `solicitacoes_ver_proprias`, `solicitacoes_ver_setor`, `solicitacoes_agir_setor`, `usuarios_ver`, `usuarios_gerenciar`
### `arquivo_privado` - `false` = público - `true` = privado ### `status` - `em_aberto`
- `em_andamento`
- `concluida`
- `cancelada`

## Regras críticas de autorização
### Setores
- leitura de `setores` permitida a usuário autenticado e ativo que pertence ao setor;
- serve apenas para exibir o nome do setor (em vez do `id`) na interface;
- cliente não escreve em `setores`.

### Usuário
- lê apenas o próprio documento em `usuarios`;
- no primeiro acesso, conclui a troca obrigatória de senha marcando `primeiro_acesso` de `true` para `false` no próprio documento — única escrita permitida no documento `usuarios/{uid}`, sem alterar nenhum outro campo;
- cria, atualiza e remove apenas os próprios documentos em `usuarios/{uid}/fcm_ids/{fid}` (FID com até 128 caracteres `A-Za-z0-9_-`, único campo `data_atualizacao` igual ao horário do servidor; criar e atualizar exigem usuário ativo; remover é sempre permitido ao dono); não lê essa subcoleção;
- lê os arquivos públicos do próprio setor e os arquivos públicos globais;
- cria solicitação apenas no próprio setor;
- lê apenas as próprias solicitações;
- edita ou cancela apenas enquanto `em_aberto`;
- não define `id_responsavel`;
- não grava `id_nuvem` na solicitação;
- baixa o anexo final apenas das próprias solicitações; ninguém mais o lê;
- registra a auditoria `anexo_visualizado` (append-only) após baixar com sucesso o anexo final da própria solicitação `concluida` com `id_nuvem` — nenhum outro perfil pode gravar esse evento.

### Admin
- lê apenas o próprio documento de usuário;
- opera apenas nos setores presentes em `ids_setor`;
- cria, atualiza e remove arquivos de setor do próprio contexto;
- cria, atualiza e remove arquivos globais apenas com `biblioteca_gerenciar_global`;
- vê a fila de solicitações do setor ativo;
- assume, responde, anexa e conclui solicitações do próprio setor;
- uma vez assumida a solicitação, apenas o responsável que a assumiu pode alterá-la;
- não lê o anexo final da solicitação (restrito ao solicitante);
- não opera fora dos setores aos quais pertence.

### Somente leitura (preset `readonly`, Spec 26)
- consulta a Biblioteca pública permitida (`biblioteca_ler_publicos`) e a fila, o detalhe, o comentário/resposta e o histórico das solicitações dos setores vinculados (`solicitacoes_ver_setor`);
- não cria solicitações, não age sobre elas (assumir, comentar, anexar, concluir, cancelar), não grava histórico e não gerencia nem envia arquivos;
- não lê o anexo final (restrito ao solicitante) nem arquivos privados;
- pode alternar entre os setores vinculados; não acessa setores não vinculados.

## Presets de capabilities (Spec 26)
Cinco combinações iniciais nomeadas (`master`, `admin`, `subadmin`, `user`, `readonly`), definidas em `src/enums/presets.js` (fonte única; matriz em `docs/specs/spec-26-presets-capabilities.md` §3). Separação de conceitos:
- `cargo`: rótulo informativo; não autoriza;
- preset: cópia inicial de um mapa de capabilities; **não é persistido** (nem no usuário nem nos claims) e não é inferido de um mapa existente;
- `capabilities` efetivas (`usuarios/{uid}.capabilities`): definem o acesso configurável;
- `ids_setor`: delimita o escopo setorial. `master` não é bypass e opera apenas os setores vinculados.
- `admin` inclui `biblioteca_gerenciar_global`; `subadmin` não. Alterar a definição de um preset não modifica usuários existentes.
- Combinações personalizadas são ajustadas manualmente no Firestore + sincronização de claims (`docs/guias/claims-e-sincronizacao.md` §7). `usuarios_ver` (lista) e `usuarios_gerenciar` (lista, detalhe, criação, edição, situação) dão acesso ao módulo `/usuarios` (Specs 27 e 28), sempre limitado aos setores em comum com o executor.

## Sessão e gestão de usuários (Spec 27)
- `usuarios/{uid}.sessao_valida_desde` (segundos Unix) é a barreira de sessão: Firestore e Storage só aceitam token com `auth_time` estritamente maior. Documento sem o campo nega o acesso.
- `usuarios/{uid}.operacao_pendente` (`id_operacao` ou `null`) bloqueia novas operações sobre o usuário.
- `governanca/usuarios`, `usuarios_operacoes` e `usuarios/{uid}/auditoria` só são acessados por Cloud Functions (Admin SDK); o cliente nunca lê nem escreve.
- Operações administrativas (criar, editar, ativar/desativar) existem apenas como callables `usuarios*`, que autorizam pelo **documento atual** do executor, nunca por `caps` do token.
- Callables `usuarios*` e `syncClaimsFromUsuario` rodam com escopo decidido em `functions/usuarios/escopo.js` (ao menos um setor em comum; na criação, setores do alvo dentro dos do executor); `ids_setor` não é editável em usuário existente. Detalhes: `docs/guias/gestao-usuarios-operacao.md`.

## Contrato oficial de `id_nuvem` ### Biblioteca - `biblioteca/{id_setor}/nivel_1/{id_arquivo}.pdf|.xlsx|.docx`
- `biblioteca/{id_setor}/nivel_2/{id_arquivo}.pdf|.xlsx|.docx`

### Biblioteca Global
- `biblioteca_global/nivel_1/{id_arquivo}.pdf|.xlsx|.docx`
- `biblioteca_global/nivel_2/{id_arquivo}.pdf|.xlsx|.docx`

### Solicitações
- `solicitacoes/{id_setor}/{id_solicitante}/{id_solicitacao}/resposta.pdf`

## Autorização por camada
O Firestore autoriza pelo documento `usuarios/{uid}`, lido pelas próprias regras,
usando exclusivamente o mapa `capabilities` (Spec 23). Ausência de chave/mapa =
não permitido. O Storage autoriza por Custom Claims no token (`ativo`, `ids_setor`,
`caps` — lista de strings de capabilities), porque as regras de Storage não leem o
Firestore. Os claims espelham o documento `usuarios/{uid}` (a Cloud Function deriva
`caps` do mapa `capabilities`): provisionados pela sincronização oficial em
produção e injetados pelo seeder no ambiente local, de modo que desenvolvimento e
produção usam a mesma versão de regra. Não há mais `nivel_acesso`/`admin_global`.

O Cloud Storage de **produção** e suas regras estão **ativos e validados**
(Billing/Blaze ativo). Em desenvolvimento, as operações de arquivo são reais
contra o Storage emulator local; em produção, contra o Cloud Storage real —
respeitando o mesmo contrato de dados e o formato oficial de `id_nuvem`.

## Fluxos críticos obrigatórios
### Cadastro de arquivo
1. gerar `id_arquivo`
2. montar `id_nuvem`
3. enviar para Storage
4. persistir documento em `arquivos`
5. registrar auditoria mínima

### Assumir solicitação
1. ler solicitação
2. verificar `status = em_aberto`
3. usar transação
4. gravar `status = em_andamento`
5. gravar `id_responsavel`

### Anexo final da solicitação
1. montar `id_nuvem`
2. enviar arquivo ao Storage
3. atualizar `id_nuvem`
4. gravar `conclusao`, se houver
5. concluir solicitação

## Regras para o Kiro
- não adicionar campos extras por conveniência;
- não usar URL pública persistida no banco;
- não flexibilizar transições de status;
- não permitir upload por Usuário em solicitações no MVP;
- não mover responsabilidade de segurança para o frontend.

## Resultado esperado
Toda implementação deve manter isolamento por perfil e setor, consistência de dados e segurança real desde a infraestrutura.
