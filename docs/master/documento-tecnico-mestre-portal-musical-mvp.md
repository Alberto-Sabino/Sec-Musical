# Documento técnico mestre — Secretaria Musical MVP

## 1. Objetivo deste documento
Consolidar em uma única referência a visão funcional, técnica, operacional e de segurança do MVP do **Secretaria Musical**, usando como base as notas já aprovadas no workspace.

Este documento deve servir para:
- alinhar produto, operação e desenvolvimento;
- orientar execução assistida por IA;
- apoiar o setup técnico do projeto;
- reduzir ambiguidades antes da implementação;
- facilitar onboarding e manutenção futura.

---

## 2. Contexto do problema
Hoje, parte importante da comunicação entre **Encarregados** e **Secretários Musicais** acontece de forma dispersa, principalmente por WhatsApp, conversas diretas e circulação manual de documentos.

Isso gera:
- dúvidas simples e recorrentes chegando individualmente aos Secretários;
- documentos espalhados em grupos e conversas privadas;
- risco de uso de versões antigas ou desatualizadas;
- baixa rastreabilidade das solicitações operacionais;
- ausência de um local único para consulta, acompanhamento e devolutiva.

O problema principal não é apenas armazenar arquivos, mas **centralizar a informação oficial e organizar o fluxo operacional entre Encarregados e Secretários**.

---

## 3. Objetivo do MVP
Criar um **portal web simples, mobile-first e escalável**, acessado preferencialmente por celular, para centralizar:

1. **Biblioteca de conteúdos oficiais** da parte musical;
2. **Solicitações operacionais** feitas pelos Encarregados;
3. **Devolutiva organizada** dos Secretários dentro do próprio sistema.

### Critérios de sucesso do MVP
O MVP será considerado bem-sucedido quando houver:
- redução perceptível de dúvidas simples enviadas por WhatsApp;
- uso do portal como fonte principal de documentos oficiais;
- centralização das solicitações por setor;
- acompanhamento simples do fluxo por parte do Secretário;
- capacidade do Encarregado de consultar status e baixar a devolutiva final.

---

## 4. Perfis e modelo de operação
### 4.1 Usuário
Representa o **Encarregado local ou regional**.

### 4.2 Admin
Representa o **Secretário Musical**.

### 4.3 Regra de precedência
Se uma pessoa acumular, na prática, os dois papéis, no sistema ela será cadastrada **somente como Admin**.

### 4.4 Regra de setores
- Um usuário pode ter **um ou mais setores** vinculados (`ids_setor`); o escopo setorial vem dos vínculos, não do cargo nem do preset.
- Na interface, opera-se com **um setor ativo por vez**, para simplificar navegação, consultas e regras.
- **Qualquer usuário com mais de um setor vinculado** pode alternar o setor ativo (Spec 26); com um só, ele permanece ativo e não há seletor. Uma escolha nunca sai dos vínculos. Trocar de setor não concede leitura nem escrita.

---

## 5. Escopo funcional do MVP
O MVP possui **dois módulos principais**.

### 5.1 Biblioteca
Função: centralizar documentos oficiais da parte musical.

Tipos iniciais:
- circulares
- topicos
- metodos - planos_aula - provas - modelos - outros Funcionalidades: - listar arquivos permitidos; - filtrar por tipo; - baixar arquivo; - permitir ao Admin cadastrar, atualizar e remover arquivos; - permitir auditoria básica de alterações. ### 5.2 Solicitações Função: organizar pedidos operacionais e a devolutiva correspondente. Tipos iniciais: - avaliacao_exame
- ingresso_gem
- troca_instrumento
- compra_manutencao
- transferencia
- novo_colaborador

Status:
- em_aberto - em_andamento
- concluida
- cancelada

Funcionalidades do Usuário:
- criar solicitação;
- listar as próprias solicitações;
- editar enquanto estiver em aberto;
- cancelar enquanto estiver em aberto;
- baixar anexo final ao concluir.

Funcionalidades do Admin:
- ver fila do setor;
- filtrar por status;
- assumir solicitação em aberto;
- registrar comentário público;
- anexar arquivo final único;
- concluir ou cancelar a solicitação.

---

