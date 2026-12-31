# Spec 28 — Interface e conclusão do módulo de gestão de usuários

**Projeto:** Secretaria Musical / Portal Musical — Vue + Firebase  
**Status:** implementada e validada localmente em 29 de dezembro de 2026 (branch `feature/v0.9.0`, sem commit), regredida no navegador; **publicada em produção em 2026-12-31**, com smoke por usuário fictício criado e com capabilities alteradas pelo módulo. Remapeamento dos 2 usuários reais e demais cenários PENDENTE de `docs/regressao/usuarios.md` seguem abertos.  
**Revisão:** 29 de dezembro de 2026, por decisão do responsável: o gestor administra **todo usuário que compartilhe ao menos um setor com ele**, mesmo que o usuário tenha outros setores fora do alcance do gestor. **Os setores de um usuário existente não são editáveis pelo módulo** (alteração manual no Firestore, caso rara). Os setores continuam sendo definidos na criação, e só entre os setores do gestor. O detalhe exibe todos os setores do usuário, com nome. Onde esta spec disser "contenção integral", "escopo integral" ou "alvo parcialmente fora do alcance", vale esta regra.  
**Revisão de layout e regras (30 de dezembro de 2026):** a §19 é normativa e prevalece sobre as §§1, 4–8 e 10 onde divergir. Em especial: criação e edição são **páginas**, não modal; a lista tem busca server-side por nome ou cargo e total; a ação da lista é **editar**; setores na criação usam autocomplete múltiplo; validação em tempo real com máscara de celular.  
**Data:** 25 de novembro de 2026  
**Base:** documento técnico mestre; steering 01–05; Specs 13, 16, 19, 20, 22–27; decisões aprovadas para o backlog A2.  
**Dependência obrigatória:** Spec 27 implementada e validada no ambiente de execução, com contratos, testes e eventuais limitações conhecidos. Sua existência como documento não comprova implementação.  
**Entrega posterior:** senha gerada automaticamente e e-mail de boas-vindas em spec própria.

> Spec orientada à execução por agente de IA. A interface não substitui autorização server-side nem revisão humana de segurança. Implementação local não autoriza publicação, alterações em produção, criação de contas reais ou aceite funcional de produção. Antes de implementar, conferir as fontes de verdade e o estado real do repositório.

---

## 0. Objetivo

Finalizar o módulo **Usuários** com uma experiência de gestão integrada à home e à barra inferior, consistente com o design system e com a acessibilidade e o motion do Portal Musical.

Quem tiver autorização poderá consultar a lista restrita, e o gestor poderá criar usuários e abrir uma modal com detalhes, edição e ativação/desativação lógica, utilizando exclusivamente as operações seguras da Spec 27.

A spec cobre implementação de interface, integração real com a fundação, testes automatizados e regressão manual. **Concluída localmente** não significa publicada em produção. O módulo só estará operacional em produção depois de publicação autorizada e validação controlada.

---

## 1. Decisões fixas

1. Mostrar o card **Usuários** na home e o item **Usuários** na barra inferior quando houver `usuarios_ver` **ou** `usuarios_gerenciar`. A ausência das duas oculta o módulo e bloqueia a rota.
2. `usuarios_ver` isolada permite somente a tabela resumida autorizada. Não apresenta nem obtém detalhes, criação, edição, desativação/reativação ou auditoria.
3. `usuarios_gerenciar` permite a lista e o acesso às operações administrativas autorizadas, mesmo que `usuarios_ver` seja `false`. Não alterar o mapa do usuário para ligar `usuarios_ver` implicitamente.
4. A lista contém **nome, cargo, situação e coluna de ação**. Quem apenas visualiza não recebe ação de detalhes. Para o gestor, toda linha oferece o ícone de detalhes com rótulo acessível.
5. Lista, detalhe e gestão: **pelo menos um setor em comum** com o gestor, mesmo que o alvo tenha outros setores. Os setores de um usuário existente **não são editáveis**; só são definidos na criação, entre os setores do gestor.
6. A resposta resumida vem da fundação server-side e não traz setores. O servidor revalida o escopo ao abrir e ao salvar.
7. A ação de detalhes abre uma **modal** com todas as informações administrativas permitidas pelo contrato da Spec 27, exceto senha, tokens, segredos e dados internos de segurança. Os campos editáveis ficam na própria modal.
8. Exclusão é **lógica**: ação rotulada como desativar, com confirmação. Não apagar conta, documento, histórico ou subcoleções. Permitir reativação conforme o contrato da Spec 27.
9. O gestor não pode desativar a si próprio nem remover sua própria `usuarios_gerenciar`. A operação não pode deixar o sistema sem gestor ativo; o servidor é autoridade inclusive em concorrência.
10. Um gestor autorizado pode conceder qualquer capability oficial, inclusive `usuarios_gerenciar` e `biblioteca_gerenciar_global`, mesmo que ele próprio não a possua. A interface adverte sobre as consequências e exige confirmação; não inventar restrição adicional por preset ou cargo.
11. Criação exige nome completo, e-mail, celular, comum congregação, cargo e pelo menos um setor autorizado. Os campos do contrato de sistema são gerados pelo servidor. O mapa completo de capabilities pode ter todos os valores desligados.
12. Não há campo de senha. A fundação aplica temporariamente `senha123`, com troca obrigatória no primeiro acesso. Não enviar senha ao servidor pelo cliente nem exibi-la em interface, analytics, logs ou mensagens. O risco da senha pública após habilitação deve estar destacado no runbook; geração de senha e boas-vindas não integram esta entrega.
13. Presets `master`, `admin`, `subadmin`, `user` e `readonly` são opções visuais **somente na criação** e copiam uma configuração inicial. Nenhum nome, origem ou vínculo de preset é persistido no usuário ou nas claims. Não inferir preset na edição de usuários existentes.
14. O cadastro começa com chip **Personalizado** selecionada e todos os switches desligados. Selecionar um preset aplica uma cópia completa da matriz vigente da Spec 26. Após qualquer mudança manual de switch, selecionar visualmente **Personalizado**, mesmo se o mapa voltar a coincidir com um preset; não inferir correspondência automaticamente.
15. O painel de capabilities é espaçoso, agrupado e confortável para interação, com switches acessíveis e descrições claras. O estado é refletido por texto/acessibilidade além da cor.
16. Mudanças de capabilities, situação ou e-mail exigem reautenticação do usuário afetado em todos os dispositivos, conforme as garantias da Spec 27. Alterações apenas de nome, celular, comum congregação ou cargo não devem causar logout. A interface informa o efeito sem prometer revogação quando o servidor não a confirmou.
17. Toda alteração administrativa deve ser auditada pela fundação da Spec 27. A tabela de eventos de auditoria é futura e **não integra** esta entrega. `usuarios_ver` não pode consultar auditoria; sua eventual exposição futura será apenas para `usuarios_gerenciar` com escopo apropriado.
18. A alteração de e-mail preserva o UID e a auditoria, é executada pelo servidor entre Authentication e Firestore, mantém o novo endereço não verificado e trata falhas parciais. Recuperação de senha continua sendo do próprio usuário.
19. Manter cargo apenas como informação e capabilities/setores como base de autorização; não criar hierarquia, permissões novas, bypass por `master` ou acesso global implícito.
20. Se a fundação segura estiver incompleta, não implementar um caminho alternativo de escrita direta para terminar a UI. Aplicar as stop conditions.

---

## 2. Pré-condições e mapeamento — Lote 0

1. Ler `README.md`, índice de docs, documento mestre, steering 01–05, status vivo e as Specs 13, 16, 19, 20, 22–28. Respeitar a precedência documentada no projeto e parar diante de conflito real.
2. Confirmar implementação real da Spec 27: endpoints, schemas, erros, idempotência, paginação, dados resumidos, elegibilidade, obtenção de setores autorizados, tratamento de operação pendente, revogação de sessão, auditoria, testes e runbook. Verificar resultado e commit, não somente o texto da spec.
3. Confirmar que as garantias críticas da Spec 27 foram validadas, em especial sessão antiga no Firestore/Storage/Functions, auditoria, escopo por setor em comum, alterações concorrentes e último gestor. Se uma delas estiver pendente ou dependente de teste real, não afirmar segurança completa nem considerar o módulo pronto: registrar o gate e seguir somente se a execução desta spec não contornar a pendência.
4. Registrar commit, branch, `git status`, alterações preexistentes, dependências, versão do Node e ambiente; não sobrescrever trabalho do usuário. Conferir se Spec 26 e fundação da Spec 27 estão disponíveis na base de execução.
5. Usar Graphify e Repomix disponíveis como mapas, confirmando conclusões no código real. Mapear:
   - `src/app/PaginaInicial.vue`, `src/componentes/BarraInferior.vue` e `src/composables/usarNavegacaoModulos.js`;
   - `src/router/index.js`, `src/router/guards.js`, sessão, primeiro acesso e formulários sujos;
   - `src/enums/capabilities.js`, `src/enums/presets.js`, camada de serviços e contratos da Spec 27;
   - `BaseInput`, `BaseSelect`, `BaseBotao`, `BaseCard`, `CabecalhoPagina`, `ContainerPagina`, `MensagemFeedback`, `EstadoCarregando`, `EstadoVazio`, `ModalConfirmacao`, `PaginacaoLista` e `usarModalAcessivel`;
   - tokens, estilos globais, regras de motion, analytics e testes existentes.
6. No snapshot anterior, `requerCapability` aceitava uma única capability e `BarraInferior` possuía array estático. Confirmar antes de alterar. A solução deverá expressar **OU** sem enfraquecer rotas de capability única e tornar a lista da barra reativa.
7. Verificar scripts reais e executar baseline seguro: unitários, regras, testes aplicáveis de Functions, ESLint sem `--fix`, formato dos arquivos relevantes e builds. Registrar falhas preexistentes e comandos indisponíveis; não apagar dados persistentes do emulador sem autorização.
8. Apresentar ao responsável e/ou registrar plano de execução, arquivos previstos, contratos disponíveis e pendências. Não criar endpoints ou campos imaginados se o resultado da Spec 27 diferir do planejamento.

