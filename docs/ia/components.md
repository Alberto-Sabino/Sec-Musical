# Componentes

## Frontend (`src/`)

### `app/`
- `main.js`: bootstrap do Vue, router e inicialização.
- `App.vue`: shell autenticado. Dirige o ciclo FCM por um único valor derivado (o UID).
- `PaginaInicial.vue`: home com cards por módulo.

### `enums/` (fontes únicas)
| Arquivo | Responsabilidade |
| --- | --- |
| `capabilities.js` | `CAP`, `TODAS_CAPABILITIES`, `temCapability`, `capabilitiesParaLista`, `capabilitiesDoLegado` (usado só por seed e scripts) |
| `presets.js` | `PRESET`, `capabilitiesDoPreset`, `capabilitiesPersonalizadas`, `ErroPreset`. Módulo puro, também importado por seed e testes |
| `claims.js` | `CLAIM` (`ativo`, `ids_setor`, `caps`) |
| `escopoArquivos.js` | `ESCOPO_ARQUIVO`, `escopoDoArquivo`, `podeGerenciarArquivo` |
| `acoesAuditoria.js` | `ACAO_AUDITORIA` de solicitações e rótulos |
| `eventosAnalytics.js` | Nomes de eventos e `TELAS` |

Tipos e status de domínio ficam nos casos de uso: `TIPOS_SOLICITACAO` e `STATUS` em `solicitacoes.js`; `TIPOS_ARQUIVO` em `biblioteca.js`.

### `servicos/casos_de_uso/`
| Arquivo | Responsabilidade |
| --- | --- |
| `autenticacao.js`, `senha.js` | Login, logout, primeiro acesso, recuperação e troca de senha, validações |
| `solicitacoes.js`, `solicitacoesAdmin.js` | Ciclo de vida da solicitação pelo solicitante e pelo admin do setor |
| `biblioteca.js`, `bibliotecaAdmin.js`, `bibliotecaCaminhos.js` | Listagem, busca, download, cadastro e caminho no Storage (`id_nuvem`) |
| `regrasUpload.js` | Formatos e limites de upload (fonte única) |
| `usuarios.js`, `operacaoUsuario.js` | Formulário de usuário, diff, payloads, avisos, estado de operação |
| `setorAtivo.js` | Resolução e troca do setor ativo |
| `notificacoesFcm.js` | Ciclo de vida FCM com portas injetadas (fases, tentativas, listeners) |
| `destinoNotificacao.js` | Decide para onde o clique numa notificação leva |
| `sessaoObsoleta.js` | Decide encerrar a sessão a partir de snapshot do documento |
| `analyticsNavegacao.js`, `formato.js`, `download.js` | Utilitários |

### `servicos/repositorios/`
`repositorioAutenticacao`, `repositorioUsuarios` (callables, com timeout explícito `TEMPO_LIMITE_MS`), `repositorioSolicitacoes`, `repositorioArquivos`, `repositorioSetores`, `repositorioFcm`.

### `servicos/firebase/` e `servicos/infraestrutura_arquivos/`
`index.js` inicializa `auth`, `db`, `storage` e `functionsUsuarios` (região `southamerica-east1`) e conecta aos emuladores quando `usarEmuladores`. `messaging.js` carrega o SDK de mensageria sob demanda. `analytics.js` só dispara em produção. `infraestrutura_arquivos/firebase.js` faz upload, download, mover e remover no Storage.

### `composables/`
| Composable | Função |
| --- | --- |
| `usarSessao` | Estado da sessão, contexto, setor ativo e derivados `pode*` (`podeVerPrivados`, `podeGerenciarUsuarios`, ...) |
| `usarNavegacaoModulos` | Destino de cada módulo e mapa rota → módulo ativo (ponto único) |
| `usarNotificacoesFcm` | Liga o ciclo FCM à UI e abre a solicitação ao clicar |
| `usarListaUsuarios`, `pilhaDeCursores` | Lista com ordenação no servidor, busca e paginação por cursor |
| `usarOperacaoUsuario` | Envio e acompanhamento de operação sensível, com retomada |
| `usarModalAcessivel`, `pilhaDeModais` | Foco preso, Esc e modal do topo |
| `usarGuardaFormulario` | Confirmação ao sair com alterações pendentes |
| `usarListaSolicitacoes` | Listagem e filtros de solicitações |

### `app/` (detalhe)
- `App.vue`: monta `BarraInferior` (oculta no login e no primeiro acesso), `NotificacaoFcm` e a modal de confirmação de saída com formulário sujo (Esc equivale a "Continuar aqui"). `uidFcm` é o único valor que dirige o ciclo FCM. Trata a abertura de solicitação por notificação em primeiro plano, por mensagem do Service Worker e por parâmetro de URL.
- `PaginaInicial.vue`: saudação, seletor de setor (só com mais de um vínculo), cards de módulos (Biblioteca, Solicitações, Usuários, Conta) e `AtivarNotificacoes`. Os destinos vêm de `usarNavegacaoModulos`, os mesmos da barra inferior.