## 6. Regras de negócio principais
### Biblioteca
- Todo usuário autenticado vê apenas os documentos compatíveis com seu perfil e setor.
- Arquivos restritos só são visíveis para Admin.
- Somente Admin pode cadastrar, atualizar e remover arquivos.

### Solicitações
- Toda solicitação nasce como `em_aberto`.
- O Usuário só vê as próprias solicitações.
- O Usuário só pode editar ou cancelar enquanto a solicitação estiver `em_aberto`.
- O Admin só pode ver e tratar solicitações de setores aos quais está vinculado.
- A solicitação terá **um único anexo final** no MVP.

### Transições válidas de status
#### Usuário
- `em_aberto -> em_aberto`
- `em_aberto -> cancelada`

#### Admin
- `em_aberto -> em_andamento`
- `em_andamento -> concluida`
- `em_aberto -> cancelada`
- `em_andamento -> cancelada`

---

## 7. Páginas mínimas do MVP
- login
- início
- biblioteca
- detalhe de arquivo
- minhas solicitações
- nova solicitação
- detalhe da solicitação
- fila do admin
- detalhe administrativo da solicitação
- cadastro/edição de arquivo
- alterar senha e perfil (`/alterar-senha`, `/perfil`) e recuperação de senha (`/esqueci-senha`, `/redefinir-senha`)
- gestão de usuários (`/usuarios`; Specs 27 e 28), por capability

---

## 8. Arquitetura técnica escolhida
A solução será construída com arquitetura simples baseada em **Vue + Firebase**, evitando backend tradicional no fluxo principal do MVP.

### Stack principal
- **Vue** (com Vue Router e Vite) para interface
- **Firebase Authentication** para login e sessão
- **Cloud Firestore** para dados
- **Cloud Storage** para arquivos
- **Firebase Hosting** para publicação
- **Cloud Functions** (Node 22) para lógica privilegiada: sincronização de claims, envio de notificações e gestão de usuários
- **Firebase Cloud Messaging (Web)** para notificações push
- **Firebase Security Rules** para autorização
- **Firebase Emulator Suite** para desenvolvimento e testes locais
- **Git** para versionamento
- **Firebase CLI** para deploy e configuração

### Decisão central
No MVP:
- o upload e o download acontecem pela própria aplicação;
- Firestore e Storage são tratados como parte central da arquitetura;
- a segurança não depende apenas da interface;
- não haverá backend tradicional obrigatório para o fluxo principal.

### Cloud Functions
| Função | Tipo | Região | Estado |
|---|---|---|---|
| `syncClaimsFromUsuario` | callable; sincroniza Custom Claims (Spec 17/23) | `us-central1` | publicada |
| `usuariosListar`, `usuariosSetoresElegiveis`, `usuariosDetalhar`, `usuariosCriar`, `usuariosEditar`, `usuariosAlterarStatus`, `usuariosOperacao` | callables de gestão de usuários (Spec 27), em `functions/usuarios/`; autorizam pelo documento atual do executor, com escopo por setor em comum (`functions/usuarios/escopo.js`) | `southamerica-east1` | implementadas, **não publicadas** |
| `notificarSolicitacaoCriada`, `notificarSolicitacaoAtualizada` | triggers de `solicitacoes`; enviam push FCM por FID quando a solicitação é criada, assumida ou concluída (Spec 25) | `southamerica-east1` (a do Firestore) | implementadas, **não publicadas** |

As funções de notificação não escrevem em `solicitacoes` e não criam coleção de auditoria de envios. O estado vivo de publicação fica em `docs/decisoes/status-execucao.md`.

### Quando adicionar novas Cloud Functions
Somente se houver necessidade real de:
- lógica privilegiada adicional;
- rotinas agendadas;
- integrações externas;
- saneamento automático de dados órfãos.

---

## 9. Contrato de dados consolidado
### Coleção `usuarios`
Campos principais:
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
- `sessao_valida_desde`
- `operacao_pendente`
- `data_criacao`
- `data_atualizacao`