---

## 3. Escopo e fora de escopo

### 3.1 Inclui

- Navegação e guard para o módulo; lista e paginação/consulta segura.
- Modal acessível de detalhes e edição; fluxo de criação por gestor.
- Painel de switches e chips de presets apenas na criação.
- Seleção explícita de setores elegíveis, validações e confirmações.
- Integração com estados completos, parciais, incertos, conflitos e recuperação fornecidos pela Spec 27.
- Testes de interface e integração, regressões, documentação e plano de publicação.

### 3.2 Não inclui

- Reimplementar fundação, alterar suas garantias ou criar caminho direto de Authentication/Firestore para privilegiar o cliente.
- Auditoria visual, tabela de histórico, exportação, gestão de setores, hierarquia, usuários globais por cargo ou novas capabilities.
- Senha automática, redefinição administrativa de senha, comunicação automática de senha, e-mail de boas-vindas, conta livre ou adoção de e-mail já existente.
- Exclusão física, importação em massa, reclassificação de usuários, aplicação retroativa de presets ou sincronização em massa.
- Redesign do portal, biblioteca visual, pacote completo de ícones, novo framework de estado ou nova dependência sem autorização.
- Deploy, bootstrap, dados reais ou aceite funcional em produção sem autorização específica.

---

## 4. Autorização, navegação e escopo

### 4.1 Matriz de interface

| Situação | Home/barra e rota | Lista | Abrir detalhes | Criar/alterar/status |
|---|---|---|---|---|
| Somente `usuarios_ver` | Sim | Resumo autorizado | Não | Não |
| Somente `usuarios_gerenciar` | Sim | Resumo autorizado | Sim, se alvo elegível | Sim, conforme escopo |
| Ambas | Sim | Resumo autorizado | Sim, se alvo elegível | Sim, conforme escopo |
| Nenhuma | Não; rota negada | Não | Não | Não |
| Inativo/sessão inválida | Conforme fluxo de logout/login vigente; sem dados | Não | Não | Não |

A lógica considera apenas valores booleanos `true` das capabilities efetivas no contexto autenticado. Não autorizar por cargo, preset ou claims antigas. Componentes não substituem o servidor.

### 4.2 Home, barra e guard

- Adicionar módulo `USUARIOS` ao ponto único de mapeamento de módulos, rota inicial e destino, sem mudar sem necessidade os nomes ou destinos dos módulos existentes.
- Usar o padrão `ContainerPagina`/`CabecalhoPagina` e card de módulo existente. O ícone deve seguir os SVGs locais e `IconeBase`; não instalar Lucide integralmente.
- A barra inferior continua apenas com módulos. Com três ou quatro itens, o indicador ativo, largura, toque, rótulos, acessibilidade, `aria-current`, posicionamento e conteúdo não devem quebrar. Calcular `itens` de forma reativa à sessão, sem divisão por zero ou índice incorreto durante inicialização/perda de acesso.
- Adicionar acesso direto à rota de Usuários com guard autenticado e capability **qualquer de** `[usuarios_ver, usuarios_gerenciar]`. Implementar extensão mínima e explícita no guard se necessária; preservar a semântica de `requerCapability` nas rotas antigas, a ordem de primeiro acesso, proteção de formulário e comportamento do login. Testar entrada direta e URLs manipuladas.
- Sessão ainda inicializando não deve produzir flash de módulo ou acesso indevido. Em primeiro acesso, respeitar o bloqueio existente da navegação operacional.
- Se a capacidade do operador ou sua sessão mudar, ocultar dados que já não podem ser mostrados, invalidar operações em tela, limpar a modal e conduzir ao fluxo seguro de autenticação/acesso negado da Spec 27. Não manter dados pessoais em cache após logout, mudança de conta ou perda de acesso.
- Qualquer gate de UI é defesa em profundidade; endpoints e Rules da Spec 27 permanecem a barreira real.

### 4.3 Setores

- Operar sobre **todos os setores vinculados ao gestor**, não limitar silenciosamente a lista ao setor ativo. Se houver filtro de setor, ele só reduz a visão aos setores autorizados; nunca amplia o escopo. A mudança de setor ativo não concede privilégios nem modifica vínculos.
- Na criação oferecer apenas setores válidos que o servidor autorize. Na edição, exibir os setores do usuário como texto no bloco de informações, sem controle de edição; o detalhe traz o nome de todos eles, inclusive os que o gestor não possui.
- Se a fundação não fornecer um contrato seguro para lista de setores elegíveis ou lista agregada, parar. Não fazer leitura direta ampla, nem usar dados desatualizados como autoridade.
- Alvo em A+B por gestor somente de A: aparece na lista e pode ser detalhado e gerenciado, exceto os setores, que são somente leitura. Alvo sem nenhum setor em comum não aparece.
- Se a elegibilidade mudar depois de carregar a lista, confiar no retorno atual do servidor, não mostrar dados antigos e atualizar a lista. Conflito de escopo/versão não pode resultar em alteração parcial não informada.

---

## 5. Tela de lista

### 5.1 Estrutura

- Título **Usuários**, com descrição curta de escopo se o padrão do produto comportar.
- Tabela semântica ou composição responsiva equivalente que mantenha associações claras de cabeçalhos e valores: **Nome | Cargo | Situação | Ações**. Situação visível como “Ativo” ou “Inativo”, sem depender apenas de cor.
- A coluna de ação fica disponível ao gestor para linhas elegíveis; ícone com botão real, `type="button"` e nome acessível como “Ver detalhes de [nome]”. Não fazer a linha inteira ser botão se isso conflitar com a tabela ou cria ações escondidas.
- Para quem só visualiza, não renderizar botão, área clicável ou acesso indireto ao detalhe. A apresentação da coluna de ações pode ser omitida se vazia, desde que a tabela siga legível.
- Botão **Novo usuário** visível somente a quem pode gerenciar; abre fluxo de criação no padrão de formulário adotado no projeto. Não adicionar ação à barra inferior.
- Em celular manter nome, cargo, situação e ação legíveis, sem compressão ou transbordamento. Pode empilhar valores em linhas/cartões mantendo relações semânticas claras, desde que a experiência continue sendo uma listagem com essas colunas conceituais; não esconder dados em hover.
- Carregamento, lista vazia, falha com opção de tentar novamente, atualização e perda de autorização usam componentes existentes. Diferenciar ausência de usuários no escopo de falha de consulta.

### 5.2 Consulta e paginação

- Consumir exclusivamente a projeção reduzida e a paginação do servidor da Spec 27. Não buscar documentos completos em `usuarios` no cliente nem carregar coleção global para filtrar localmente.
- Paginação e ordenação devem seguir o contrato real da fundação: suportar cursor, limites, deduplicação multissetor e ordenação estável sem total fictício. `PaginacaoLista` só será reutilizado se compatível; não fabricar páginas numeradas ou totais quando o endpoint fornece apenas cursores. Implementar próximo/anterior coerentes com cursores reais se necessário.
- Busca/filtro por nome, cargo, situação ou setor são opcionais **somente se** a fundação os suportar de forma server-side e sem vazamentos; não filtrar exclusivamente a página carregada apresentando resultado como busca global. Se não existirem, entregar a lista segura e registrar futura melhoria, sem ampliar escopo nem instalar serviço externo.
- Se o operador alterar escopo, conta ou sessão, descartar cursores e resultados antigos; reconsultar apenas com a autorização atual. Evitar corridas que exibam resposta de consulta antiga sobre a nova.

---

## 6. Modal de detalhes e edição

### 6.1 Abertura e dados

1. Ao acionar uma linha elegível, chamar o endpoint autorizado de detalhes com o identificador. Não abrir a partir de dados resumidos como se fossem o cadastro completo.
2. Exibir carregamento enquanto consulta; não mostrar campos vazios como dados reais. Se o alvo deixou de estar no alcance, exibir aviso neutro, fechar ou manter modal em estado bloqueado sem dados e atualizar a lista.
3. Mostrar os dados administrativos disponibilizados pelo contrato: nome, e-mail, celular, comum congregação, cargo, setores, situação e mapa efetivo de capabilities. Se houver UID ou timestamps autorizados e úteis, apresentá-los como informação não editável; não expor metadados internos, claims ou registro operacional. Não exibir, coletar ou tentar obter senha.
4. `uid`, campos de sistema, timestamps e `primeiro_acesso` são somente leitura ou não exibidos; não permitir editar senha ou `primeiro_acesso`. O contrato real e a fundação definem quais dados podem ser vistos, sem ampliar escopo.
5. Usuários existentes mostram switches das capabilities efetivas, incluindo `false` para ausência segundo o contrato validado. **Não exibir chips nem inferir preset na edição.** Se houver dados legados inválidos ou chaves desconhecidas, não corrigir/sobrescrever silenciosamente: bloquear a alteração arriscada e seguir orientação da fundação/stop condition.

### 6.2 Edição e salvamento

