# Spec 28 — Interface e conclusão do módulo de gestão de usuários

**Projeto:** Secretaria Musical / Portal Musical — Vue + Firebase  
**Status:** proposta para revisão; não implementada nem publicada.  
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
4. A lista contém **nome, cargo, situação e coluna de ação**. Quem apenas visualiza não recebe ação de detalhes. Para o gestor, somente linhas elegíveis oferecem ícone de detalhes com rótulo acessível.
5. Lista: pelo menos um setor em comum. Detalhes/gestão: **todos os setores atuais do alvo** devem estar no alcance do gestor. Em mudança de setores, os vínculos antigos e novos devem estar no alcance, conforme o contrato da Spec 27. Não revelar dados de setores externos.
6. A indicação de elegibilidade e a resposta resumida vêm da fundação server-side. A interface não calcula elegibilidade a partir de setores ocultos nem trata a indicação como autorização definitiva: o servidor revalida ao abrir e ao salvar.
7. A ação de detalhes abre uma **modal** com todas as informações administrativas permitidas pelo contrato da Spec 27, exceto senha, tokens, segredos e dados internos de segurança. Os campos editáveis ficam na própria modal.
8. Exclusão é **lógica**: ação rotulada como desativar, com confirmação. Não apagar conta, documento, histórico ou subcoleções. Permitir reativação conforme o contrato da Spec 27.
9. O gestor não pode desativar a si próprio nem remover sua própria `usuarios_gerenciar`. A operação não pode deixar o sistema sem gestor ativo; o servidor é autoridade inclusive em concorrência.
10. Um gestor autorizado pode conceder qualquer capability oficial, inclusive `usuarios_gerenciar` e `biblioteca_gerenciar_global`, mesmo que ele próprio não a possua. A interface adverte sobre as consequências e exige confirmação; não inventar restrição adicional por preset ou cargo.
11. Criação exige nome completo, e-mail, celular, comum congregação, cargo e pelo menos um setor autorizado. Os campos do contrato de sistema são gerados pelo servidor. O mapa completo de capabilities pode ter todos os valores desligados.
12. Não há campo de senha. A fundação aplica temporariamente `senha123`, com troca obrigatória no primeiro acesso. Não enviar senha ao servidor pelo cliente nem exibi-la em interface, analytics, logs ou mensagens. O risco da senha pública após habilitação deve estar destacado no runbook; geração de senha e boas-vindas não integram esta entrega.
13. Presets `master`, `admin`, `subadmin`, `user` e `readonly` são opções visuais **somente na criação** e copiam uma configuração inicial. Nenhum nome, origem ou vínculo de preset é persistido no usuário ou nas claims. Não inferir preset na edição de usuários existentes.
14. O cadastro começa com chip **Personalizado** selecionada e todos os switches desligados. Selecionar um preset aplica uma cópia completa da matriz vigente da Spec 26. Após qualquer mudança manual de switch, selecionar visualmente **Personalizado**, mesmo se o mapa voltar a coincidir com um preset; não inferir correspondência automaticamente.
15. O painel de capabilities é espaçoso, agrupado e confortável para interação, com switches acessíveis e descrições claras. O estado é refletido por texto/acessibilidade além da cor.
16. Mudanças de capabilities, setores, situação ou e-mail exigem reautenticação do usuário afetado em todos os dispositivos, conforme as garantias da Spec 27. Alterações apenas de nome, celular, comum congregação ou cargo não devem causar logout. A interface informa o efeito sem prometer revogação quando o servidor não a confirmou.
17. Toda alteração administrativa deve ser auditada pela fundação da Spec 27. A tabela de eventos de auditoria é futura e **não integra** esta entrega. `usuarios_ver` não pode consultar auditoria; sua eventual exposição futura será apenas para `usuarios_gerenciar` com escopo apropriado.
18. A alteração de e-mail preserva o UID e a auditoria, é executada pelo servidor entre Authentication e Firestore, mantém o novo endereço não verificado e trata falhas parciais. Recuperação de senha continua sendo do próprio usuário.
19. Manter cargo apenas como informação e capabilities/setores como base de autorização; não criar hierarquia, permissões novas, bypass por `master` ou acesso global implícito.
20. Se a fundação segura estiver incompleta, não implementar um caminho alternativo de escrita direta para terminar a UI. Aplicar as stop conditions.

---

## 2. Pré-condições e mapeamento — Lote 0

1. Ler `README.md`, índice de docs, documento mestre, steering 01–05, status vivo e as Specs 13, 16, 19, 20, 22–28. Respeitar a precedência documentada no projeto e parar diante de conflito real.
2. Confirmar implementação real da Spec 27: endpoints, schemas, erros, idempotência, paginação, dados resumidos, elegibilidade, obtenção de setores autorizados, tratamento de operação pendente, revogação de sessão, auditoria, testes e runbook. Verificar resultado e commit, não somente o texto da spec.
3. Confirmar que as garantias críticas da Spec 27 foram validadas, em especial sessão antiga no Firestore/Storage/Functions, auditoria, escopo integral, alterações concorrentes e último gestor. Se uma delas estiver pendente ou dependente de teste real, não afirmar segurança completa nem considerar o módulo pronto: registrar o gate e seguir somente se a execução desta spec não contornar a pendência.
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
- Na criação e edição oferecer apenas setores válidos que o servidor autorize. Não carregar nomes de setores externos nem revelar os que faltam em uma linha parcialmente fora do alcance.
- Se a fundação não fornecer um contrato seguro para lista de setores elegíveis ou lista agregada, parar. Não fazer leitura direta ampla, nem usar dados desatualizados como autoridade.
- Alvo em A+B por gestor somente de A: aparece na lista resumida se o contrato o autorizar, sem ação de detalhes. Mensagem genérica opcional, por exemplo “Detalhes indisponíveis para sua abrangência”, sem citar B. Para leitor de tela, a ausência/indisponibilidade deve ser compreensível sem depender apenas de cor ou tooltip.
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