### `modulos/` (telas)

| Pasta | Tela | Papel e pontos de atenção |
| --- | --- | --- |
| `autenticacao` | `PaginaLogin` | Login. Reage ao carregamento do contexto e vai ao `inicio` |
| | `PaginaEsqueciSenha`, `PaginaRedefinirSenha` | Recuperação por e-mail. A redefinição lê `oobCode` da query, verifica o link e troca a senha |
| | `PaginaAlterarSenha` | Troca de senha. No primeiro acesso também chama `concluirPrimeiroAcesso` |
| | `PaginaPerfil` | Dados do usuário, ir a alterar senha, sair |
| `biblioteca` | `PaginaBiblioteca` | Cards por tipo (`TIPOS_ARQUIVO` + `apresentacaoTipos.js`) e busca. `BotaoCriar` se puder gerenciar |
| | `PaginaBibliotecaTipo` | Lista por tipo no setor ativo. Recarrega ao trocar tipo ou setor. Editar e remover (`ModalConfirmacao`) condicionados a `podeGerenciarArquivo` |
| | `PaginaBibliotecaBusca` | Busca por nome (`?q=`) |
| | `DetalheArquivo` | Painel com metadados e download. `baixarBlob` |
| `solicitacoes` | `PaginaMinhasSolicitacoes` | Lista do solicitante com `FiltrosSolicitacoes`, `PaginacaoLista` e `BotaoAlternarVisao` |
| | `PaginaSolicitacaoForm` | Criar e editar. Usa `registrarGuardaFormulario` e snapshot inicial para detectar alteração |
| | `PaginaSolicitacaoDetalhe` | Detalhe, histórico de auditoria, editar, cancelar e baixar anexo final (grava `anexo_visualizado`) |
| `admin` | `PaginaFilaSolicitacoes` | Fila do setor. Mesmos filtros e paginação em memória |
| | `PaginaFilaDetalhe` | Assumir, comentar, anexar PDF, concluir, cancelar. Botões variam pelo estado e pelo responsável |
| | `PaginaArquivoForm` | Cadastro e edição de arquivo. Controles de escopo e global só aparecem com `biblioteca_gerenciar_global`. O limite de tamanho é revalidado ao trocar o tipo |
| `usuarios` | `PaginaUsuarios` | Lista com ordenação no servidor, busca (`BuscaUsuarios`), `TabelaUsuarios` e paginação anterior/próxima por cursor |
| | `PaginaUsuarioForm` | **Tela real de criar e editar.** Carrega detalhe, aplica preset (só na criação), valida em tempo real, confirma, executa a operação e trata resultado incerto |
| | `CamposUsuario`, `PainelCapabilities`, `ResumoUsuario`, `SeletorSetores`, `BuscaUsuarios`, `TabelaUsuarios` | Peças do formulário e da lista. `SeletorSetores` só na criação. Na edição os setores aparecem como texto (`ResumoUsuario`) |

Padrão das telas com dados: `carregandoInicial` para o primeiro carregamento, recarga silenciosa depois, e eventos de analytics via `dispararEvento`. Elas dependem de `usarSessao` para setor ativo e `pode*`.

### `componentes/`
A API de cada componente está em `design-system/portalmusical/MASTER.md` (seção 3). Aqui só o agrupamento:

- **Formulário**: `BaseInput`, `BaseSelect`, `BaseTextarea`, `BaseSwitch`, `ChipsSelecao`, `UploaderArquivo`.
- **Ação**: `BaseBotao` (variantes `primario`, `secundario`, `destrutivo`, `destrutivo-sutil`), `BotaoCriar` (CTA único de criação: primário no cabeçalho ≥ 600px, botão flutuante abaixo), `BotaoAlternarVisao`.
- **Estrutura**: `ContainerPagina`, `CabecalhoPagina` (seta de voltar decidida pelo módulo), `BaseCard`, `BarraInferior`.
- **Estado e feedback**: `EstadoCarregando`, `EstadoVazio`, `MensagemFeedback` (`sucesso`, `erro`, `alerta`, `info`), `BadgeStatus`.
- **Modais**: `ModalConfirmacao`, `ModalFormulario` (hoje só `ResumoUsuario` o usa). Usam `usarModalAcessivel` e a pilha de modais.
- **Listas**: `PaginacaoLista`, `FiltrosSolicitacoes` (status e tipo).
- **Push**: `AtivarNotificacoes` (gesto do usuário para pedir permissão), `NotificacaoFcm` (exibe mensagem em primeiro plano).
- **Ícones**: um componente SVG por ícone, sem componente base.