- Campos editáveis: nome, e-mail, celular, comum congregação, cargo e capabilities. Os setores aparecem somente para leitura (nome de todos os setores do usuário). A situação é alterada por ação explícita de ativar/desativar com confirmação própria, não por gravação acidental de switch.
- Reaproveitar inputs com erros inline e validações consistentes com o servidor. Não duplicar validação divergente nem normalizar de modo que altere dados inesperadamente.
- Exigir nome, e-mail, celular, comum, cargo e pelo menos um setor ao criar. Ao editar cadastro legado com campo antes opcional vazio, apresentar o estado e aplicar o contrato efetivo da Spec 27 sem apagar ou completar dados automaticamente; se não houver política segura documentada, parar para decisão.
- Salvar somente alterações efetivas, usando versão/precondição e identificador idempotente definidos pela fundação. Se não há mudança, desabilitar salvar ou informar claramente que nada foi alterado.
- Na alteração de e-mail, avisar que o acesso passará a usar o novo endereço, que o usuário terá que entrar novamente e que o novo e-mail não estará automaticamente verificado. Se duplicado, preservar dados e mostrar erro claro. Não dizer que um e-mail de verificação ou boas-vindas foi enviado.
- Mostrar uma revisão clara das alterações de acesso e aviso de novo login antes da confirmação. Alterações apenas cadastrais sem efeito na sessão não devem receber aviso enganoso de logout.
- Durante salvamento, impedir envio duplicado, preservar o estado da modal e dar feedback de progresso. Não fechar ou atualizar a lista como sucesso até o servidor confirmar a conclusão completa.
- Alterações concorrentes/versão desatualizada: não sobrescrever silenciosamente. Informar que os dados mudaram, permitir recarregar e, antes de descartar trabalho local, confirmar. Nunca misturar valores antigos e novos sem identificação.

### 6.3 Ativar/desativar

- Dentro da modal, oferecer **Desativar usuário** ou **Reativar usuário** conforme o estado confirmado. Explicar a desativação como bloqueio de acesso, não como exclusão definitiva; preservar histórico.
- Confirmação destrutiva com nome do alvo e consequências, sem expor informações que o gestor não possa ver. Ação cancelada não envia operação.
- Desabilitar/ocultar auto-desativação com mensagem compreensível, mas não assumir que o controle visual satisfaça a regra. Exibir erro seguro se o servidor recusar por último gestor, autoalteração ou concorrência.
- Reativar não redefine senha, não altera `primeiro_acesso` silenciosamente e exige novo login; somente confirmar quando o servidor completar o protocolo.

---

## 7. Fluxo de criação

1. Gestor escolhe **Novo usuário**. Usar formulário de criação de página ou modal consistente com o shell e com o contexto real da aplicação; preservar proteção de saída, acessibilidade e retorno à lista. Não inventar rota adicional se o fluxo existente oferecer solução mais simples.
2. Campos obrigatórios: **Nome completo**, **E-mail**, **Celular**, **Comum congregação**, **Cargo** e **Setores**. Rotular obrigatoriedade e validação com mensagens inline. Uma seleção múltipla acessível deve permitir um ou mais setores autorizados; não usar IDs internos como único texto se houver nomes disponíveis no contrato seguro.
3. Não exibir campo de senha nem pedir ao gestor que a digite. Indicar apenas que a conta terá acesso provisório e exigirá troca no primeiro acesso; não prometer envio de e-mail nem apresentar a senha na interface.
4. Apresentar chips selecionáveis **Personalizado**, **Master**, **Admin**, **Subadmin**, **Usuário** e **Visualizador** usando os rótulos oficiais de `PRESETS` quando disponíveis. Inicialmente, **Personalizado** selecionado, mapa completo com todos os switches desligados.
5. Selecionar um preset aplica cópia independente via `capabilitiesDoPreset`, não muta o enum nem outros formulários. Avisar que aplicar outro preset substituirá as escolhas atuais e pedir confirmação se houver alterações manuais que seriam perdidas; cancelar preserva mapa e seleção.
6. Qualquer ajuste manual de switch após seleção de preset muda a seleção visual para **Personalizado**. Voltar manualmente ao mesmo mapa não reativa automaticamente o preset. Selecionar diretamente **Personalizado** preserva os valores correntes e habilita sua edição; não apaga o mapa sem confirmação.
7. Não persistir a chip nem enviar `preset`, `personalizado`, origem ou papel como dado de autorização; enviar somente campos permitidos e mapa efetivo explícito ao servidor.
8. Antes de criar, apresentar confirmação com dados necessários, setores e resumo legível das permissões ligadas. Alertar especificamente se `usuarios_gerenciar` ou `biblioteca_gerenciar_global` estiver ligada, esclarecendo que essas capabilities têm consequências administrativas/globais. Criar com todas as capabilities desligadas é permitido; pode receber aviso não bloqueante, sem impor permissão mínima.
9. Submeter somente depois da confirmação, usando mecanismo de idempotência da fundação. Em êxito comprovado, informar criação, que será necessária troca de senha no primeiro acesso e voltar/atualizar a lista conforme o padrão. Não dizer que e-mail foi enviado.
10. E-mail existente recebe mensagem de recusa; nenhuma opção silenciosa de associar, sobrescrever ou recuperar conta preexistente.

---

## 8. Painel de capabilities e confirmações

- Apresentar as dez capabilities oficiais com nomes compreensíveis, agrupadas em **Biblioteca**, **Solicitações** e **Usuários**, sem alterar a matriz ou inventar permissões. Mostrar explicação curta onde a consequência não é óbvia; sobretudo gestão de usuários e Biblioteca global.
- Usar switch/checkbox acessível com nome e estado programáticos, foco visível, operação por teclado, alvos adequados a toque e indicação textual “Ativado/Desativado” ou equivalente. Não depender só de cor, nem amontoar controles.
- Usar espaçamento/tipografia do design system e layout que se adapte ao celular, sem overflow horizontal. Manter a modal navegável com rolagem interna previsível, rodapé de ações acessível e informações não escondidas atrás da barra inferior.
- Capabilities de usuários e biblioteca global podem ser concedidas conforme decisão do responsável. Exigir confirmação reforçada quando houver concessão efetiva dessas permissões e confirmação apropriada para quaisquer alterações em capabilities, setores, e-mail, estado e criação. Integrar confirmações para evitar uma modal por switch durante edição; alterações só têm efeito após **Salvar** e confirmação.
- Quando editando a própria conta, bloquear a remoção de `usuarios_gerenciar`, explicar a proteção e preservar o valor. O servidor também deve impedir a operação manipulada.
- Modal de confirmação deve ter cancelamento seguro; `Escape` ou clique no backdrop não podem executar ação. Se há modal de edição aberta, gerenciar uma única camada de foco ativa; não deixar dois focus traps ou listeners de `Escape` competindo. O cancelamento retorna o foco ao controle de origem na modal, e o fechamento final ao botão da lista.

---

## 9. Estados operacionais e segurança da experiência

A interface deve mapear os códigos e estados reais da Spec 27, sem inventar que toda falha significa ausência de alteração:

| Resultado | Tratamento obrigatório |
|---|---|
| Sucesso completo confirmado | Feedback de sucesso, atualizar lista/detalhes a partir do servidor e limpar estado sujo. |
| Validação, e-mail duplicado ou recusa sem efeito confirmada | Preservar formulário; mostrar mensagem clara e apropriada. |
| Sem autorização/escopo alterado | Bloquear ação, remover dados não mais autorizados, atualizar listagem e exibir mensagem neutra. |
| Conflito de versão/concorrência | Não sobrescrever; orientar recarregamento com proteção de alterações locais. |
| Parcial, pendente ou resultado desconhecido | Não declarar sucesso nem “nada mudou”; exibir mensagem específica, identificador operacional quando o contrato permitir e orientar o procedimento autorizado. Não repetir automaticamente com novo ID nem criar outra conta. |
| Falha de rede antes de saber o resultado | Tratar como potencialmente ambígua de acordo com o contrato; preservar identificador idempotente e permitir apenas consulta/retentativa segura documentada. |
| Sessão revogada/usuário inativo | Limpar dados em memória, bloquear ações, seguir fluxo de login e informar necessidade de autenticação; não contornar a barreira por refresh silencioso. |

- Não exibir credenciais, tokens, claims, stack traces ou PII desnecessária. Logs/analytics nunca levam nome, e-mail, telefone, setores, permissões ou payload de alteração, salvo decisão específica de privacidade aprovada.
- Não permitir múltiplas submissões, duplo clique, retry cego ou fechamento de modal durante operação de forma que o resultado fique invisível. Se uma navegação for inevitável ou sessão expirar, preservar apenas o identificador seguro e seguir o fluxo documentado, sem guardar dados sensíveis localmente.
- Troca de operador/logout deve limpar lista, detalhe, formulário e cursores. Uma resposta atrasada de operador anterior não pode atualizar a UI do próximo.
- Alteração de acesso do próprio operador feita por outro gestor deve encerrar acesso conforme Spec 27; não executar escrita pendente nem mostrar dados antigos indevidamente.

---

## 10. Design system, motion e acessibilidade

### 10.1 Linguagem visual

- Reusar tokens de cor, tipografia, espaçamento, bordas e estados de `src/componentes/tokens.css` e componentes existentes. Sem redesign amplo, fotos, imagens decorativas ou biblioteca de UI adicional.
- Base mobile-first com breakpoint e utilitários reais do projeto. Empilhar ações no celular e manter distância confortável entre switches; em telas maiores, agrupar sem criar painel denso.
- Erros inline por campo, feedback por `MensagemFeedback`, carregamento/estado vazio existentes e `ModalConfirmacao` para ações apropriadas. Ícones locais seguindo o padrão Lucide já adotado; cor e ícone não substituem texto.
- Se não existir switch ou modal de formulário adequados, criar componente pequeno e reutilizável apenas com necessidade concreta, mantendo API simples e tokens existentes. Não deformar `ModalConfirmacao` de maneira que regreda modais atuais.

### 10.2 Motion

- Reutilizar `route-fade` para troca de telas autenticadas, `fade` no backdrop e `modal-pop` na caixa da modal, conforme o padrão existente. Não duplicar transição global nem introduzir animações excessivas.
- Priorizar `opacity` e `transform`, tokens e curvas existentes. Não introduzir transições de layout que provoquem saltos; não exibir formulário vazio antes de carregar o detalhe.
- Respeitar `prefers-reduced-motion: reduce`, inclusive modal, backdrop, barra e feedbacks. O conteúdo e as ações devem continuar disponíveis mesmo com animação reduzida.

### 10.3 Acessibilidade

