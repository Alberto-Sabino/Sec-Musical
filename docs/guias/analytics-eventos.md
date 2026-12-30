# Analytics — Eventos GA4 do Secretaria Musical MVP

Este documento descreve os eventos de Google Analytics (GA4) do projeto: onde
são disparados, quais parâmetros carregam e que relatórios podem ser montados no
console — com foco em **conversão** e **conclusão de fluxos**.

Fonte de verdade dos nomes: `src/enums/eventosAnalytics.js`.
Disparo central: `dispararEvento(nome, parametros)` em
`src/servicos/firebase/analytics.js`.

> O analytics só envia dados quando `VITE_APP_MODE=producao`. Em `emulador` os
> eventos são ignorados silenciosamente (nenhuma chamada de rede).

---

## 1. Convenções (padrão GA4)

- Nome de evento e de parâmetro: `snake_case`, no máximo **40 caracteres**.
- Valor de parâmetro (string): no máximo **100 caracteres**.
- Máximo de **25 parâmetros** por evento.
- Estratégia: **poucos nomes de evento + parâmetros**. Variações da mesma ação
  (alvo, etapa, filtro) viram parâmetro, não um novo nome. Isso preserva a
  capacidade de filtro no console via _custom dimension_ e evita truncamento.

---

## 2. Parâmetros

### 2.1 Parâmetros automáticos do GA4

Todo evento recebe automaticamente os parâmetros coletados pela GTAG, entre eles:
`page_location`, `page_referrer`, `page_title`, `ga_session_id`,
`ga_session_number`, `engagement_time_msec`, além de dados de dispositivo,
geografia e origem de tráfego. Não é preciso enviá-los manualmente.

### 2.2 Parâmetros por evento (deste projeto)

Não há um parâmetro custom único enviado em **todos** os eventos. O evento de
tela (`acesso_tela`) tem seu próprio trio padrão (`tela`, `origem`, `destino`).
Os demais eventos carregam parâmetros específicos, descritos na seção 4.

Convém registrar como **custom dimensions** no GA4 os parâmetros usados em
relatórios: `tela`, `origem`, `destino`, `alvo`, `acao`, `tipo`, `status`,
`filtro`, `valor`, `formulario`, `motivo`, `operacao`, `campo`, `direcao`,
`preset`, `alteracao`, `codigo`.

---

## 3. Evento de tela: `acesso_tela`

Disparado automaticamente pelo guard de rota (`src/router/guards.js`,
`router.afterEach`) a cada navegação concluída. Substitui um evento por tela por
**um único evento parametrizado**.

| Parâmetro | Descrição | Exemplo |
|-----------|-----------|---------|
| `tela`    | Identificador da tela de destino (`meta.tela`). | `detalhe_solicitacao` |
| `origem`  | Path normalizado da tela anterior, ou `null` na primeira navegação. | `/biblioteca` |
| `destino` | Path normalizado da tela atual. | `/solicitacoes/#` |

Peculiaridades:

- `origem` e `destino` são **normalizados**: segmentos dinâmicos (ids, tipo) são
  mascarados com `#` e query strings são descartadas
  (`/solicitacoes/42?x=1` → `/solicitacoes/#`). Isso evita expor ids ou dados
  sensíveis e mantém a cardinalidade baixa nos relatórios.
- Valores possíveis de `tela`: ver `TELAS` no enum (login, esqueci_senha,
  redefinir_senha, alterar_senha, perfil, inicio, biblioteca,
  biblioteca_lista_tipo, biblioteca_busca, biblioteca_novo_arquivo,
  biblioteca_editar_arquivo, minhas_solicitacoes, nova_solicitacao,
  detalhe_solicitacao, editar_solicitacao, fila_solicitacoes, fila_detalhe,
  usuarios, usuario_novo, usuario_editar).

---

## 4. Ações (`ACOES`)

### 4.1 Navegação

| Evento | Onde | Parâmetros | Observação |
|--------|------|------------|------------|
| `navegacao_menu` | `BarraInferior` | `alvo` = `inicio` \| `biblioteca` \| `solicitacoes` \| `usuarios` | Clique na barra inferior. |
| `navegacao_voltar` | `CabecalhoPagina` | `origem` = nome da rota atual | Botão “← Voltar”. |

### 4.2 Home