### `tokens.css`
Define variáveis `:root` por papel: `--cor-*` (primária, texto, borda, fundo, superfície, estados com par texto/fundo, desabilitado), `--status-*` (quatro status com fundo), `--fonte-*`, `--espaco-xs` a `--espaco-xl`, `--raio-sm|md|lg`, `--sombra-card` e `--sombra-flutuante`, `--dur-1|2|3`, `--ease-*`, `--motion-y`, `--motion-scale`. Também traz reset básico, foco visível global (`:focus-visible`), o utilitário `.acoes-responsivas` (breakpoint 600px) e as classes de transição reutilizáveis (`fade`, `fade-slide-up`, `modal-pop`, `route-fade`), com `prefers-reduced-motion` respeitado. Pendências conhecidas do design system estão na seção 7 do MASTER.

### Casos de uso: detalhes que mudam o comportamento
- `solicitacoes.js`: o solicitante só edita e cancela em `em_aberto`. A criação exige `comum_congregacao` no contexto. O histórico é gravado pelo cliente logo após cada escrita (não é transacional com ela).
- `solicitacoesAdmin.js`: `assumirSolicitacao` usa transação. `anexarFinal` envia o PDF para `solicitacoes/{setor}/{solicitante}/{id}/resposta.pdf` e grava `id_nuvem`, sem concluir. A conclusão é ação separada.
- `bibliotecaAdmin.js`: ordem obrigatória gerar id → montar `id_nuvem` → enviar ao Storage → gravar no Firestore → auditoria. Ao mudar escopo, visibilidade ou setor, `id_nuvem` é recalculado e o binário é movido ou reenviado, e o antigo é removido (falha na remoção é ignorada).
- `regrasUpload.js`: Biblioteca aceita PDF, XLSX e DOCX com 2 MB, exceto `metodos` (50 MB). Solicitações aceitam só PDF até 2 MB.
- `usuarios.js`: concentra constantes e regras do formulário (`GRUPOS_CAPABILITIES`, `COLUNAS_ORDENAVEIS`, `OPCOES_CHIP_PRESET`), validação, diff, payloads de criação, edição e status, `gerarIdOperacao` e `interpretarErro` (categorias como `sessao`, `conflito`, `incerto`).
- `operacaoUsuario.js`: `reutilizarTentativa` mantém o mesmo `id_operacao` enquanto o conteúdo não muda (base da idempotência no cliente). `classificarEstadoDaOperacao` mapeia o estado do servidor em `concluida`, `falhou` ou pendente.

### Composables: comportamento
- `usarSessao`: `reactive` único no módulo. Observa o token e o documento `usuarios/{uid}`. Uma geração (`geracaoSessao`) invalida callbacks antigos. Persiste o setor ativo em `localStorage` (`portal_musical:setor_ativo`). Os `pode*` leem o **contexto do Firestore**, não as claims (claims servem às Storage Rules). `erroContexto`: `sem_documento`, `inativo`, `sem_setor`, `sessao_encerrada`.
- `usarListaSolicitacoes`: filtra, ordena e pagina **em memória** (15 por página) sobre a lista já carregada. Status inicial: `em_aberto` e `em_andamento`.
- `usarListaUsuarios`: o servidor ordena e pagina. O cliente guarda uma pilha de cursores (`pilhaDeCursores`) e descarta respostas antigas por contador de requisição.
- `usarOperacaoUsuario`: `enviar` bloqueia envios concorrentes e com operação incerta. `consultarEstado` e `tentarConcluir` chamam `usuariosOperacao`. `reiniciar` invalida respostas em voo.

## Backend (`functions/`)

```mermaid
graph TD
    IDX[index.js] --> EP[usuarios/endpoints.js criarHandler]
    IDX --> NOT[notificacoes.js núcleo puro]
    IDX --> ADP[notificacoesAdaptadores.js]
    EP --> EXE[executor.js]
    EP --> CRI[criar.js]
    EP --> EDI[editar.js]
    EP --> CON[consultas.js]
    EP --> OP[operacao.js]
    CRI --> SENS[operacaoSensivel.js]
    EDI --> SENS
    SENS --> GES[gestores.js]
    SENS --> BAR[barreira.js]
    SENS --> ESC[escopo.js]
    SENS --> DIF[diferenca.js]
    SENS --> AUD[auditoria.js]
    EP --> VAL[validacao.js]
    CON --> CUR[cursor.js e ordenacao.js e busca.js]
```