- Modal com nome acessível, `role="dialog"`/semântica apropriada, `aria-modal`, foco inicial, foco contido na camada ativa, retorno ao gatilho, rolagem e fechamento seguros. Integrar `usarModalAcessivel` somente após conferir seu comportamento em modais aninhadas.
- Confirmar descarte ao tentar fechar modal com alterações por botão, `Escape`, backdrop, navegação ou troca de módulo. `Escape` na confirmação cancela a ação; nenhuma operação destrutiva é disparada. Não permitir foco cair na tela bloqueada.
- Botões de ícone, chips, switches, campos, validação, carregamento e mensagens devem ter nomes/estados acessíveis; anunciar erros e resultados de forma adequada sem leitura repetitiva. Usar cabeçalhos/associações corretas na tabela e não confundir leitor de tela com contagem falsa de páginas.
- Preservar foco visível, contraste e áreas de toque do projeto. Testar teclado, leitor de tela quando disponível, zoom e telas estreitas; registrar ferramenta/ambiente e limitações.

---

## 11. Arquitetura e boas práticas

- Seguir arquitetura existente **tela → caso de uso → repositório/infraestrutura**, chamando somente endpoints da Spec 27; nunca usar Admin SDK no frontend, escrever privilégios no Firestore diretamente ou emitir claims pelo navegador.
- Centralizar mapeamento de capabilities, labels e apresentação; reusar enum/presets reais, retornando cópias. `Personalizado` é estado visual, não novo preset persistido nem capability.
- Separar lógica pura de formulários, comparação de mudanças, seleção de preset, visibilidade e mapeamento de erros dos componentes Vue, quando houver ganho real de teste. Não criar framework genérico ou store global sem necessidade.
- Preserve o guard atual para capability única e adicione suporte explícito a **qualquer uma** apenas onde necessário. Testar que rota antiga não passa a aceitar outra capability por engano.
- Gerenciar observadores, requisições, timers e componentes de modal: limpeza ao desmontar, nenhum listener duplicado, estado reativo ao contexto e proteção contra respostas fora de ordem.
- Usar códigos de erro estáveis fornecidos pela fundação; não derivar regra de segurança de texto de erro. Cancelar ou ignorar respostas antigas quando possível.
- Dados pessoais ficam na memória apenas pelo tempo necessário. Não colocar senha, dados pessoais, capabilities, IDs de operação sensíveis ou detalhes do cadastro em eventos de analytics, URL, localStorage, logs ou telemetria.
- Não refatorar módulos não relacionados; manter formatação e convenções do projeto, sem dependência nova, salvo aprovação. Rodar lint sem correção automática no baseline.

---

## 12. Plano de execução por lotes

### Lote 0 — Mapeamento e gate da Spec 27

Executar §2. Registrar contratos concretos e evidências de testes da fundação. **Saída:** não há necessidade de inventar endpoint, campo, formato de erro ou proteção de segurança.

### Lote 1 — Navegação e lista segura

Adicionar módulo, card, barra reativa, guard OR, listagem e estados. Integrar projeção e paginação reais. **Saída:** matriz de visibilidade e escopo funciona sem ler dados completos, e navegação anterior não regrediu.

### Lote 2 — Detalhes e edição

Implementar modal acessível, leitura autorizada, painel de capabilities, seleção de setores (só na criação), validação, salvamento, conflito e confirmação. **Saída:** apenas gestores elegíveis acessam e alteram dados, com proteção contra perda e sem inferência de preset.

### Lote 3 — Criação e status

Implementar cadastro, chips/presets, avisos, criação idempotente, ativação/desativação lógica e estados parciais. **Saída:** fluxo completo funciona em emuladores, com senha fora do cliente e auditoria confirmada pelo servidor.

### Lote 4 — Integração, regressão e documentação

Executar testes de §13, validação manual, acessibilidade, motion e regressão dos módulos existentes; atualizar documentação e plano de publicação. **Saída:** critérios locais de §14 comprovados ou pendências explicitamente registradas, sem alegar aceite de segurança incompleto.

Em cada lote, registrar objetivo, arquivos, testes/resultados e pendências; não avançar diante de stop condition.

---

## 13. Testes e validação obrigatórios

### 13.1 Automatizados — navegação e política de UI

- Home, barra e guard com somente `usuarios_ver`, somente `usuarios_gerenciar`, ambas, nenhuma, capability ausente, usuário inativo, sessão revogada e primeiro acesso.
- `requerCapability` de uma única capability continua funcionando; nova condição OR aceita somente as capabilities oficiais apropriadas. Rotas antigas não mudam de autorização.
- Barra reativa com três/quatro itens, indicador correto, rota inicial e ativa, `aria-current`, destino e mudanças durante sessão/conta; sem crash ao zerar itens.
- `usuarios_ver` recebe apenas dados resumidos e não dispara requisição de detalhe; gestor de A vê A e A+B como resumo, abre A, não abre A+B, não visualiza B; gestor A+B pode abrir A+B. Servidor revalida após mudança de alcance.
- Paginação conforme contrato real, deduplicação, expiração/mudança de cursor, corrida de requisições e troca de operador sem vazamento. Busca/filtro, se implementados, refletem toda a consulta autorizada e não apenas a página em memória.

### 13.2 Automatizados — formulário, presets e modal

- Criação começa `Personalizado` e dez valores desligados; cada chip de preset gera matriz oficial copiada; sem mutação de enum; alterar switch seleciona `Personalizado`; retornar ao mapa equivalente não infere preset.
- Selecionar `Personalizado` preserva o mapa; substituir escolhas manuais pede confirmação; cancelar mantém estado. Edição existente não mostra/inferir preset e não grava origem.
- Campos obrigatórios, e-mail inválido/duplicado, setor vazio/externo/inativo, todos os switches desligados, payload sem senha/preset e erros do servidor. Dados legados inválidos não são apagados silenciosamente.
- Resumo e confirmação de criação/edição, aviso especial para concessão de gestão de usuários e Biblioteca global; cancelar sem gravação; desativar/reativar com confirmação e preservação do UID.
- Bloqueio visual de auto-desativação e auto-remoção e apresentação de recusa do servidor por último gestor ou concorrência. O teste não pode depender somente do bloqueio da UI.
- Conflito de versão, alteração fora do escopo, e-mail em uso, operação pendente/ambígua, perda de rede e retry com mesma identidade idempotente; nunca sucesso falso, dupla criação ou instrução de repetir às cegas.
- Limpeza ao logout, mudança de conta ou revogação; resposta atrasada não repovoa dados de usuário anterior; formulários sujos protegidos em saída de rota, `Escape`, backdrop e fechamento de modal.
- Testes para foco inicial, trap e retorno em modal e confirmação sobreposta, incluindo `Escape`; cancelar confirmação não fecha inadvertidamente a modal anterior nem executa ação.

### 13.3 Integração com emuladores e segurança

- Com a Spec 27 real, testar fluxo de criação, leitura e edição, alteração de e-mail mantendo UID e auditoria, atualização de capabilities, desativação, reativação e tratamento de falhas parciais. Usar apenas dados sintéticos e emuladores.
- Confirmar que usuário somente leitor não consegue obter detalhes por chamada direta e que cliente não altera privilégios/auditoria diretamente. Exercitar as Rules e endpoints, não só componentes.
- Criar conta com senha provisória server-side; sem colocá-la em componentes, analytics ou logs; validar primeiro acesso no fluxo existente. Preservar o risco documentado da senha conhecida após habilitação.
- Com duas sessões/dispositivos de teste, alteração de capabilities/e-mail ou desativação bloqueia sessão antiga em Firestore, Storage e Functions conforme garantias demonstradas da Spec 27 e exige novo login; alteração somente cadastral não provoca logout. Não confundir refresh de token com nova autenticação.
- Verificar criação/edição/status com auditoria persistida e ausência de senha/tokens. A UI não consulta auditoria como `usuarios_ver` e não implementa histórico visual.
- Se emuladores não comprovarem integração/revogação/Storage–Firestore, registrar exatamente o que falta e bloquear aceite integral desse requisito; não usar produção sem autorização.

### 13.4 Regressão manual e qualidade

- Testar, registrando dispositivo/resolução/ambiente: mobile estreito e desktop; navegação pela barra/home, listagem, modal longa, teclado, foco, rolagem, `Escape`, confirmações aninhadas, zoom, estados e motion reduzido. Confirmar labels e alvos de toque.
- Em contas sintéticas separadas, percorrer criação, e-mail duplicado, preset, personalizado, detalhes, mudanças autorizadas, proteção da própria conta, desativação/reativação e falhas de rede controladas.
- Regredir login/logout, primeiro acesso, recuperação de senha existente, FCM, setor ativo, Biblioteca, Solicitações, acesso a anexo final e formulário sujo; sem alterações de domínio.
- Executar `npm run test:unit`, testes de Rules/Functions e integração conforme repositório, `npx eslint .`, verificação de formato dos arquivos modificados, `npm run build` e `npm run build:prod`. Se não houver framework de componentes, adicionar testes puros/integração e validação manual detalhada sem instalar framework sem autorização. Testes de helpers isolados não substituem evidência de fluxo integrado.
- Registrar comandos, contagens, falhas preexistentes, etapas não executadas, ambiente e evidências. Não afirmar que teste manual ocorreu sem registrá-lo.

---

## 14. Critérios de aceite

### 14.1 Aceite local do módulo