| Evento | Onde | Parâmetros |
|--------|------|------------|
| `inicio_abrir_perfil` | `PaginaInicial` | — |
| `inicio_abrir_biblioteca` | `PaginaInicial` | — |
| `inicio_abrir_solicitacoes` | `PaginaInicial` | — |
| `inicio_abrir_fila` | `PaginaInicial` (quem vê a fila e as próprias) | — |
| `inicio_abrir_minhas_solicitacoes` | `PaginaInicial` (quem vê a fila e as próprias) | — |
| `inicio_abrir_usuarios` | `PaginaInicial` | — |

Distinção proposital: abrir Biblioteca/Solicitações **pela home** (cards) é
evento diferente de abrir **pela barra** (`navegacao_menu`). Assim é possível
comparar qual ponto de entrada é mais usado.

### 4.3 Perfil

| Evento | Onde | Parâmetros |
|--------|------|------------|
| `perfil_acao` | `PaginaPerfil` | `acao` = `alterar_senha` \| `sair` |

### 4.4 Biblioteca

| Evento | Onde | Parâmetros |
|--------|------|------------|
| `biblioteca_buscar` | `PaginaBiblioteca` | — |
| `biblioteca_cadastrar_arquivo` | `PaginaBiblioteca` (admin) | — |
| `biblioteca_abrir_arquivo` | `PaginaBibliotecaTipo` | `tipo` |
| `biblioteca_abrir_resultado_busca` | `PaginaBibliotecaBusca` | `tipo` |
| `biblioteca_download` | `DetalheArquivo` | `tipo` |

Peculiaridade: abrir um arquivo **pela lista de tipo** e **pelo resultado da
busca** são eventos distintos (mesma ação, origem diferente). O `biblioteca_download`
marca a **intenção** de baixar; falha real de download emite também
`erro_integracao_firebase` (ver 5.3).

### 4.5 Solicitações

| Evento | Onde | Parâmetros |
|--------|------|------------|
| `solicitacoes_nova` | `PaginaMinhasSolicitacoes` | — |
| `solicitacoes_abrir` | `PaginaMinhasSolicitacoes` | `tipo`, `status` |
| `solicitacoes_abrir_detalhe` | `PaginaFilaSolicitacoes` (admin) | `tipo`, `status` |
| `solicitacoes_editar` | `PaginaSolicitacaoDetalhe` | `tipo` |
| `solicitacoes_salvar_edicao` | `PaginaSolicitacaoForm` | `tipo` |
| `solicitacoes_cancelar` | `PaginaSolicitacaoDetalhe`, `PaginaFilaDetalhe` | `tipo` |
| `solicitacoes_confirmar_cancelar` | `PaginaSolicitacaoDetalhe`, `PaginaFilaDetalhe` | `tipo` |
| `solicitacoes_assumir` | `PaginaFilaDetalhe` (admin) | `tipo` |
| `solicitacoes_selecionar_anexo` | `PaginaFilaDetalhe` (admin) | — |
| `solicitacoes_anexar_arquivo` | `PaginaFilaDetalhe` (admin) | — |
| `solicitacoes_salvar_comentario` | `PaginaFilaDetalhe` (admin) | — |
| `solicitacoes_concluir` | `PaginaFilaDetalhe` (admin) | `tipo` |
| `solicitacoes_baixar_anexo` | `PaginaSolicitacaoDetalhe` | `tipo` |
| `solicitacoes_alternar_visao` | `PaginaFilaSolicitacoes`, `PaginaMinhasSolicitacoes` (ícone ao lado do título, só para quem vê a fila e as próprias) | `destino` = `fila` \| `proprias` |

Peculiaridades:

- `solicitacoes_cancelar` marca a **abertura do modal** de cancelamento;
  `solicitacoes_confirmar_cancelar` marca a **confirmação**. A diferença entre
  os dois mede desistência no cancelamento.
- `solicitacoes_abrir` (usuário) e `solicitacoes_abrir_detalhe` (admin) são
  separados porque representam jornadas diferentes (dono da solicitação vs. fila
  administrativa).

### 4.6 Filtros

| Evento | Onde | Parâmetros |
|--------|------|------------|
| `solicitacoes_filtrar` | `FiltrosSolicitacoes` | `filtro` = `status` \| `tipo`; `valor` |

`valor` recebe o status alternado, o tipo escolhido, ou `todos` quando o tipo é
limpo.

### 4.7 Usuários

Nenhum evento do módulo leva nome, e-mail, celular, setores, ids de usuário ou
de operação, nem o texto pesquisado.

