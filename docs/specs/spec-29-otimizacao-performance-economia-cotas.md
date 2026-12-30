# Spec 29 — Otimização de performance e economia de cotas do Firestore

**Projeto:** Secretaria Musical / Portal Musical — Vue + Firebase  
**Status:** **rascunho para refinamento.** Nenhuma ação desta spec está decidida. Todas as ações são recomendações e aguardam decisão do responsável antes de qualquer implementação.  
**Data:** 30 de dezembro de 2026  
**Base:** análise de leituras do Firestore feita na branch `feature/v0.9.0` (último commit `c416b80`, com alterações locais das Specs 27 e 28 ainda sem commit); Specs 15, 18, 23, 27 e 28.  
**Dependência:** nenhuma obrigatória. A ação 1 depende de novas regras e índices publicados juntos.

> Spec orientada à execução por agente de IA, **depois** do refinamento. Enquanto o status for "rascunho", o agente não implementa nada desta spec. As seções "Pontos para decisão" precisam ser respondidas e as ações escolhidas marcadas como decididas antes do pedido de implementação.

---

## 0. Objetivo

Reduzir leituras do Firestore e o tempo de carregamento das listas sem perder usabilidade: filtros, paginação, busca e retorno do detalhe devem continuar funcionando como hoje para o usuário.

O Firestore cobra cada documento devolvido por uma consulta (e uma leitura por consulta vazia ou por bloco de até 1000 entradas de índice em `count()`). Por isso, o custo de uma tela é aproximadamente o número de documentos que ela busca, não o número que ela exibe.

---

## 1. Diagnóstico atual

| Módulo | Onde | O que faz hoje | Leituras por carregamento |
|---|---|---|---|
| Fila de solicitações | `repositorioSolicitacoes.listarPorSetor`, chamado por `PaginaFilaSolicitacoes.vue` com `status = null` | Busca **todo o histórico** do setor, sem `limit`; filtro e paginação (15 por página) são feitos no cliente por `usarListaSolicitacoes.js` | todas as solicitações do setor, em qualquer status |
| Minhas solicitações | `repositorioSolicitacoes.listarPorSolicitante`, chamado por `PaginaMinhasSolicitacoes.vue` | Busca **todo o histórico** do solicitante, sem `limit`; filtro e paginação no cliente | todas as solicitações do usuário |
| Biblioteca por tipo | `repositorioArquivos.listarArquivos`, via `PaginaBibliotecaTipo.vue` | Duas consultas sem `limit` (setor + globais), recarregadas a cada troca de tipo ou de setor | arquivos do tipo no setor + globais do tipo |
| Biblioteca busca | `biblioteca.buscarBibliotecaPorNome`, via `PaginaBibliotecaBusca.vue` | Lê **todos** os arquivos do setor e todos os globais e filtra o termo no cliente; repete a cada termo | todos os arquivos do setor + todos os globais |
| Busca de usuários | `functions/usuarios/consultas.js` (modo busca) | Lê até `TETO_DE_DOCUMENTOS_NA_BUSCA + 1` (1001) usuários do escopo e filtra no servidor; repete em cada requisição, inclusive troca de página; disparo automático com debounce de 400 ms (`BuscaUsuarios.vue`) | usuários do escopo do gestor (até 1001) por requisição |
| Lista de usuários | `functions/usuarios/consultas.js` (modo lista) | Paginação no servidor (15) com cursor, correta; executa `escopo.count()` em **toda** página | 16 docs + 1 leitura de `count()` por página |
| Retorno do detalhe | Fila, Minhas e Biblioteca recarregam em `onMounted`/`watch` | Voltar do detalhe refaz a consulta completa da lista | igual ao carregamento inicial |
| Edição de arquivo | `repositorioArquivos.obterArquivo` | Consulta `where('__name__', '==', id)` em vez de `getDoc` | 1 (sem ganho de leitura; ganho de clareza e de regras) |
| Auditoria da solicitação | `repositorioSolicitacoes.listarAuditoria` | Lê toda a subcoleção `auditoria`, sem `limit` | todos os eventos da solicitação |
| Cache do SDK | `src/servicos/firebase/index.js` | `getFirestore(app)` sem cache persistente | — |

Pontos já adequados e fora do escopo: a lista de usuários usa cursor no servidor; `obterSolicitacao` usa `getDoc`; o perfil usa um único `onSnapshot` do próprio documento; as consultas das notificações (`functions/notificacoesAdaptadores.js`) já usam `limit`.

Índices relevantes já existentes em `firestore.indexes.json`: `solicitacoes (id_setor, status, data_atualizacao desc)`, `solicitacoes (id_setor, data_atualizacao desc)` e `solicitacoes (id_solicitante, data_solicitacao desc)`. Não existe `solicitacoes (id_solicitante, status, data_solicitacao desc)`.

---

## 2. Critério de ordenação

As ações estão em ordem decrescente de ganho estimado, considerando:

1. **crescimento:** custo que cresce sem limite com o tempo pesa mais que custo limitado;
2. **frequência:** telas abertas por todos os usuários, várias vezes ao dia, pesam mais que telas só de gestores;
3. **leituras evitadas por visita.**