- [x] Spec 27 implementada na base e suas garantias críticas demonstradas; contrato real, estado e limitações registrados.
- [x] Home e barra mostram Usuários para `usuarios_ver` **ou** `usuarios_gerenciar`; sem as duas não mostram nem permitem rota. Primeiro acesso e sessão inválida continuam protegidos.
- [x] Lista contém nome, cargo e situação; ação de detalhe aparece apenas para gestor e alvo elegível. Somente `usuarios_ver` não abre detalhes nem cria ou altera.
- [x] Escopo por interseção de setores vale para lista, detalhe e gestão, sem revelar dados além do contrato; setores imutáveis na edição, inclusive em alterações e concorrência.
- [ ] Modal acessível apresenta dados permitidos sem senha, permite editar campos aprovados, protege alterações não salvas e revalida acesso/versão no servidor. *(lógica e servidor testados; foco, teclado e leitor de tela sem validação no navegador)*
- [x] Criação tem campos obrigatórios, não coleta senha, começa em Personalizado com todos os switches desligados, aplica cópias dos cinco presets e nunca persiste/inferir origem de preset. *(funções puras testadas; renderização SSR confirma ausência de campo de senha; interação no navegador pendente)*
- [ ] Painel de switches é legível e acessível; avisos/confirmacões cobrem concessões globais/administrativas e operações relevantes. *(estrutura verificada por SSR: 10 switches em 3 grupos; legibilidade e acessibilidade reais sem validação no navegador)*
- [x] E-mail editável mantém UID; erros de duplicidade e sincronização parcial são comunicados sem sucesso falso; não há alegação de envio de e-mail.
- [x] Desativação é lógica, reativação é explícita, autoproteção e último gestor são aplicados no servidor. Não há exclusão física.
- [x] Operações concluídas são auditadas pela Spec 27; tabela de auditoria não foi introduzida e nenhum segredo aparece em UI/log/analytics.
- [x] Alterações sensíveis exigem novo login em todos os dispositivos conforme evidência da fundação; alterações apenas cadastrais não causam logout. Falhas parciais e sessão antiga têm comportamento seguro.
- [ ] Padrões de design, `route-fade`, `fade`, `modal-pop`, movimento reduzido, teclado, foco e mobile validados; barra e módulos antigos não regrediram. *(só tokens e classes existentes foram usados; validação visual pendente)*
- [ ] Testes, builds, lint e regressão aplicáveis executados com evidências; limitações sem teste não são apresentadas como sucesso. *(testes, builds e lint executados, §18; falta a regressão manual)*
- [x] Documentação alinhada e produção/Spec posterior tratadas separadamente.

### 14.2 Aceite controlado em produção — separado

Somente após autorização humana específica: confirmar fundação da Spec 27 publicada com segurança e bootstrap/IAM/Rules aprovados; publicar interface em sequência compatível; testar com contas novas e sintéticas autorizadas, sem alterar contas existentes sem autorização; verificar ações, auditoria, sessões em dois dispositivos, e-mail, escopo e rollback. Documentar resultado, ambiente, data e evidências. Não confundir aprovação da spec com autorização de deploy ou aceite de produção.

---

## 15. Stop conditions

Parar, registrar evidência, impacto e pergunta objetiva se:

1. Spec 27 não estiver implementada/validada, seus contratos não existirem ou garantias críticas de autorização, auditoria, sessões, último gestor ou recuperação estiverem incompletas. Não contornar com SDK direto ou confiança em UI.
2. O contrato seguro de listagem resumida, elegibilidade, setores, idempotência, erro parcial ou versão não for suficiente para executar o fluxo; não inventar campo, endpoint ou resposta.
3. For necessário expor detalhes ou setores a `usuarios_ver`, ou dados de usuário sem setor em comum com o gestor; não substituir proteção por esconder botão.
4. For necessário gravar preset, inferir papel de usuário existente, atribuir permissões por cargo, mudar matriz de capabilities, criar bypass `master` ou acrescentar hierarquia.
5. Uma operação de Authentication/Firestore tiver resultado ambíguo e a UI não conseguir representá-lo/encaminhá-lo com segurança, ou a solução exigir retry cego, exclusão de conta ou recuperação automática não autorizada.
6. For necessário mostrar/coletar senha, registrar segredos ou PII em analytics/logs, criar endpoint não autenticado ou enfraquecer Rules/claims/sessão.
7. O logout da sessão antiga ou o Storage depender de uma garantia não comprovada; não prometer bloqueio imediato apenas por `signOut` no navegador ou expiração de token.
8. O componente de modal acessível existente não puder suportar confirmação sobreposta e alterações não salvas sem conflito de foco/teclado, e a correção exigir redesign ou dependência relevante não aprovada.
9. A lista/paginação segura exigir leitura global, vazamento por cursor, índice/serviço externo ou tratamento de volume não aprovado. Não apresentar busca em página local como busca global.
10. For necessário mudar regra de Biblioteca/Solicitações, privacidade do anexo final, dados existentes, esquema ou comportamento de primeiro acesso além do previsto nas Specs 27–28.
11. For necessário executar deploy, bootstrap, alterar IAM, criar/editar contas reais ou dados existentes sem autorização específica.
12. Testes críticos não puderem demonstrar o requisito: registrar a pendência, não declarar aceite. Se houver falha preexistente, distinguir da regressão e pedir decisão quando impedir segurança.

---

## 16. Publicação, rollback e documentação

### 16.1 Plano sem execução automática

1. Conferir estado real de produção da Spec 26 e da fundação da Spec 27, incluindo endpoints, regras, migrações, índices, IAM e barreira de sessão. Não pressupor que estejam publicados apenas porque o código local existe.
2. Preparar tag/commit e sequência de publicação compatível; validar contratos de versões entre cliente e Functions. Não expor a interface antes da fundação segura. Se houver rollout misto, demonstrar que nenhuma versão acessa caminho antigo permissivo.
3. Planejar smoke com contas de teste novas, sintéticas e autorizadas; nenhum usuário preexistente deve ser alterado sem autorização. Validar criação, troca de senha, lista, escopo, e-mail, auditoria, login e sessões em dois dispositivos.
4. Rollback de Hosting não desfaz alterações em usuários, auditoria, claims ou operações pendentes. Usar o runbook da Spec 27 para reconciliação; não apagar/desabilitar contas automaticamente nem restaurar regras antigas permissivas sem análise. Registrar impactos e decidir correção para frente quando rollback não for seguro.
5. Qualquer deploy, bootstrap, teste real e recuperação em produção requerem autorização humana específica.

### 16.2 Atualizações obrigatórias

- Atualizar esta spec com resultado real, arquivos, commit, comandos, testes, limitações e status de produção.
- Atualizar `docs/decisoes/status-execucao.md`, índice, guia operacional/guia de publicação e documento mestre/steering quando o contrato ou estado vigente mudar. Descrever o módulo como entregue em produção somente após evidência.
- Documentar orientação de uso, escopo por setores, permissões, avisos, risco da senha fixa, troca no primeiro acesso, limitação de auditoria visual, tratamento de resultado pendente e ausência de e-mail automático.
- Atualizar backlog A2 apenas se a nota externa estiver disponível e houver autorização para modificá-la; caso contrário, propor atualização sem alegar alteração.
- Informar ao responsável: conclusão local, evidências, testes não executados, pendências da Spec 27, riscos, arquivos e plano de publicação/rollback. Separar explicitamente a futura spec de senha gerada e boas-vindas.

---

## 17. Referências do snapshot para navegação, sujeitas a verificação

- `src/enums/presets.js`: matriz e rótulos de presets, com cópias independentes; confirmar na base real.
- `src/composables/usarNavegacaoModulos.js`, `src/componentes/BarraInferior.vue`, `src/app/PaginaInicial.vue`: mapeamento de módulos, barra e home.
- `src/router/guards.js`: no snapshot, guarda de capability única; verificar extensão segura para OU.
- `src/componentes/tokens.css`, `ModalConfirmacao.vue`, `usarModalAcessivel.js` e Spec 19: componentes, foco e motion.
- Spec 27: contrato e garantias server-side obrigatórios; não presumir nomes de endpoints antes da implementação real.

---

## 18. Resultado da execução (2026-12-29)

**Estado de referência.** Branch `feature/v0.9.0`, base em `c22ad1f` (Spec 27 commitada). Alterações no working tree, sem commit. Diretriz do responsável: código novo sem comentários, nomes autoexplicativos, mínimo necessário.

**Extensão decidida durante a execução.** Ordenação por coluna (Nome, Cargo, Situação), sempre no servidor: `usuariosListar` aceita `ordenar_por` e `direcao`; seis índices compostos; cursor vinculado à ordenação (detalhes no §18 da Spec 27). Documentos sem o campo ordenado não aparecem nessa ordenação.

**Implementado**
- **Navegação:** rota `/usuarios`; guard com `requerAlgumaCapability` (OU) em `src/router/autorizacaoDeRota.js`, sem alterar `requerCapability`; card na home; barra inferior reativa com 3 ou 4 itens (`modulosDaBarra`); eventos de analytics sem PII.
- **Lista:** `PaginaUsuarios.vue`, `TabelaUsuarios.vue` (tabela semântica, cabeçalhos com `aria-sort`, ordenação no servidor, linhas empilhadas abaixo de 600px, ação só para gestor), `usarListaUsuarios.js` (paginação por cursor com pilha, proteção contra respostas fora de ordem e limpeza ao trocar de operador).
- **Modal de usuário:** `ModalUsuario.vue` (detalhes, edição, criação, desativar/reativar) com confirmações, aviso de novo login, aviso reforçado para `usuarios_gerenciar` e `biblioteca_gerenciar_global`, proteção da própria conta, formulário sujo, conflito de versão e tratamento de resultado incerto (consultar estado e tentar concluir com o mesmo id de operação). `CamposUsuario`, `PainelCapabilities` (dez switches em três grupos) e `SeletorSetores` (só na criação; na edição os setores aparecem como texto no bloco de informações); chips de preset só na criação, com `Personalizado` inicial.
- **Componentes novos (aprovados pela Spec 28 §10.1 e documentados no `MASTER.md`):** `BaseSwitch`, `ChipsSelecao`, `ModalFormulario`, ícones `IconeUsuarios`, `IconeDetalhes`, `IconeOrdenacao`; `ModalConfirmacao` ganhou slot; `usarModalAcessivel` ganhou pilha de modais (um único focus trap e um único Escape ativos). Nenhum token novo.
- **Dados:** `repositorioUsuarios.js` (callables em `southamerica-east1`, instância `functionsUsuarios`) e `casos_de_uso/usuarios.js` (regras puras: validação, diferença, efeitos, payloads sem preset nem senha, classificação de erros).