| Evento | Onde | Parâmetros |
|--------|------|------------|
| `usuarios_novo` | `PaginaUsuarios` | — |
| `usuarios_editar` | `PaginaUsuarios` (ícone de editar da tabela) | — |
| `usuarios_ordenar` | `PaginaUsuarios` | `campo` = `nome_completo` \| `cargo` \| `ativo`; `direcao` = `asc` \| `desc` |
| `usuarios_buscar` | `PaginaUsuarios` (busca com texto) | `campo` = `nome_completo` \| `cargo` |
| `usuarios_paginar` | `PaginaUsuarios` | `direcao` = `anterior` \| `proxima` |
| `usuarios_aplicar_preset` | `PaginaUsuarioForm` (criação) | `preset` = `master` \| `admin` \| `subadmin` \| `user` \| `readonly` |
| `usuarios_ver_setores` | `ResumoUsuario` ("ver outros X setores") | — |
| `usuarios_abrir_confirmacao` | `PaginaUsuarioForm` | `acao` = `criar` \| `salvar` \| `desativar` \| `reativar` |
| `usuarios_criar` | `PaginaUsuarioForm` (sucesso confirmado pelo servidor) | `preset` = chip selecionada (`personalizado` ou id do preset) |
| `usuarios_salvar_edicao` | `PaginaUsuarioForm` (sucesso) | `alteracao` = `cadastro` (nome, celular, comum, cargo) \| `acesso` (e-mail ou permissões; exige novo login) |
| `usuarios_alterar_situacao` | `PaginaUsuarioForm` (sucesso) | `acao` = `desativar` \| `reativar` |
| `usuarios_acompanhar_operacao` | `PaginaUsuarioForm` (resultado incerto) | `acao` = `consultar` \| `concluir` |

Peculiaridades:

- `usuarios_buscar` dispara a cada busca efetiva com texto. Como a busca é
  automática (400 ms após a última tecla), uma pesquisa digitada pode gerar mais
  de um evento; use contagem de usuários, não de eventos, para medir adoção.
- `usuarios_abrir_confirmacao` marca a **abertura** da confirmação;
  `usuarios_criar`, `usuarios_salvar_edicao` e `usuarios_alterar_situacao` marcam
  o **sucesso confirmado pelo servidor** (inclusive quando concluído depois por
  "Consultar estado" ou "Tentar concluir"). A diferença mede desistência e falha.
- As confirmações de troca de preset e de recarregar dados não geram evento.

---

## 5. Erros (`ERROS`)

### 5.1 `erro_formulario`

Consolidação de todos os erros de submit de formulário.

| Parâmetro | Valores |
|-----------|---------|
| `formulario` | `biblioteca_novo_arquivo`, `biblioteca_editar_arquivo`, `solicitacao_nova`, `solicitacao_editar`, `solicitacao_concluir`, `alterar_senha`, `login`, `usuario_novo`, `usuario_editar` |
| `motivo` | `validacao`, `integracao`, `credenciais`, ou o motivo de contexto do login (`sem_documento`, `inativo`, `sem_setor`) |
| `codigo` | Só em `usuario_novo`/`usuario_editar` com `motivo = integracao`: código estável do servidor (`email-em-uso`, `conflito-versao`, `operacao-pendente`, `sem-permissao`, `escopo-negado`, `ultimo-gestor`, `auto-protecao`, `sessao-invalida`, ...) ou a categoria (`incerto`) quando não há código. |

Onde: `PaginaArquivoForm`, `PaginaSolicitacaoForm`, `PaginaFilaDetalhe`
(fluxo concluir), `PaginaLogin`, `PaginaAlterarSenha`, `PaginaUsuarioForm`.

No módulo Usuários, `validacao` dispara quando o gestor tenta criar ou salvar
com erro em algum campo (a validação em tempo real não dispara evento);
`integracao` dispara quando o servidor recusa ou não confirma a criação/edição.

`motivo` separa erro de **validação local** (o usuário não preencheu certo) de
erro de **integração** (a operação falhou no backend) — distinção essencial para
saber se o atrito é de UX ou de infraestrutura.

### 5.2 `erro_generico`

| Parâmetro | Descrição |
|-----------|-----------|
| `origem`  | `info` do Vue error handler (componente/hook onde ocorreu). |

Onde: `src/app/main.js`, via `app.config.errorHandler`. Rede de segurança para
exceções de runtime não tratadas.

### 5.3 `erro_integracao_firebase`