> `capabilities` (mapa booleano, Spec 22/23) é a **única** fonte de autorização
> por perfil. Chaves oficiais: `biblioteca_ler_publicos`, `biblioteca_ler_privados`,
> `biblioteca_gerenciar_setor`, `biblioteca_gerenciar_global`, `solicitacoes_criar`,
> `solicitacoes_ver_proprias`, `solicitacoes_ver_setor`, `solicitacoes_agir_setor`,
> `usuarios_ver`, `usuarios_gerenciar`. Ausência de chave/mapa = `false`. As
> Firestore Rules autorizam lendo `capabilities`; as Storage Rules autorizam pela
> claim `caps` (lista de strings derivada do mesmo mapa) + `ids_setor` + `ativo`.
> Não há mais `nivel_acesso`/`admin_global` (removidos no hard cut da Spec 23).

> **Gestão de usuários (Spec 27):** o documento ganha `sessao_valida_desde` (barreira de
> sessão; token só vale com `auth_time` maior) e `operacao_pendente`. Coleções só do
> servidor: `governanca/usuarios` (total de gestores ativos), `usuarios_operacoes`
> (idempotência e estados) e `usuarios/{uid}/auditoria`. As operações administrativas são
> callables `usuarios*` em `southamerica-east1`; `syncClaimsFromUsuario` exige
> `usuarios_gerenciar`. Ver `docs/guias/gestao-usuarios-operacao.md`.

> **Presets (Spec 26):** `src/enums/presets.js` define cinco combinações iniciais
> (`master`, `admin`, `subadmin`, `user`, `readonly`). Aplicar um preset copia o mapa
> para o usuário; nome, origem ou versão do preset **não são persistidos** e nunca
> autorizam. Detalhes e matriz: `docs/specs/spec-26-presets-capabilities.md` e `docs/steering/steering-03.md`.