A ordem é uma estimativa sobre o código, sem dados reais de volume. A ação 0 existe para confirmá-la.

---

## 3. Ação 0 — Medir antes de otimizar (pré-requisito recomendado)

**Ganho direto:** nenhum. Serve para confirmar a ordem das ações seguintes e comparar o antes e o depois.

**Ações recomendadas (a decidir):**

- Levantar no console do Firebase (Uso e faturamento → Firestore) as leituras diárias atuais do projeto de produção.
- Levantar volumes reais: solicitações por setor (total e abertas), solicitações por usuário, arquivos por setor e globais, usuários por gestor.
- Opcional: contador de leituras em modo de desenvolvimento (soma de `snap.size` nos repositórios), só no emulador, sem enviar dados.

**Pontos para decisão:**

- Fazer a medição antes ou seguir direto com a ordem abaixo.
- Se o contador em desenvolvimento vale o código extra.

---

## 4. Ação 1 — Fila e Minhas: buscar só o que é exibido

**Ganho estimado:** o maior. O custo hoje cresce com todo o histórico e as duas telas são as mais visitadas do módulo de solicitações. Com a mudança, o custo da visão padrão passa a ser proporcional às solicitações abertas e em andamento, e o histórico só é lido sob demanda.

**Situação:** o filtro padrão de `usarListaSolicitacoes.js` já é `[EM_ABERTO, EM_ANDAMENTO]`, mas a consulta traz também concluídas e canceladas, que o usuário raramente abre.

**Ações recomendadas (a decidir):**

1. Filtrar o status no servidor: `where('status', 'in', statusSelecionados)` na Fila e em Minhas, reconsultando quando o filtro de status mudar.
2. Limitar a consulta: `limit(N)` com botão "Carregar mais" usando cursor `startAfter`, ao menos para concluídas e canceladas.
3. Manter o filtro de tipo e a paginação de 15 no cliente sobre o que já foi carregado, ou levar o tipo também para a consulta.
4. Criar o índice `solicitacoes (id_solicitante, status, data_solicitacao desc)`. O índice da Fila (`id_setor, status, data_atualizacao desc`) já existe.
5. Confirmar que `firestore.rules` aceita as novas consultas (o Firestore rejeita consultas que as regras não conseguem provar seguras) e cobrir com testes de rules.

**Alternativas a comparar:**

| Opção | Leituras | Usabilidade | Complexidade |
|---|---|---|---|
| A. Só filtro de status no servidor | abertas + em andamento por visita | igual à atual | baixa |
| B. A + `limit` e "Carregar mais" no histórico | A, mais N por clique no histórico | paginação muda de "páginas numeradas" para "carregar mais" nos status finais | média |
| C. Paginação completa no servidor com cursor | 15 por página | total de páginas deixa de ser exato sem `count()` | alta |

**Pontos para decisão:**

- Qual opção (A, B ou C).
- Valor de N do `limit` (sugestão inicial: 30).
- Se o tipo também vai para a consulta (exige mais índices compostos).
- Como exibir o total: contagem só do que foi carregado, `count()` separado ou sem total.
- Se a ordenação de Minhas continua por `data_solicitacao` (índice atual) ou passa a `data_atualizacao`, como a ordenação do cliente já faz.

**Validação sugerida:** testes unitários de `usarListaSolicitacoes`, testes de rules para as consultas com `in`, regressão manual dos filtros e da paginação na Fila e em Minhas.

---

## 5. Ação 2 — Biblioteca: cache curto por setor e busca sobre o cache

**Ganho estimado:** alto. A Biblioteca é usada por todos os perfis, e cada troca de tipo e cada termo de busca relê as duas consultas completas. O volume cresce devagar, mas a frequência é alta.

**Ações recomendadas (a decidir):**

1. Cache em memória da lista do setor ativo (setor + globais), com validade curta.
2. A busca por nome e a listagem por tipo filtram o cache em vez de consultar de novo.
3. Invalidar o cache ao criar, editar ou remover arquivo, ao trocar de setor ativo e ao sair da sessão.
4. Botão ou gesto de "atualizar" opcional para forçar a releitura.

**Alternativas a comparar:**

- Cache em memória com validade (sugestão inicial: 5 minutos).
- Cache persistente do SDK (ver ação 6), que não reduz leituras de `getDocs` por si só.
- Índice de busca server-side (campo normalizado ou tokens), mais caro de manter e só vantajoso com bibliotecas grandes.

**Pontos para decisão:**

- Tempo de validade do cache.
- Se a listagem por tipo também usa o cache (lê tudo uma vez) ou mantém consultas por tipo.
- Se a privacidade (`arquivo_privado`) e a troca de capability exigem invalidação adicional.
- Se haverá ação visível de atualizar.

**Validação sugerida:** testes unitários do cache (validade e invalidação), regressão manual de busca, tipo, troca de setor e edição de arquivo.

---

## 6. Ação 3 — Busca de usuários: menos requisições e menos leitura por requisição