| Parâmetro | Valores |
|-----------|---------|
| `operacao` | `download_biblioteca`, `download_anexo_solicitacao`, `salvar_comentario`, `anexar_final`, `listar_usuarios`, `carregar_usuario`, `carregar_setores_usuario`, `alterar_situacao_usuario` |
| `codigo` | Só nas operações de usuários: código estável do servidor ou a categoria do erro. |

Onde: `DetalheArquivo`, `PaginaSolicitacaoDetalhe`, `PaginaFilaDetalhe`,
`usarListaUsuarios` (lista e busca), `PaginaUsuarioForm` (carregar usuário ou
setores, desativar/reativar). Marca falhas em operações de Storage/Firestore/
Functions disparadas pela UI.

---

## 6. Relatórios sugeridos no console GA4

### 6.1 Funil de conversão de solicitação (usuário)

Objetivo: medir quantos usuários que **iniciam** uma solicitação a **concluem**.

Etapas (exploração do tipo _Funil_):

1. `acesso_tela` com `tela = nova_solicitacao`
2. `acesso_tela` com `tela = minhas_solicitacoes` (retorno após criar)

Como a criação em si não tem evento de clique dedicado (o clique é
`solicitacoes_nova` e a criação é confirmada via formulário), use o **acesso à
tela de destino** (`minhas_solicitacoes`, para onde o form redireciona ao salvar)
como sinal de sucesso, ou marque `solicitacoes_nova` como início do funil.

### 6.2 Funil de tratamento/conclusão (admin) — principal indicador de conclusão de fluxo

Etapas (funil ordenado):

1. `solicitacoes_abrir_detalhe`
2. `solicitacoes_assumir`
3. `solicitacoes_salvar_comentario` **ou** `solicitacoes_anexar_arquivo`
4. `solicitacoes_concluir`

Esse funil responde: “de cada solicitação aberta na fila, quantas são assumidas,
tratadas e concluídas?”. As quedas entre etapas mostram onde o fluxo trava.

### 6.3 Taxa de conversão de download (biblioteca)

- Numerador: `biblioteca_download`
- Denominador: `biblioteca_abrir_arquivo` + `biblioteca_abrir_resultado_busca`

Mede quantas visualizações de arquivo viram download efetivo. Segmentar por
`tipo` mostra quais categorias de material são mais baixadas.

### 6.3.1 Funil de gestão de usuários

- Criação: `usuarios_novo` → `usuarios_abrir_confirmacao` (`acao = criar`) →
  `usuarios_criar`. Quedas entre a confirmação e o sucesso, cruzadas com
  `erro_formulario` (`formulario = usuario_novo`) por `motivo`/`codigo`, mostram
  se o atrito é de preenchimento ou de servidor (ex.: `email-em-uso`).
- Edição: `usuarios_editar` → `usuarios_abrir_confirmacao` (`acao = salvar`) →
  `usuarios_salvar_edicao`, segmentado por `alteracao`.
- Adoção de presets: `usuarios_criar` por `preset`.

### 6.4 Marcar eventos-chave (key events / conversões)

No GA4, marque como _key event_:

- `solicitacoes_concluir` — conclusão do fluxo administrativo.
- `biblioteca_download` — objetivo central da Biblioteca.
- Opcional: `solicitacoes_nova` — engajamento do usuário.

Assim esses eventos aparecem como conversões nos relatórios padrão e podem ser
usados em comparações e audiências.

### 6.5 Saúde (erros)

- Relatório livre com dimensão `formulario`/`motivo` sobre `erro_formulario`
  para separar atrito de UX (validação) de falha de backend (integração).
- Monitorar `erro_integracao_firebase` por `operacao` para detectar problemas de
  Storage/Firestore.
- `erro_generico` por `origem` para regressões de runtime.

### 6.6 Pontos de entrada e navegação

- Comparar `navegacao_menu` (por `alvo`) vs. `inicio_abrir_*` para entender se os
  usuários navegam mais pela barra ou pelos cards da home.
- `acesso_tela` por `tela` para ranquear as telas mais acessadas; `origem`/`destino`
  para reconstruir caminhos de navegação.

---

## 7. Observações de manutenção

- Ao criar uma tela nova, adicione a chave em `TELAS` e o `meta.tela` na rota; o
  guard cuida do disparo automaticamente.
- Ao criar uma ação nova, adicione a chave em `ACOES` e dispare no handler
  correspondente. Prefira reaproveitar um evento existente + parâmetro a criar um
  nome novo.
- Mantenha nomes e valores dentro dos limites do GA4 (seção 1).