> `cargo` (string, Spec 23) é apenas rótulo de exibição do perfil (ex.: "Secretário
> Musical", "Encarregado Local"); **não autoriza** nada.

> `primeiro_acesso` (booleano, Spec 20) força a troca da senha padrão no primeiro
> login. Enquanto `true`, o usuário só acessa `/alterar-senha` e `/perfil`, sem
> barra inferior nem botão "← Voltar"; qualquer outra rota autenticada redireciona
> para `/alterar-senha`. Ao trocar a senha com sucesso, o próprio usuário marca
> `primeiro_acesso = false`, a sessão é encerrada e ele volta ao login. Ausência
> do campo em legados é tratada como `false`. As regras do Firestore permitem ao
> usuário apenas a transição `true → false` do próprio documento (nenhum outro
> campo), mantendo bloqueada toda a demais escrita em `usuarios`.

### Subcoleção `usuarios/{id_usuario}/fcm_ids/{fid}` (Spec 25)
Uma instalação de browser por documento; o ID do documento é o Firebase Installation
ID (FID). Campo único: `data_atualizacao` (timestamp do servidor). O usuário cria,
atualiza e remove apenas os próprios documentos; o cliente não lê essa subcoleção. A
Cloud Function de notificações a lê via Admin SDK e remove o documento quando o FCM
informa que o FID não está mais registrado. Nenhum campo novo no documento
`usuarios/{id_usuario}`, que continua sem escrita pelo cliente (exceto
`primeiro_acesso`).

### Coleção `setores`
Campos principais:
- `id_setor`
- `nome`
- `ativo`
- `data_criacao`
- `data_atualizacao`

### Coleção `arquivos`
Campos principais:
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

> `escopo` define o alcance do arquivo: `setor` (recortado por `id_setor`) ou
> `global` (visível em todos os setores, do sistema). Arquivos globais não gravam
> `id_setor` e só podem ser criados, alterados ou removidos por quem tem a
> capability `biblioteca_gerenciar_global`. Arquivos sem o campo são tratados como
> `setor`.

> `arquivo_privado` (booleano, Spec 23) define a visibilidade: `false` = público
> (caminho `nivel_1`, exige `biblioteca_ler_publicos`); `true` = privado (caminho
> `nivel_2`, exige `biblioteca_ler_privados`). Default operacional `false`.
> Substitui o antigo `nivel_acesso` do arquivo.

### Coleção `solicitacoes`
Campos principais:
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

> `nome_solicitante` e `nome_responsavel` são campos de exibição (denormalizados):
> gravados na criação (solicitante) e ao assumir (responsável). Evitam expor `id`
> na interface e mantêm a leitura de `usuarios` restrita ao próprio documento.
>
> `comum_congregacao` (exibido na interface como "Comum Congregação") é um valor fixo
> atribuído ao usuário em `usuarios` e **denormalizado** na solicitação na criação
> (mesmo padrão de `nome_solicitante`). É **obrigatório** e **imutável** após a criação.
> A regra de segurança exige que o valor gravado seja igual ao do documento do próprio
> solicitante. Visível ao solicitante e ao admin do setor.
>
> `nome_beneficiario` (exibido na interface como "Pessoa afetada") identifica o músico
> ou instrutor para quem a ficha é gerada. É **obrigatório** na criação e **imutável**
> depois (nem solicitante nem responsável podem alterá-lo).
>
> `descricao` é o texto do solicitante (obrigatório na criação). Só pode ser editado
> enquanto a solicitação está `em_aberto`.
>
> `conclusao` é a resposta do responsável. Nasce vazia, só pode ser gravada/alterada
> enquanto `em_andamento` e é exibida ao solicitante apenas quando a solicitação está
> `concluida`. Ao concluir, cancelar ou assumir, o valor de `conclusao` é imutável.

### Subcoleções de auditoria
- `arquivos/{id_arquivo}/auditoria`
- `solicitacoes/{id_solicitacao}/auditoria`
- `usuarios/{id_usuario}/fcm_ids` (registro de instalações FCM, Spec 25)
- `usuarios/{id_usuario}/auditoria` (só servidor, Spec 27)

> A auditoria de solicitações é append-only (`acao`, `id_usuario`,
> `status_anterior`, `status_novo`, `data`) e registra os eventos do fluxo
> (`criada`, `editada`, `assumida`, `respondida`, `anexo_final`, `concluida`,
> `cancelada`). Inclui também `anexo_visualizado` (Spec 21): gravado pelo próprio
> solicitante **após** baixar com sucesso o anexo final, apenas quando a
> solicitação está `concluida` e possui `id_nuvem`. As Firestore Rules restringem
> esse registro ao solicitante e bloqueiam status incompatível, `id_nuvem` vazio
> ou `id_usuario` forjado.

---

## 10. Convenção de arquivos e `id_nuvem` ### Biblioteca - `biblioteca/{id_setor}/nivel_1/{id_arquivo}`
- `biblioteca/{id_setor}/nivel_2/{id_arquivo}`

### Biblioteca Global
- `biblioteca_global/nivel_1/{id_arquivo}`
- `biblioteca_global/nivel_2/{id_arquivo}`

### Solicitações
- `solicitacoes/{id_setor}/{id_solicitante}/{id_solicitacao}/resposta`

### Diretrizes
- o Firestore armazena apenas `id_nuvem`;
- não persistir URL pública fixa no banco;
- o download sempre parte do caminho salvo;
- o caminho deve refletir setor, contexto e permissão.

---

## Modos de execução (emulador e produção)
O Cloud Billing (Blaze) está **ativo** e o Cloud Storage real (bucket em
`southamerica-east1`) está em produção. As operações de arquivo são **reais** em
ambos os modos; não há camada simulada.

A infraestrutura de arquivos usa o SDK real do Storage e tem uma única
implementação. Em desenvolvimento aponta para o **Storage emulator local**; em
produção aponta para o **Cloud Storage real**. A seleção de destino fica isolada
na camada de infraestrutura, controlada por `VITE_APP_MODE` (`emulador` |
`producao`).

Em `emulador` o app não precisa de chave alguma: usa valores fixos (`emulador-local`), ignora `VITE_FIREBASE_*` e não carrega gtag, Analytics nem FCM. As chaves reais só existem no `.env.prod` (`npm run build:prod`).

### Invariantes de arquitetura (ambos os modos)
- a interface e os casos de uso são idênticos nos dois modos;
- a seleção de destino (emulador vs produção) fica isolada na camada de
  infraestrutura, controlada por `VITE_APP_MODE`;
- a interface não conhece o destino do Storage;
- o contrato de dados não muda;
- `id_nuvem` continua obrigatório nos fluxos em que exista e segue o formato
  oficial do projeto;
- não persistir URL pública fixa;
- não criar campos temporários no Firestore.

### Objetivo
Alternar entre desenvolvimento (emulador) e produção (Storage real) apenas pela
variável `VITE_APP_MODE`, sem mudança de telas, fluxos ou contrato. A publicação
em produção está registrada em `docs/decisoes/dia-da-virada.md`.

---

## 11. Segurança e autorização
### Princípios
- negar tudo por padrão;
- liberar apenas o necessário;
- não confiar na interface para segurança;
- usar Firestore e Storage como fonte real de proteção;
- impedir que o cliente se promova ou altere permissões críticas.

### Fontes de autorização
- o Firestore autoriza pelo documento `usuarios/{uid}`, lido pelas próprias
  regras, usando o mapa `capabilities`;
- o Storage autoriza por Custom Claims no token (`ativo`, `ids_setor`, `caps` —
  lista de capabilities), porque as regras de Storage não leem o Firestore;
- os claims espelham o documento `usuarios/{uid}` (a Function deriva `caps` do
  mapa `capabilities`) e são provisionados pela sincronização oficial; em ambiente
  local, injetados pelo seeder.

### Regras essenciais
- autenticado lê apenas o próprio documento em `usuarios`;
- leitura de `setores` permitida a usuário ativo que pertence ao setor (apenas para exibir o nome; sem escrita pelo cliente);
- cliente não altera `capabilities`, `ids_setor` nem `ativo` (escrita em `usuarios` negada, exceto `primeiro_acesso` true→false pelo próprio);
- quem tem `biblioteca_ler_publicos` vê a biblioteca pública do próprio setor e as globais públicas;
- quem tem `biblioteca_ler_privados` vê também os arquivos privados;
- arquivos globais só podem ser criados, alterados ou removidos por quem tem `biblioteca_gerenciar_global`;
- arquivos de setor só podem ser mantidos por quem tem `biblioteca_gerenciar_setor` no próprio setor;
- Usuário vê apenas as próprias solicitações;
- Admin vê e trata solicitações dos setores em que atua (`solicitacoes_agir_setor`); quem só tem `solicitacoes_ver_setor` (somente leitura) consulta fila, detalhe e histórico, mas não grava solicitação nem auditoria;
- o anexo final da solicitação é legível apenas pelo próprio solicitante (nem o admin lê); apenas o admin do setor o envia;
- uma vez assumida, a solicitação só pode ser alterada pelo responsável que a assumiu;
- `governanca`, `usuarios_operacoes` e `usuarios/{uid}/auditoria` não têm acesso pelo cliente; criar, editar e ativar/desativar usuário só pelas callables `usuarios*`, sempre dentro dos setores em comum com o executor.

### Proteção operacional
- arquivos não serão públicos;
- leitura e escrita dependerão de autenticação e regras;
- mudanças de status devem respeitar o fluxo definido;
- assumir solicitação deve acontecer com transação.

---

## 12. Fluxos críticos consolidados
### 12.1 Upload de arquivo da Biblioteca
1. gerar `id_arquivo`
2. montar `id_nuvem`
3. enviar para Storage
4. após sucesso, gravar documento em `arquivos`

### 12.2 Atualização com troca de arquivo
1. enviar novo arquivo
2. atualizar metadados e `id_nuvem`
3. remover arquivo antigo, se aplicável

### 12.3 Criação de solicitação
1. usuário cria solicitação
2. sistema grava com `status = em_aberto`
3. solicitação aparece na lista do solicitante

### 12.4 Assumir solicitação
1. admin lê solicitação
2. valida se ainda está `em_aberto`
3. transação grava `em_andamento`
4. grava `id_responsavel`
5. atualiza data

### 12.5 Upload de anexo final
1. montar caminho final
2. enviar arquivo ao Storage
3. atualizar solicitação com `id_nuvem`
4. gravar `conclusao`, se houver
5. concluir solicitação

---

## 13. Consultas e índices esperados
### Consultas principais
#### Biblioteca — usuário
- `id_setor = setor do usuário`
- `arquivo_privado = false`
- filtro opcional por `tipo`

#### Biblioteca — admin
- `id_setor = setor ativo`
- filtro opcional por `arquivo_privado`
- filtro opcional por `tipo`

#### Solicitações — usuário
- `id_solicitante = usuário atual`

#### Solicitações — admin
- `id_setor = setor ativo`
- filtro opcional por `status`

### Índices recomendados
#### `arquivos`
- `id_setor + arquivo_privado + data_atualizacao`
- `id_setor + arquivo_privado + tipo + data_atualizacao`

#### `solicitacoes`
- `id_solicitante + data_solicitacao`
- `id_setor + status + data_atualizacao`
- `id_setor + data_atualizacao`

---

## 14. Desenvolvimento assistido por IA
O desenvolvimento será **assistido por agente de IA**, com uso do **Kiro** como apoio na implementação.

### Papel do Kiro
- gerar estruturas iniciais;
- acelerar componentes e telas;
- apoiar integrações;
- reduzir trabalho repetitivo;
- sugerir refatorações controladas;
- operar com base nas specs e no steering.

### Regra de governança
- a IA acelera;
- as specs orientam;
- o steering restringe e organiza;
- a validação humana aprova a execução.

---

## 15. Steering e padrões de implementação
### Princípios
- clareza antes de flexibilidade;
- simplicidade antes de abstração;
- evitar overengineering;
- não introduzir backend tradicional sem necessidade real;
- não criar campos e fluxos fora do que foi aprovado.

### Organização sugerida do projeto
- `src/app`
- `src/modulos`
- `src/modulos/biblioteca`
- `src/modulos/solicitacoes`
- `src/modulos/autenticacao`
- `src/modulos/admin`
- `src/modulos/usuarios`
- `src/enums`
- `src/servicos/firebase`
- `src/servicos/repositorios`
- `src/servicos/casos_de_uso`
- `src/componentes`
- `src/composables`
- `src/router`
- `functions` e `functions/usuarios` (Cloud Functions; pacote isolado)
- `scripts` (seed do emulador)
- `tests` (`unit`, `regras`, `integracao`)

---

## 16. Design system e consistência visual
Antes da construção intensiva de telas, será criada uma base de **componentes reutilizáveis** para funcionar como design system centralizado.

### Componentes iniciais esperados
- botão
- input
- select
- textarea
- card
- list item
- badge de status
- modal de confirmação
- uploader de arquivo
- empty state
- loading state

### Decisões centralizadas
- cores
- tipografia
- espaçamentos
- ícones
- estados visuais
- comportamento responsivo

Objetivo: garantir consistência visual, acelerar implementação e reduzir retrabalho.

---

## 17. Testes e validação
### Testes prioritários
- login e carregamento do usuário;
- leitura correta da biblioteca por perfil;
- criação de solicitação;
- edição e cancelamento em aberto;
- transação de assumir solicitação;
- upload e vínculo de `id_nuvem`;
- conclusão da solicitação;
- bloqueio de acesso indevido.

### Abordagem
- uso do **Firebase Emulator Suite**;
- testes automatizados: `npm run test:unit` (sem emulador) e, em container (`Dockerfile.rules-test`), regras (`tests/regras`) e integração com Auth e Firestore (`tests/integracao`);
- cenários de regressão manual em `docs/regressao/`;
- testes manuais guiados pelos fluxos críticos;
- validação humana do código assistido por IA;
- verificação de segurança em Firestore e Storage.

---

## 18. Fora de escopo do MVP
- geração automática de fichas;
- preenchimento automático de PDFs;
- gestão de usuários além do módulo `/usuarios` (edição de setores de usuário existente, hierarquia Regional/Administração);
- múltiplos perfis ativos na interface;
- múltiplos anexos por solicitação;
- comentários internos separados dos públicos;
- workflows avançados de aprovação;
- notificações sofisticadas obrigatórias;
- trilha corporativa completa de auditoria.

---

## 19. Sequência lógica após esta consolidação
1. transformar o escopo em backlog executável;
2. criar specs operacionais por tela e fluxo;
3. criar steering específico para o Kiro;
4. definir design system base;
5. iniciar setup técnico do projeto Vue + Firebase.

---

## 20. Síntese final
O Secretaria Musical MVP nasce para resolver uma dor operacional clara: **tirar a comunicação dispersa do centro do processo e substituí-la por um portal simples, organizado, rastreável e seguro**.

A solução foi conscientemente desenhada para ser:
- simples de operar;
- barata no início;
- forte em controle de acesso;
- centrada em celular;
- evolutiva sem complexidade prematura.

Este documento passa a ser a principal referência consolidada para iniciar o bloco de execução do projeto.