**Testes (resultados reais)**
- `npm run test:unit`: 337 testes, 336 ok, 1 ignorado (`.env.prod` ausente), 0 falhas.
- Integração com emuladores (inclui ordenação): 34/34. Regras: 218/218 (sem mudança nas Rules).
- `npx eslint .` sem erros; `npm run build` e `npm run build:prod` ok; Prettier ok nos arquivos novos.
- Renderização SSR (script descartável, fora do repositório) dos componentes de apresentação: `aria-sort`, botão "Ver detalhes de ...", texto neutro, ausência de botão de detalhe para quem só visualiza, 10 switches em 3 grupos, radiogroup de presets, ausência de campo de senha, erro inline.

**Ajuste de acessibilidade.** O aviso de impacto administrativo usa `--cor-texto` sobre `--cor-alerta-fundo` (e não `--cor-alerta`, que tem contraste 4.22, abaixo de AA; pendência já listada no MASTER §6).

**Validação em edição.** Em edição, só os campos alterados são validados (como o servidor), para não exigir preencher campo legado vazio que ninguém alterou.

**Sem prova (não marcado como aceito)**
- Qualquer comportamento no navegador: foco, focus trap, Escape em modais aninhadas, rolagem, barra no celular, leitor de tela, `prefers-reduced-motion`, contraste real.
- Fluxo ponta a ponta com as callables reais (o emulador de Functions não executa as funções neste setup, Spec 27 §17.6).
- Os componentes `.vue` e o composable `usarModalAcessivel` não têm teste automatizado (sem ambiente de DOM); os testes cobrem a lógica pura.

**Riscos.** Senha provisória `senha123` até o primeiro acesso (nunca exibida). Edição manual no Console fora do protocolo diverge o contador de gestores (relatado pelo bootstrap). Ordenar por coluna omite documentos sem o campo.

**Produção:** publicada em 2026-12-31; smoke feito. Pendente: remapeamento dos 2 usuários reais pelo módulo. **Spec de senha automática e e-mail de boas-vindas:** posterior.

---

## 19. Revisão de layout e regras (2026-12-30) — normativa

Esta seção registra decisões do responsável tomadas depois da execução da §18. Ela basta, junto com as seções anteriores, para reimplementar o módulo do zero. Onde divergir do texto anterior desta spec, vale esta seção. Tudo usa tokens de `src/componentes/tokens.css` e componentes de `src/componentes/`; nenhuma dependência nova.

### 19.1 Princípio de consistência

Criação e edição de usuário seguem o mesmo padrão de **Novo arquivo**, **Editar arquivo** e **Nova solicitação**: página própria, cabeçalho com a seta ← do `CabecalhoPagina` (aparece sozinha em rota interna de módulo), sem botão "Voltar" e sem modal de formulário. A mesma ação tem a mesma aparência e o mesmo lugar em todos os módulos.

### 19.2 Rotas

| Rota | Nome | Componente | Guard |
|---|---|---|---|
| `/usuarios` | `usuarios` | `PaginaUsuarios.vue` | `requerAlgumaCapability: [usuarios_ver, usuarios_gerenciar]` |
| `/usuarios/novo` | `usuario-novo` | `PaginaUsuarioForm.vue` | `requerCapability: usuarios_gerenciar` |
| `/usuarios/:id/editar` | `usuario-editar` | `PaginaUsuarioForm.vue` (mesmo componente; modo pela presença de `:id`) | `requerCapability: usuarios_gerenciar` |

- As rotas novas ficam no mapa rota → módulo como `MODULO.USUARIOS` (a barra destaca Usuários) e **não** são rotas iniciais de módulo (por isso a seta ← aparece).
- Analytics: `TELAS.USUARIO_NOVO = 'usuario_novo'`, `TELAS.USUARIO_EDITAR = 'usuario_editar'`; `PARAMS_ERRO_FORMULARIO` com as mesmas chaves e valores.
- A rota `/usuarios/novo` é declarada antes de `/usuarios/:id/editar`.
- O id do usuário vai na URL (é o UID, não é dado pessoal). Nenhum outro dado do cadastro vai para URL, `localStorage` ou analytics.

### 19.3 Página de lista (`/usuarios`)

**Cabeçalho.** Título "Usuários", subtítulo fixo **"Todos os setores que você atua"**. Ação "Novo usuário" (`BaseBotao` primário) só para `usuarios_gerenciar`; navega para `usuario-novo`.

**Ordem dos blocos.**
1. `EstadoCarregando` ("Carregando usuários...") só até a primeira resposta.
2. Depois disso, sempre: componente de busca (§19.4), oculto apenas em erro de sessão.
3. Abaixo da busca, um dos três: `MensagemFeedback` de erro com "Tentar novamente" (exceto erro de sessão); `EstadoVazio` "Nenhum usuário encontrado" com descrição "Nenhum usuário corresponde à pesquisa." quando há busca ativa, ou "Não há usuários na sua abrangência." sem busca; ou a tabela.
4. A busca nunca some por causa de erro ou lista vazia, para o usuário poder corrigir a pesquisa.

**Tabela** (`TabelaUsuarios.vue`). Colunas Nome | Cargo | Situação | Ações (a última só para gestor).
- **Situação**: chip "Ativo" (`--cor-sucesso` sobre `--cor-sucesso-fundo`) ou "Inativo" (`--status-cancelada` sobre `--status-cancelada-fundo`), raio 999px, `--fonte-tamanho-sm`, peso 600. Cabeçalho e célula **centralizados** (≥ 600px).
- **Ações**: cabeçalho e célula **centralizados**. Botão de ícone `IconeEditarUsuario` (ficha com lápis, SVG local fornecido pelo responsável), 20px, alvo mínimo 44×44, cor `--cor-primaria`, hover `--cor-primaria-clara`, `aria-label="Editar {nome}"`. Emite `editar(id)`; a página navega para `usuario-editar`. Não existe mais "Ver detalhes" nem modal de detalhes.
- Ordenação por coluna e layout empilhado abaixo de 600px seguem a §18.

**Total.** Abaixo da tabela, texto `--fonte-tamanho-sm`, `--cor-texto-suave`, `aria-live="polite"`: **"{x} de {y} usuários"** ("usuário" no singular quando y = 1).
- `y` = `total` devolvido pelo servidor (§19.5), já considerando a busca.
- `x` = quantos usuários foram exibidos até o fim da página atual = `(página − 1) × 15 + itens da página`. Página = profundidade da pilha de cursores. 15 itens por página.
- Se o servidor não devolver `total` (versão antiga), usar a quantidade de itens da página.

**Paginação.** "Anterior" e "Próxima" (`BaseBotao` secundário) **só são renderizadas quando existe a página correspondente** (pilha de cursores com mais de um item; `proximo_cursor` não nulo). Sem nenhuma das duas, o `<nav>` não é renderizado. Com só uma, "Anterior" fica à esquerda e "Próxima" à direita. Desabilitadas enquanto carrega.

### 19.4 Componente de busca (`BuscaUsuarios.vue`)

Um único controle visual, em linha, acima da tabela: **seletor de campo | texto livre | botão lupa**, dividindo a mesma borda (`--cor-borda`, `--raio-md`, `--sombra-card`, fundo `--cor-superficie`; borda `--cor-primaria` em `:focus-within`). `form role="search"` com `aria-label="Pesquisar usuários"`. Altura 48px.

**Seletor de campo** (não usar `<select>` nativo; o menu nativo não aceita estilo):
- Botão gatilho com o rótulo do campo atual e `IconeSetaBaixo` (chevron, 18px) à direita; largura mínima 7.5rem (6.5rem abaixo de 600px); fundo `--cor-fundo`, peso 600; separado do texto por borda à direita. Hover e aberto: fundo `--cor-primaria-clara`, texto e chevron `--cor-primaria`; o chevron gira 180° (`transform`, `--dur-2`).
- `aria-haspopup="listbox"`, `aria-expanded`, `aria-controls`, `aria-label="Pesquisar por: {campo}"`.
- Menu suspenso `role="listbox"` abaixo do gatilho (`--espaco-xs` de distância), largura mínima 15rem, fundo `--cor-superficie`, borda, `--raio-md`, `--sombra-card`, padding `--espaco-xs`, transição `fade-slide-up`.
- Opções (`role="option"`, `aria-selected`), altura mínima 44px, `--raio-sm`: **Nome** ("Nome completo do usuário") e **Cargo** ("Cargo ou função"), rótulo em peso 600 e descrição em `--fonte-tamanho-sm` `--cor-texto-suave`. Opção ativa por teclado ou mouse: fundo `--cor-fundo`. Selecionada: fundo `--cor-primaria-clara`, texto `--cor-primaria` e ✓ à direita.
- Teclado: ↓/↑ no gatilho abrem; no menu ↓/↑ circulam, Home/End vão ao extremo, Enter/Espaço escolhem, Escape fecha e devolve o foco ao gatilho, Tab fecha. Clique fora fecha. Ao abrir, o foco vai para a lista com a opção atual ativa (`aria-activedescendant`).
- Padrão: Nome.

**Texto livre.** `type="search"`, `maxlength=80`, `enterkeyhint="search"`, sem autocomplete, placeholder "Pesquisar por {campo em minúsculas}". **Nunca é desabilitado durante o carregamento** (a busca roda enquanto o usuário digita; desabilitar tiraria o foco).