| Arquivo | Responsabilidade |
| --- | --- |
| `index.js` | Exporta as callables `usuarios*` e os triggers `notificarSolicitacaoCriada` e `notificarSolicitacaoAtualizada` |
| `claims.js` | Cópia das capabilities oficiais e `extrairClaims(documento)` |
| `usuarios/endpoints.js` | `criarHandler`: verifica token, carrega executor, traduz `ErroUsuarios` em `HttpsError` |
| `usuarios/executor.js` | Valida executor ativo, barreira de sessão e capability |
| `usuarios/operacaoSensivel.js` | Máquina de estados idempotente (ver [workflows.md](workflows.md)) |
| `usuarios/gestores.js` | Autoproteção e invariante de pelo menos um gestor ativo |
| `usuarios/escopo.js` | Escopo por setor em comum. Ponto único de escopo no servidor |
| `usuarios/validacao.js` | Validação de entradas |
| `usuarios/bootstrap.js` | Planeja ajuste de documentos legados e criação do documento de governança |
| `notificacoes.js` | Classifica transições, resolve destinatários, monta mensagem, envia em lotes com concorrência limitada e retry |

### Backend: detalhes que mudam o comportamento

- **Validação** (`validacao.js`): `nome_completo` 2 a 120, `email` normalizado em minúsculas, `celular` com 8 a 15 dígitos, `comum_congregacao` 1 a 120, `cargo` 1 a 80, `ids_setor` não vazio, sem repetição, no padrão `[A-Za-z0-9_-]{1,64}`. `capabilities` exige exatamente as dez chaves oficiais, todas booleanas.
- **Edição em dois caminhos** (`editar.js`): `nome_completo`, `celular`, `comum_congregacao` e `cargo` são gravados numa transação simples, com auditoria `cadastro_editado` e sem `id_operacao`. `email` e `capabilities` são sensíveis e passam por `executarOperacaoSensivel`. Alterar status (`ativo`) sempre passa pela operação. `ids_setor` não é aceito na edição.
- **Criação** (`criar.js`): abre a operação, cria a conta no Auth **desabilitada** com a senha provisória fixa `SENHA_PROVISORIA`, grava o documento e a governança, e conclui sincronizando claims e habilitando a conta. Os setores precisam existir e estar ativos, e dentro do escopo do executor. O novo usuário nasce com `primeiro_acesso`.
- **Consultas** (`consultas.js`): lista com limite padrão 25 e máximo 50, ordenação por `nome_completo`, `cargo` ou `ativo`, cursor atrelado ao campo e à direção. A consulta usa `array-contains-any` nos setores do executor (máximo 30 setores). A busca (`nome_completo` ou `cargo`, sem acento e sem caixa) é feita **em memória** sobre no máximo 1000 documentos. Acima disso a consulta é recusada.
- **Notificações** (`notificacoes.js`): apenas três eventos notificam. `criada` (solicitação nasce `em_aberto`) vai aos administradores elegíveis do setor (ativos, com `solicitacoes_agir_setor`, até 500). `assumida` (`em_aberto` → `em_andamento`) e `concluida` (`em_andamento` → `concluida`) vão ao solicitante. Cancelamento não notifica. Limites: até 20 FIDs por usuário, lotes de 500, 10 leituras concorrentes, 2 tentativas extras em falha transitória, evento ignorado após 30 minutos, texto limitado a 80 caracteres. Erro `messaging/installation-id-not-registered` remove o FID. Códigos de erro permanentes não repetem.
- **Ciclo FCM no cliente** (`notificacoesFcm.js`): fases `inativo`, `iniciando`, `ativo`, `pendente` (permissão por decidir), `negado`, `nao_suportado`, `erro`. Até 3 tentativas de `register()` com espera crescente, sem nova tentativa para erros de permissão, navegador ou chave. Uma geração invalida callbacks antigos. Mensagens repetidas em primeiro plano são ignoradas (até 50 chaves lembradas).
- **Destino da notificação** (`destinoNotificacao.js`): o payload só identifica a solicitação. O destino vem do documento: o solicitante vai ao detalhe, quem vê a fila do setor vai ao detalhe da fila (trocando o setor ativo se necessário e restaurando se a navegação for cancelada).

## Scripts e ferramentas

| Script | Uso |
| --- | --- |
| `scripts/seed-emulador.mjs` | Cria 6 setores e usuários de preset no emulador (Auth + Firestore), com claims |
| `scripts/clonar-arquivos-setores.mjs` | Clona arquivos entre setores no emulador. Usa o bucket fixo `sec-musical-mvp.firebasestorage.app` |
| `scripts/emuladores-entrypoint.sh` | Sobe emuladores com import/export no volume `/data` |
| `scripts/gerar-repomix.sh`, `scripts/gerar-kit-ia.py` | Geram `repomix-out/` e kit de contexto para IA |