- Campos editáveis: nome, e-mail, celular, comum congregação, cargo, setores e capabilities. A situação é alterada por ação explícita de ativar/desativar com confirmação própria, não por gravação acidental de switch.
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

Implementar modal acessível, leitura autorizada, painel de capabilities, seleção de setores, validação, salvamento, conflito e confirmação. **Saída:** apenas gestores elegíveis acessam e alteram dados, com proteção contra perda e sem inferência de preset.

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

- Com a Spec 27 real, testar fluxo de criação, leitura e edição, alteração de e-mail mantendo UID e auditoria, atualização de setores/capabilities, desativação, reativação e tratamento de falhas parciais. Usar apenas dados sintéticos e emuladores.
- Confirmar que usuário somente leitor não consegue obter detalhes por chamada direta e que cliente não altera privilégios/auditoria diretamente. Exercitar as Rules e endpoints, não só componentes.
- Criar conta com senha provisória server-side; sem colocá-la em componentes, analytics ou logs; validar primeiro acesso no fluxo existente. Preservar o risco documentado da senha conhecida após habilitação.
- Com duas sessões/dispositivos de teste, alteração de capabilities/setores/e-mail ou desativação bloqueia sessão antiga em Firestore, Storage e Functions conforme garantias demonstradas da Spec 27 e exige novo login; alteração somente cadastral não provoca logout. Não confundir refresh de token com nova autenticação.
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

- [ ] Spec 27 implementada na base e suas garantias críticas demonstradas; contrato real, estado e limitações registrados.
- [ ] Home e barra mostram Usuários para `usuarios_ver` **ou** `usuarios_gerenciar`; sem as duas não mostram nem permitem rota. Primeiro acesso e sessão inválida continuam protegidos.
- [ ] Lista contém nome, cargo e situação; ação de detalhe aparece apenas para gestor e alvo elegível. Somente `usuarios_ver` não abre detalhes nem cria ou altera.
- [ ] Escopo de interseção para resumo e contenção integral para detalhe/gestão funciona sem revelar dados de setores externos, inclusive em alterações e concorrência.
- [ ] Modal acessível apresenta dados permitidos sem senha, permite editar campos aprovados, protege alterações não salvas e revalida acesso/versão no servidor.
- [ ] Criação tem campos obrigatórios, não coleta senha, começa em Personalizado com todos os switches desligados, aplica cópias dos cinco presets e nunca persiste/inferir origem de preset.
- [ ] Painel de switches é legível e acessível; avisos/confirmacões cobrem concessões globais/administrativas e operações relevantes.
- [ ] E-mail editável mantém UID; erros de duplicidade e sincronização parcial são comunicados sem sucesso falso; não há alegação de envio de e-mail.
- [ ] Desativação é lógica, reativação é explícita, autoproteção e último gestor são aplicados no servidor. Não há exclusão física.
- [ ] Operações concluídas são auditadas pela Spec 27; tabela de auditoria não foi introduzida e nenhum segredo aparece em UI/log/analytics.
- [ ] Alterações sensíveis exigem novo login em todos os dispositivos conforme evidência da fundação; alterações apenas cadastrais não causam logout. Falhas parciais e sessão antiga têm comportamento seguro.
- [ ] Padrões de design, `route-fade`, `fade`, `modal-pop`, movimento reduzido, teclado, foco e mobile validados; barra e módulos antigos não regrediram.
- [ ] Testes, builds, lint e regressão aplicáveis executados com evidências; limitações sem teste não são apresentadas como sucesso.
- [ ] Documentação alinhada e produção/Spec posterior tratadas separadamente.

### 14.2 Aceite controlado em produção — separado

Somente após autorização humana específica: confirmar fundação da Spec 27 publicada com segurança e bootstrap/IAM/Rules aprovados; publicar interface em sequência compatível; testar com contas novas e sintéticas autorizadas, sem alterar contas existentes sem autorização; verificar ações, auditoria, sessões em dois dispositivos, e-mail, escopo e rollback. Documentar resultado, ambiente, data e evidências. Não confundir aprovação da spec com autorização de deploy ou aceite de produção.

---

## 15. Stop conditions

Parar, registrar evidência, impacto e pergunta objetiva se:

1. Spec 27 não estiver implementada/validada, seus contratos não existirem ou garantias críticas de autorização, auditoria, sessões, último gestor ou recuperação estiverem incompletas. Não contornar com SDK direto ou confiança em UI.
2. O contrato seguro de listagem resumida, elegibilidade, setores, idempotência, erro parcial ou versão não for suficiente para executar o fluxo; não inventar campo, endpoint ou resposta.
3. For necessário expor detalhes ou setores externos a `usuarios_ver` ou a gestor com abrangência parcial; não substituir proteção por esconder botão.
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