**Ganho estimado:** médio. Cada requisição da busca pode ler até 1001 documentos, e hoje há requisição a cada pausa de 400 ms na digitação e a cada troca de página. O uso é restrito a gestores, o que reduz a frequência.

**Ações recomendadas (a decidir):**

1. Mínimo de caracteres para disparar a busca automática (sugestão: 2).
2. Debounce maior (sugestão: 500 ms) e cancelamento da resposta anterior.
3. Na troca de página de uma mesma busca, evitar reler todo o escopo: guardar o resultado filtrado no cliente para o mesmo termo ou paginar sobre o resultado já devolvido.
4. Na lista sem busca, calcular `count()` só na primeira página (parâmetro como `incluir_total`) e reaproveitar o total nas seguintes.

**Alternativas a comparar:**

- Busca por prefixo no Firestore (`>=`/`<=` em campo normalizado), que exige campo novo e índices e só cobre início de nome.
- Manter a busca atual e aplicar só os itens 1, 2 e 4.

**Pontos para decisão:**

- Mínimo de caracteres e tempo de debounce.
- Se a paginação da busca muda (cliente ou servidor) e se o contrato da Spec 27 (§17.9) precisa de revisão.
- Se o total da lista pode ficar desatualizado entre páginas.

**Validação sugerida:** testes de `functions/usuarios/busca.js` e `consultas.js`, `tests/unit/buscaUsuarios.test.js`, testes de integração no emulador (rebuild do contêiner pelo responsável).

---

## 7. Ação 4 — Retorno do detalhe sem recarregar a lista

**Ganho estimado:** médio, e somado ao da ação 1. Abrir uma solicitação e voltar refaz a consulta da lista inteira. Também melhora a percepção de velocidade.

**Ações recomendadas (a decidir):**

1. Guardar a última lista carregada da Fila e de Minhas (com filtros e página) em memória por um tempo curto.
2. Ao voltar do detalhe, exibir a lista guardada e atualizar só o item alterado, ou reconsultar apenas se houve alteração.
3. Invalidar ao criar, editar, cancelar, assumir ou concluir uma solicitação, ao trocar de setor e ao sair da sessão.

**Pontos para decisão:**

- Tempo de validade.
- Se a atualização após uma ação no detalhe é local (patch do item) ou por nova consulta.
- Se o mesmo mecanismo será compartilhado com o cache da Biblioteca (ação 2).

**Validação sugerida:** regressão manual dos fluxos detalhe → voltar, assumir, concluir e cancelar; checar que o status exibido não fica desatualizado.

---

## 8. Ação 5 — Ajustes pontuais de baixo custo

**Ganho estimado:** baixo em leituras; ganho de clareza e de previsibilidade.

**Ações recomendadas (a decidir):**

1. `obterArquivo`: trocar a consulta `where('__name__', '==', id)` por `getDoc(doc(db, 'arquivos', id))`, como já faz `obterSolicitacao`.
2. `listarAuditoria`: aplicar `limit` (sugestão: 50) com opção de ver mais, ou manter sem limite se o volume por solicitação for sempre pequeno.

**Pontos para decisão:**

- Se a regra de leitura de `arquivos` aceita `get` nos mesmos casos em que aceita a consulta atual (checar e testar).
- Se o limite da auditoria é necessário.

---

## 9. Ação 6 — Cache persistente do SDK (avaliar)

**Ganho estimado:** incerto. O cache persistente (`initializeFirestore` com `persistentLocalCache`) acelera reaberturas e uso offline, mas `getDocs` continua consultando o servidor e cobrando as leituras. Só economiza cota combinado com `getDocsFromCache` ou com listeners.

**Riscos:** dados de outro usuário no mesmo dispositivo, invalidação após troca de capability ou setor, comportamento com várias abas e com o modo somente leitura.

**Pontos para decisão:**

- Se vale avaliar agora ou depois das ações 1 a 4.
- Se a limpeza do cache no logout é obrigatória.

---

## 10. Fora do escopo

- Correções de segurança apontadas na revisão de 30 de dezembro de 2026 (spec própria futura).
- Mudanças de layout ou de design system. Qualquer alteração visual (por exemplo, "Carregar mais") segue `design-system/portalmusical/MASTER.md` e os componentes de `src/componentes/`.
- Novas dependências.

---

## 11. Checklist de refinamento

- [ ] Ação 0: medir ou não; volumes reais registrados.
- [ ] Ação 1: opção escolhida (A/B/C), N, total, ordenação de Minhas.
- [ ] Ação 2: validade do cache, uso na listagem por tipo, ação de atualizar.
- [ ] Ação 3: mínimo de caracteres, debounce, paginação da busca, `count()`.
- [ ] Ação 4: validade, patch local ou reconsulta.
- [ ] Ação 5: `getDoc` e limite da auditoria.
- [ ] Ação 6: avaliar agora, depois ou descartar.
- [ ] Ordem final de implementação e divisão em lotes.
- [ ] Status desta spec alterado de "rascunho" para "aprovada para implementação".