**Botão lupa.** `IconePesquisa` 20px, `aria-label="Pesquisar"`, `type="submit"`, 48px de largura mínima, inserido com margem `--espaco-xs` dentro da barra. **Estilo secundário** (igual a `BaseBotao` secundário: fundo `--cor-superficie`, ícone `--cor-primaria`, borda `--cor-borda`, hover borda `--cor-primaria`), porque a busca é automática e a lupa não é CTA.

**Comportamento.**
- Busca automática 400 ms depois da última tecla; Enter ou lupa buscam na hora (cancelando o atraso).
- Trocar o campo com texto preenchido refaz a busca imediatamente; com texto vazio, só troca o campo.
- Não reenviar a busca se campo e texto (aparado) forem iguais aos da última enviada.
- Texto vazio = listagem sem filtro.
- Toda nova busca volta para a primeira página (pilha de cursores reiniciada) e mantém a ordenação escolhida.
- Respostas fora de ordem são descartadas (contador de requisição do composable).
- O composable `usarListaUsuarios` expõe `busca`, `total`, `pagina`, `exibidosAteAgora`, `filtrando` e `buscar({ campo, texto })`; ao trocar de operador, a busca volta ao padrão e o total a 0.

### 19.5 Busca e total no servidor

Contrato em Spec 27 §17.5 (`usuariosListar`). Resumo para a UI:
- Entrada opcional `busca_campo` (`nome_completo` | `cargo`) e `busca_texto`; o repositório só envia os dois quando o texto aparado não é vazio.
- Correspondência "contém", sem diferenciar maiúsculas, minúsculas nem acentos.
- Saída ganha `total`. Paginação por cursor e ordenação inalteradas.
- A busca nunca é feita só sobre a página carregada no cliente: o servidor filtra todo o escopo autorizado (§5.2 e stop condition 9 continuam valendo).

### 19.6 Página de formulário (`PaginaUsuarioForm.vue`)

**Cabeçalho.** "Novo usuário" ou "Editar usuário"; na edição, subtítulo = nome do usuário. Seta ← padrão.

**Estrutura.** `ContainerPagina` → `CabecalhoPagina` → transição entre estados (`opacity` + `translateY(--motion-y)`, `--dur-2`) → `BaseCard` com o formulário. Estados: carregando ("Carregando usuário..."; na edição já nasce carregando para evitar o flash vazio → preenchido), indisponível (escopo negado: `MensagemFeedback` info "Detalhes indisponíveis para sua abrangência."), erro de carga com "Tentar novamente", formulário.

**Ordem dentro do card.**
1. (Edição) Resumo do usuário (§19.7).
2. Textos de apoio: "Você não pode desativar a própria conta." (própria conta) ou "Salve as alterações antes de mudar a situação." (edição com alterações); na criação, "A conta terá acesso provisório e exigirá a troca da senha no primeiro acesso."
3. Alertas operacionais (operação pendente, falha, resultado incerto com "Consultar estado" e "Tentar concluir", "Recarregar dados" em conflito).
4. Campos (§19.9) e, na criação, setores (§19.8).
5. Seção "Permissões": chips de preset (só criação) e painel de capabilities (sem mudança).
6. `MensagemFeedback` de sucesso.
7. Ações em `.acoes-responsivas`, no fim do card. Criação: "Criar usuário". Edição: "Desativar usuário" (destrutivo) ou "Reativar usuário" (secundário) e "Salvar alterações" (primário, desabilitado sem alterações). Desativar/reativar ficam desabilitados com alterações pendentes; desativar também na própria conta.

**Conclusão.** Após sucesso confirmado pelo servidor: mostrar a mensagem de sucesso (`MENSAGENS_DE_SUCESSO`), bloquear as ações, deixar de considerar o formulário sujo e voltar para `/usuarios` após 600 ms (mesmo padrão do formulário de arquivo). A lista recarrega ao montar.

**Saída e sessão.** Proteção de formulário sujo pelo guard de rota (`registrarGuardaFormulario`), igual às outras páginas; não há mais confirmação própria de "Descartar alterações". Perda de sessão ou troca de operador: limpar estado e ir para `/usuarios` (o guard leva ao login se for o caso). Mudar o `:id` com a página aberta recarrega. Ao desmontar: cancelar o temporizador e invalidar respostas pendentes.

### 19.7 Resumo do usuário na edição (`ResumoUsuario.vue`)

- **Linha 1, duas colunas (≥ 600px; empilhadas abaixo):** Identificador (UID, quebra em qualquer ponto) | Situação (mesma chip da tabela).
- **Linha 2:** título "Setores" e os setores **por extenso** (nome, nunca o id) em grade de **no máximo 3 colunas** (≥ 600px; uma coluna abaixo).
- Se o usuário tiver **mais de 3 setores**, mostrar os 2 primeiros e, na terceira coluna, o botão de texto sublinhado **"ver outros X setores"** (X = total − 2, cor `--cor-primaria`, peso 600). O botão abre uma `ModalFormulario` "Setores do usuário" com todos os setores, um abaixo do outro.
- Rótulos em `--fonte-tamanho-sm`, peso 600, `--cor-texto-suave`. Setores continuam somente leitura.

### 19.8 Setores na criação (`SeletorSetores.vue`): autocomplete múltiplo

Substitui a lista de checkboxes; precisa continuar limpo com 20+ setores.
- Label "Setores *". Caixa com aparência de input (min 44px, `--raio-md`, borda `--cor-borda`, `--cor-primaria` em foco/aberta, `--cor-erro` com erro) contendo os **selecionados como chips** e, no fim, o campo de texto de filtro ("Buscar setor" quando não há seleção). A caixa quebra linha e rola a partir de 8.5rem de altura.
- Chip: fundo `--cor-primaria-clara`, texto e borda `--cor-primaria`, raio 999px, `--fonte-tamanho-sm`, peso 600, texto com reticências; botão "×" (24×24, `aria-label="Remover {setor}"`).
- Lista suspensa ao focar/digitar, abaixo da caixa (fundo superfície, borda, `--raio-md`, `--sombra-card`, até 14rem com rolagem). Topo da lista: **"Selecionar todos"** e **"Desmarcar todos"** (texto `--cor-primaria`, peso 600; desabilitados quando não há o que fazer). Com filtro ativo, "Selecionar todos" adiciona só os setores filtrados.
- Opções de 44px com ✓ quando selecionada (`aria-selected`, peso 600); hover ou opção ativa com `--cor-primaria-clara`. Clicar alterna sem fechar a lista. Filtro sem acento e sem diferenciar maiúsculas. Mensagens "Nenhum setor encontrado" / "Nenhum setor disponível".
- Acessibilidade: input `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-autocomplete="list"`, `aria-required`, `aria-invalid` e `aria-describedby` do erro; lista `role="listbox"` `aria-multiselectable="true"`.
- Teclado: ↓/↑ navegam (abrindo se fechada), Enter alterna a opção ativa, Escape fecha, Backspace com filtro vazio remove o último chip. Clique fora ou foco saindo do componente fecha e limpa o filtro.
- Emite `tocar` ao fechar ou alterar a seleção (dispara a validação do campo).

### 19.9 Campos obrigatórios, validação em tempo real e máscara

- Todos os campos são obrigatórios: Nome completo, E-mail, Celular, Comum congregação, Cargo e (criação) Setores. A label mostra **"*"** em `--cor-erro`, com `aria-hidden`; o campo recebe `aria-required="true"` e `aria-invalid` quando há erro.
- **Tempo real:** o erro de um campo aparece a partir do primeiro *blur* dele (ou da primeira alteração de setores) e depois acompanha a digitação, sem esperar o clique em salvar. Ao clicar em "Criar usuário" ou "Salvar alterações", todos os campos passam a mostrar seus erros; com erro, a confirmação não abre.
- Regras (front): nome 2–120 caracteres; e-mail na máscara simples `^[^\s@]+@[^\s@]+\.[^\s@]+$`; celular com **10 ou 11 dígitos** (DDD + número); comum até 120 e cargo até 80, ambos não vazios; pelo menos um setor. O servidor continua aceitando 8–15 dígitos no celular (Spec 27), por isso a regra do front é mais estrita, não divergente.
- Na edição, só os campos alterados são validados (como o servidor), para não obrigar a corrigir um campo legado que ninguém alterou.
- **Máscara do celular** aplicada enquanto digita: só dígitos, no máximo 11; formatos `(DD`, `(DD) N…`, `(DD) NNNN-NNNN` (10 dígitos) e `(DD) NNNNN-NNNN` (11). Placeholder "(11) 91234-5678", `type="tel"`, `inputmode="numeric"`. Na edição, o valor salvo é exibido mascarado quando tem até 11 dígitos. Comparar alterações de celular **só pelos dígitos** (a máscara não conta como alteração). O valor enviado é o texto mascarado; o servidor aceita parênteses, espaço e hífen.
- `BaseInput` ganhou: `obrigatorio` (asterisco + `aria-required`), `inputmode`, evento `blur`, e reaplica no DOM o valor do modelo depois da máscara (quando a máscara devolve o mesmo valor, o Vue não reescreveria o input).

### 19.10 Confirmação de criação

`ModalConfirmacao` "Criar usuário", mensagem "Confirme os dados do novo usuário.", botão "Criar usuário".
- **Não exibe permissões nem alertas** (nenhum aviso de gestão de usuários, Biblioteca global ou "nenhuma permissão" nesta confirmação). Isso substitui o item 8 da §7 e o trecho de "confirmação reforçada" da §8 para a criação.
- Bloco de dados: fundo `--cor-fundo`, borda `--cor-borda`, `--raio-md`, padding `--espaco-md`; lista de definição em grade (1 coluna; 2 colunas a partir de 600px). Cada item: rótulo `--fonte-tamanho-sm` `--cor-texto-suave` e valor em peso 600 `--cor-texto`, com quebra em qualquer ponto.
- Ordem e largura: Nome completo (linha inteira), E-mail (linha inteira), Celular | Cargo (lado a lado), Comum congregação (linha inteira), Setores (linha inteira; título "Setor" quando é só um) como chips `--cor-primaria-clara` / `--cor-primaria`, raio 999px.

### 19.11 Confirmação de edição

`ModalConfirmacao` "Salvar alterações", mensagem "Confirme as alterações de {nome}.", botão "Salvar". Mesmo bloco visual da §19.10:
- Um item por campo cadastral **alterado**, na ordem Nome completo, E-mail, Celular, Cargo, Comum congregação, cada um em linha inteira: valor anterior (peso normal, `--cor-texto-suave`, riscado; "—" se vazio) → valor novo (peso 600). Texto oculto "Antes:"/"Depois:" para leitor de tela. Celular exibido com máscara.
- "Permissões ativadas": chips `--cor-sucesso` sobre `--cor-sucesso-fundo`. "Permissões desativadas": chips `--status-cancelada` sobre `--status-cancelada-fundo`. Só aparecem se houver.
- Avisos (novo login em todos os dispositivos, novo e-mail sem verificação, concessão de gestão de usuários ou de Biblioteca global): **um único** `MensagemFeedback` tipo alerta com lista; os de impacto administrativo primeiro. Sem negrito e sem vários blocos vermelhos.

### 19.12 Outras confirmações (textos)

- **Desativar usuário** (destrutiva): "{nome} perderá o acesso ao portal: será desconectado e não conseguirá entrar até ser reativado. A conta não é excluída e o histórico é preservado."
- **Reativar usuário:** "{nome} voltará a ter acesso. A senha não é redefinida e o usuário precisará entrar novamente."
- **Substituir permissões** (troca de preset com ajuste manual) e **Recarregar dados** (conflito com formulário sujo): sem mudança.

### 19.13 Solicitações com fila e próprias ao mesmo tempo

Correção de navegação fora do módulo Usuários, registrada aqui por ter sido decidida junto.
- Quem tem `solicitacoes_ver_setor` **e** `solicitacoes_ver_proprias` precisa alcançar as duas telas pela interface.
- A troca entre as duas telas é o `BotaoAlternarVisao` no slot `acoes` do `CabecalhoPagina` (à direita do título), **só com ícone** (Lucide `chevrons-down-up-offset`, `IconeAlternarVisao`, 22px; um texto curto "Fila"/"Minhas" foi testado e descartado). Visual de ícone, não de botão: `--cor-primaria`, sem borda nem fundo, fundo circular `--cor-primaria-clara` só no hover, alvo de 44×44. Nome acessível e `title`: "Ir para Minhas solicitações" na Fila e "Ir para Fila de solicitações" em Minhas. No desktop fica à esquerda do "Nova solicitação"; no celular fica sozinho no cabeçalho.
- **Minhas solicitações** tem o subtítulo "Setor ativo: {nome do setor ativo}", como a Fila e a Biblioteca mostram o setor ativo no subtítulo.
- Em **Minhas solicitações**, "Nova solicitação" (primário, se houver `solicitacoes_criar`) continua no slot de ações, à direita.
- **CTA principal centralizado no `BotaoCriar`** (decisão de 2026-12-30): cada tela tem um único CTA de criação ("Novo usuário", "Nova solicitação", "Novo arquivo"), declarado no slot `acoes` do `CabecalhoPagina`, e a mesma ação não se repete na tela. O botão "Nova solicitação" do estado vazio de Minhas solicitações foi removido.
  - A partir de 600px: `BaseBotao` primário com "+" (Lucide `plus`, `IconeMais`, 20px) e o rótulo completo, no cabeçalho.
  - Abaixo de 600px: **botão flutuante** em pílula, altura 56px, "+" de 24px e rótulo curto (**"Novo"**/**"Nova"**, prop `rotuloCurto`) em `--fonte-tamanho-lg`. `position: fixed` no canto inferior direito, `--espaco-md` da borda e acima da `BarraInferior` (`bottom: 60px + safe-area + --espaco-md`), `z-index` 40 (abaixo da barra, 50, e das modais, 100), sombra `--sombra-flutuante` (token novo, `0 2px 6px rgba(28,36,48,.2)`).
  - Nome acessível e `title`: sempre o rótulo completo, que contém o texto visível (WCAG 2.5.3).
  - Enquanto montado, o componente põe `com-botao-flutuante` no `<body>`, que aumenta o `padding-bottom` da página (84px + 56px + `--espaco-md`) para o botão não cobrir o último item; a classe sai ao desmontar.
- `CabecalhoPagina` alinha título e ações pelo centro vertical.
- `FiltrosSolicitacoes` (Fila e Minhas): abaixo de 600px, os chips de status ficam numa única linha com rolagem horizontal; a faixa vai até as bordas da tela e o chip cortado indica que há mais opções. Barra de rolagem oculta.
- `CabecalhoPagina` quebra linha quando título e ações não cabem lado a lado (área do título com base de 10rem): as ações descem para baixo do título em vez de espremer ou cortar o título, com a largura natural. O título nunca é cortado.
- Analytics: `solicitacoes_alternar_visao` com `destino` = `fila` | `proprias`.
- Com só uma das capabilities, nenhum desses botões aparece.
- Na **home**, para quem tem as duas, o card único "Solicitações" vira dois cards no mesmo padrão: "Fila de solicitações" ("Acompanhe e trate solicitações do setor.") e "Minhas solicitações" ("Abra e acompanhe as solicitações que você criou."), com eventos `ACOES.INICIO_ABRIR_FILA` e `ACOES.INICIO_ABRIR_MINHAS_SOLICITACOES`. Com uma só, mantém o card único.
- A **barra inferior** mantém um único item Solicitações e continua priorizando a fila (`destinoDoModulo`).
- Função pura `atalhosDeSolicitacoes({ podeVerFila, podeVerProprias })` em `usarNavegacaoModulos.js` devolve as rotas na ordem fila, próprias; testada em `tests/unit/navegacaoModulos.test.js`.

### 19.14 Ícones e design system

- Ícones locais em `src/componentes/icones/`, no padrão de `IconeBase` (SVG 24×24, `stroke="currentColor"`, `aria-hidden`): `IconeEditarUsuario` (fornecido pelo responsável), `IconePesquisa` (lupa), `IconeSetaBaixo` (chevron, Lucide `chevron-down`).
- `MASTER.md` registra os ícones, as props novas do `BaseInput` e as regras "criação/edição são páginas" e "obrigatórios com * e validação em tempo real".
- Nenhum token novo. O branco do ícone de botão primário não é mais usado na busca.

### 19.15 Testes desta revisão

- Unitários: `formatarCelular` (máscara e limite de 11 dígitos), regra de 10–11 dígitos, celular mascarado não conta como alteração (`tests/unit/usuariosCasoDeUso.test.js`); `atalhosDeSolicitacoes`, rotas `usuario-novo`/`usuario-editar` no módulo Usuários e prioridade da fila (`tests/unit/navegacaoModulos.test.js`).
- Integração (`tests/integracao/usuarios.test.js`): total sem busca, busca por nome com acento e caixa diferentes, busca por cargo, texto só com espaços, paginação com busca e total estável, busca inválida, texto longo e cursor inexistente. **Não executados** nesta revisão por falta de Java no host; rodar no container.
- Pendente no navegador: menu do seletor de busca, autocomplete de setores, validação em tempo real, resumo com "ver outros X setores", confirmações, atalhos de solicitações e telas de 375px. Os cenários de `docs/regressao/usuarios.md` que citam modal de detalhes/criação estão desatualizados.

### 19.16 Analytics do módulo (2026-12-30)

Mesmo padrão do resto do app: `dispararEvento(nome, parametros)` de `src/servicos/firebase/analytics.js`, nomes em `ACOES`/`ERROS` e valores em `PARAMS_*` de `src/enums/eventosAnalytics.js`. Só envia em `VITE_APP_MODE=producao`. Lista completa, parâmetros e relatórios em `docs/guias/analytics-eventos.md` (§4.7, §5 e §6.3.1).
- **Privacidade:** nenhum evento leva nome, e-mail, celular, setores, UID, id de operação ou texto de busca. Parâmetros permitidos: `campo`, `direcao`, `preset`, `acao`, `alteracao`, `formulario`, `motivo`, `operacao`, `codigo`.
- **Telas:** `acesso_tela` com `usuarios`, `usuario_novo`, `usuario_editar` (automático pelo guard).
- **Lista:** `usuarios_novo`, `usuarios_editar`, `usuarios_ordenar` (`campo`, `direcao`), `usuarios_buscar` (`campo`, só com texto), `usuarios_paginar` (`direcao`).
- **Formulário:** `usuarios_aplicar_preset` (`preset`), `usuarios_ver_setores`, `usuarios_abrir_confirmacao` (`acao` = criar, salvar, desativar, reativar; não dispara nas confirmações de preset e recarga), `usuarios_acompanhar_operacao` (`acao` = consultar, concluir).
- **Sucesso confirmado pelo servidor:** `usuarios_criar` (`preset` = chip selecionada), `usuarios_salvar_edicao` (`alteracao` = `cadastro` ou `acesso`, este quando muda e-mail ou permissões), `usuarios_alterar_situacao` (`acao`).
- **Erros:**
  - `erro_formulario` com `formulario` = `usuario_novo`/`usuario_editar`. Usa `motivo = validacao` ao tentar criar ou salvar com erro; a validação em tempo real não dispara. Usa `motivo = integracao` com `codigo` quando o servidor recusa ou não confirma.
  - `erro_integracao_firebase` com `operacao` = `listar_usuarios`, `carregar_usuario`, `carregar_setores_usuario` ou `alterar_situacao_usuario`, mais `codigo`.
  - `codigo` é o código estável do servidor (`details.codigo`) ou, sem ele, a categoria do erro (ex.: `incerto`). Resultados `ocupado` e `obsoleto` não geram evento.
- `usarOperacaoUsuario` devolve `codigo` junto com `categoria` nas falhas, para alimentar esse parâmetro.

