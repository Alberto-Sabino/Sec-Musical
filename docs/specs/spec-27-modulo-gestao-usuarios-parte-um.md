# Spec 27 — Fundação segura para gestão de usuários

**Projeto:** Secretaria Musical / Portal Musical — Vue + Firebase  
**Status:** fundação implementada e validada localmente em 29 de dezembro de 2026 (branch `feature/v0.9.0`, sem commit); **publicada em produção em 2026-12-31** (índices, Rules, Functions e Hosting, com a Spec 28), com smoke por usuário fictício; evidências de produção que o emulador não prova seguem sem registro.  
**Revisão:** 29 de dezembro de 2026, por decisão do responsável: o gestor administra **todo usuário que compartilhe ao menos um setor com ele**, mesmo que o usuário tenha outros setores fora do alcance do gestor. **Os setores de um usuário existente não são editáveis pelo módulo** (alteração manual no Firestore, caso rara). Os setores continuam sendo definidos na criação, e só entre os setores do gestor. O detalhe exibe todos os setores do usuário, com nome. Onde esta spec disser "contenção integral", "escopo integral" ou "alvo parcialmente fora do alcance", vale esta regra.  
**Data:** 25 de novembro de 2026  
**Base:** documento mestre, steering 01–05, Specs 13, 16–17, 19–26, contrato vigente de capabilities e decisões de produto desta discussão.  
**Dependência funcional:** Spec 26 disponível no repositório de execução; sua publicação em produção não é presumida.  
**Entrega seguinte:** Spec 28 — interface de gestão de usuários. Geração de senha e e-mail de boas-vindas serão tratados em spec posterior.

> **Destinatário:** agente de desenvolvimento. Este documento não substitui revisão humana, sobretudo em segurança e recuperação operacional. Aprová-lo para implementação local não autoriza deploy, execução de scripts ou alteração de dados reais. Antes de qualquer mudança, confirme o estado real do repositório e registre evidências.

---

## 0. Objetivo e limites da entrega

Construir, testar e documentar a **fundação server-side segura** para listar, criar, consultar, editar, ativar e desativar usuários, com escopo por setores, auditoria obrigatória, sincronização de claims e invalidação das sessões antigas quando necessário.

Esta spec **não entrega a interface de gestão**. Ela define um contrato estável para a Spec 28, validável por testes de unidade, regras e integração nos emuladores. Não criar telas administrativas provisórias, navegação ou rotinas operacionais escondidas para compensar a ausência de interface.

**Pronto localmente** significa fundação implementada e validada no ambiente aplicável; não significa que o módulo esteja disponível aos usuários. A experiência final dependerá da Spec 28. Produção, operações com dados reais e aceite de produção exigem autorização específica posterior.

### 0.1 Inclui

- Operações server-side autenticadas e autorizadas, com validação, escopo e respostas explícitas.
- Consultas mínimas para a futura lista e para detalhes, com projeções diferentes por capability.
- Criação de conta nova em Authentication, documento em `usuarios/{uid}`, claims e auditoria.
- Atualização dos campos de cadastro permitidos, inclusive e-mail mantendo o UID.
- Mudança de setores/capabilities e ativação/desativação lógica, com proteção de último gestor e concorrência.
- Auditoria imutável em subcoleção do usuário, registro operacional durável de intenções/etapas, idempotência e reconciliação autorizada.
- Invalidação de sessões antigas em Firestore, Storage, Functions e cliente, com barreira fail-closed verificável.
- Revisão da callable existente `syncClaimsFromUsuario` para não contornar os controles desta entrega.
- Regras, testes, seed sintético, runbook, atualização de documentação e plano de publicação/rollback.

### 0.2 Não inclui

- Home/card, item de barra, listagem visual, modal de detalhes, switches, chips, tabela de auditoria ou qualquer outra UI de gestão: **Spec 28**.
- Senha aleatória, envio de boas-vindas ou novo provedor de e-mail: spec posterior.
- Reset de senha por gestor, visualização de senha, exclusão física de usuários ou migração automática de usuários existentes.
- Hierarquia Administração/Regional, novos papéis de autorização, novas capabilities, atribuição implícita de setores ou mudanças nas regras de Solicitações/Biblioteca além da barreira de sessão prevista aqui.
- Deploy, alterações no projeto de produção, operações reais ou recuperação destrutiva sem autorização específica.

---

## 1. Decisões de produto fixas

1. `cargo` é informativo; `capabilities` efetivas e `ids_setor` são os fundamentos da autorização. Capability ausente é `false`.
2. `usuarios_ver` permite somente a lista resumida autorizada. Não dá detalhes, edição, criação, ativação/desativação ou consulta de auditoria.
3. `usuarios_gerenciar` permite a leitura necessária para gerenciar, inclusive a lista resumida, e as operações administrativas definidas nesta spec. Não implica gravar `usuarios_ver = true`.
4. A lista pode incluir o usuário-alvo se houver **pelo menos um setor em comum** entre seus vínculos e os do executor. A resposta para cada linha contém somente identificador necessário à ação, nome, cargo, situação e uma indicação booleana segura de elegibilidade para detalhes. Não incluir e-mail, celular, capabilities, setores fora do alcance ou dados de auditoria.
5. Detalhe e alteração exigem que o alvo **compartilhe ao menos um setor** com o executor (mesma regra da lista). Para criação, os setores propostos devem ser não vazios, válidos, ativos e estar todos contidos nos do executor. Nenhum setor é atribuído implicitamente. **Os setores de um usuário existente não são alteráveis pelo módulo:** `usuariosEditar` recusa `ids_setor` com `validacao`.
6. Um alvo que tenha também vínculos fora do alcance do executor continua gerenciável. O detalhe devolve todos os setores do alvo, com nome (`setores: [{ id_setor, nome }]`), e a lista não expõe setores. A regra fica centralizada em `functions/usuarios/escopo.js` (`compartilhaSetor`) e é usada por lista, detalhe, edição, status, operação e sincronização de claims.
7. Uma conta com `usuarios_gerenciar` pode atribuir qualquer capability oficial, incluindo `usuarios_gerenciar` e `biblioteca_gerenciar_global`, mesmo que isso tenha efeitos globais. Não exigir posse da capability concedida, nem introduzir hierarquia oculta. A Spec 28 deverá avisar e pedir confirmação reforçada para permissões de impacto administrativo/global e para outras ações relevantes.
8. O executor não pode desativar a si mesmo nem remover sua própria `usuarios_gerenciar` pelo módulo. Preservar pelo menos um gestor ativo no sistema. A proteção deve ser transacional e sobreviver à concorrência; não criar uma regra por nome de preset.
9. Exclusão é lógica: `ativo = false`; conservar UID, documento, auditorias e vínculos históricos. Reativar explicitamente é permitido a gestor autorizado, após reconciliação segura. Nenhum código exclui a conta, documento ou subcoleções como efeito dessas ações.
10. Campos informados na criação são obrigatórios: `nome_completo`, `email`, `celular`, `comum_congregacao`, `cargo` e ao menos um setor. As capabilities devem formar um mapa explícito e válido das chaves oficiais, podendo estar todas desligadas. Campos de sistema (`uid`, timestamps, estado e claims) são gerados pelo servidor. Validar tipos, tamanho razoável, formato e normalização de e-mail sem impor regras inventadas de negócio; documentar validações concretas e coerentes com o contrato vigente.
11. Senha inicial desta entrega: `senha123`, decisão temporária aprovada. Não recebê-la do cliente, nem retorná-la em respostas, logs ou auditoria. `primeiro_acesso = true` até a troca obrigatória. O risco da senha pública depois de habilitada é aceito para esta etapa, deve estar destacado no runbook e não é mitigado pelo estado inicialmente desabilitado. Não inventar envio de senha ou e-mail.
12. Presets são apenas conveniência de preenchimento na futura criação. A fundação recebe e valida o **mapa efetivo**; não persiste nome, origem ou vínculo do preset e não infere preset em usuários existentes. O painel da Spec 28 começa em `Personalizado`, com todos os switches desligados; selecionar um preset copia seu mapa; alterar qualquer switch passa visualmente para `Personalizado`.
13. Alteração de `capabilities`, `ids_setor`, `ativo` ou `email` exige invalidar a sessão anterior em **todos os dispositivos** e exigir nova autenticação. Alteração apenas de nome, celular, comum congregação ou cargo não exige logout; essas alterações não devem causar logout incidental.
14. O e-mail é editável, mas preserva o UID. Para um e-mail diferente: validar unicidade em Authentication, atualizar Authentication e Firestore com tratamento de falhas, registrar a mudança e manter `emailVerified = false`; não marcar um endereço novo como verificado. Não enviar e-mail automático nesta entrega.
15. A auditoria pode futuramente ser exibida para `usuarios_gerenciar` na Spec 28 ou posterior, mas não é visível a `usuarios_ver`. Nenhuma interface de histórico é entregue nesta spec.

---

## 2. Levantamento obrigatório — Lote 0

1. Ler `README.md`, `docs/README-docs.md`, documento mestre, steering 01–05, estado vivo, Specs 13, 16–17, 19–26, guias de claims/publicação/setup e os testes existentes. Respeitar a precedência documentada no projeto; se as fontes ativas conflitarem, **parar e registrar o conflito**.
2. Registrar commit, branch, `git status`, arquivos sem commit, runtime e versões, projeto/alvo e evidência de que os comandos usam emuladores. Não sobrescrever alterações preexistentes. O snapshot discutido citava base `2142f43` e Spec 26 no working tree: isso não prova o estado atual.
3. Usar Graphify/Repomix disponíveis apenas como mapa; confirmar conclusões nos arquivos reais. Inspecionar `functions/index.js`, `functions/claims.js`, rules, enums, `usarSessao`, autenticação, FCM, guards, testes e seed.
4. Verificar a Spec 26 real: enum e presets, autorização por capabilities, setor ativo, primeiro acesso, status da publicação e os novos testes. Não exigir que a Spec 26 esteja publicada para implementar e validar localmente; para produção, montar uma sequência compatível com a base efetivamente publicada.
5. Mapear todos os acessos a Firestore, Storage e Functions; confirmar se há URLs de download com token ou outros caminhos que bypassam Rules. Se existir caminho capaz de entregar objetos a uma sessão revogada, documentar seu alcance e parar até definir correção segura; não fingir que apenas ajustar Rules o invalida.
6. Baseline: executar os comandos não destrutivos viáveis para unitários, regras, lint sem `--fix`, build e testes locais; registrar sucessos, falhas preexistentes e indisponibilidades. Não usar `npm run lint` se executar `--fix` no repositório real sem autorização/controle; conferir primeiro o script.
7. Inspecionar a callable `syncClaimsFromUsuario`. No snapshot ela autoriza certas capabilities de gestão da Biblioteca a sincronizar qualquer UID e usa claims do token. Não assumir que isso continua assim: confirmar o código e mapear todos os chamadores antes de alterar a política.
8. Inspecionar o ciclo de Auth/FCM e a troca obrigatória de senha. O snapshot de `usarSessao` observa `onIdTokenChanged`, mas não comprova detecção imediata de alterações do próprio documento. Não declarar logout remoto baseado apenas nesse observador.
9. Apresentar plano por lote, arquivos afetados e estratégia de integração/regras/recuperação. Em conflito de domínio, dependência externa, mudança não aprovada ou impossibilidade de comprovar segurança, aplicar §13.

---

## 3. Arquitetura e fronteiras de confiança

- Manter Vue + Firebase, sem servidor tradicional novo. Usar Functions/Admin SDK para operações privilegiadas necessárias; Admin SDK ignora Security Rules, portanto a autorização server-side é obrigatória em **cada** endpoint.
- O frontend nunca cria ou edita contas de terceiros, privilégios, setores, claims, auditoria ou estado de sessões diretamente. Preservar exclusivamente as exceções atuais do próprio usuário para primeiro acesso e FCM, com as proteções pertinentes de sessão; não abrir acesso amplo à coleção `usuarios`.
- Toda operação administrativa verifica autenticação, validade da sessão, documento atual do executor, `ativo`, capability exigida e setores atuais. Não autorizar apenas por `request.auth.token.caps`, por nome do preset, por cargo, pelo cliente ou por condição no botão. Revalidar imediatamente antes do efeito de escrita dentro da transação ou do protocolo que proteja concorrência; não confiar apenas em checagem anterior.
- Definir contratos mínimos e versionáveis das operações: lista resumida, detalhe, criar, editar, ativar/desativar e consulta futura de auditoria quando exposta. Pode haver funções separadas ou contratos internos coesos; não criar framework genérico. Documentar nomes, entrada, saída, códigos de erro e compatibilidade para a Spec 28.
- A lista usa projeção server-side, independentemente da forma de consulta. Não conceder leitura integral direta dos documentos `usuarios` a `usuarios_ver`: Firestore Rules não ocultam campos de um documento lido. O resultado contém apenas campos permitidos em §1.4. IDs, erros, cursores e totais não podem revelar detalhes ou a existência de usuários fora do alcance.
- Consultas devem ser limitadas e paginadas de forma determinística, deduplicando usuários presentes em mais de um setor e sem resultados indevidos após mudanças de autorização. Definir ordenação, cursor e limites, testar conjuntos multissetor e mudanças entre páginas. Não carregar a coleção inteira irrestritamente nem aplicar apenas um filtro no navegador. Caso uma busca ou paginação segura não seja viável na infraestrutura atual, parar para decisão; não inventar mecanismo externo.
- Preservar as regras de negócio existentes e a capacidade do usuário de ler seu próprio cadastro e concluir primeiro acesso/FCM segundo o contrato vigente, desde que a sessão seja válida. Rever o impacto de todos os listeners e consumidores antes de endurecer rules.
- Não confiar na fronteira de chamada callable como verificação completa de revogação: implementar e testar verificação adequada para token/sessão, incluindo como obter e validar o ID token confiável sem aceitar UID/token arbitrário no payload. Validar token revogado e documento atual do executor.

### 3.1 Callable de sincronização existente — correção obrigatória

Se confirmado o comportamento do snapshot, `syncClaimsFromUsuario` não pode continuar permitindo a um administrador da Biblioteca sincronizar qualquer UID fora do escopo, pois seria um caminho paralelo ao novo protocolo. Inventariar usos e substituí-la, restringi-la ou internalizar sua lógica, preservando só o uso legítimo explicitamente documentado. Chamadas remanescentes devem exigir `usuarios_gerenciar`, alvo integralmente autorizado e verificação de sessão atual, ou seguir procedimento operacional server-side separado e autorizado. Não permitir que qualquer callable regenere claims por fora do bloqueio/estado pendente, reabilite sessão antiga ou evite auditoria. Não manter alias público permissivo por compatibilidade. Testar não regressão e reportar quebra operacional/necessidade de deploy.

---

## 4. Contrato de dados e auditoria

### 4.1 Usuário

Reusar `usuarios/{uid}` e campos oficiais existentes. Sem gravar cargo como autorização, rótulo de preset ou senha. É permitida nesta spec a **adição mínima de metadados de segurança e estado operacional**, estritamente necessária para versão/barreira de sessão, operações pendentes e controle concorrente. Antes de codar, especificar nomes, tipos, valores padrão, permissões, migração, rollback e retenção nos documentos de contrato. Não inferir que registros legados já possuem esses campos.

O conjunto de capabilities aceito deve conter exatamente as chaves oficiais com booleanos; rejeitar chaves desconhecidas e tipos inválidos. Capability futura não entra automaticamente em qualquer preset. O sistema deve verificar paridade entre o enum de frontend e o espelho do pacote `functions/`; o deploy isolado de `functions/` não deve importar diretamente de `src/` sem uma estratégia de empacotamento comprovada. Evitar duplicação manual não testada.

### 4.2 Auditoria de usuários

Usar `usuarios/{uid}/auditoria/{idEvento}` para eventos administrativos append-only. Registrar, no mínimo:

- `id_operacao` estável, tipo/ação, fase/resultado, horários confiáveis do servidor e versão de esquema;
- UID do executor, UID do alvo e setor(es) pertinentes já autorizados;
- alterações efetivas com valores anteriores e novos para cadastro, e-mail, estado, setores e capabilities; para criação, estado inicial não secreto;
- registro de etapas como intenção, êxito, falha, estado incerto, reconciliação e recuperação, quando aplicável; códigos sanitizados, sem mensagens técnicas ou dados sensíveis desnecessários;
- dados suficientes para correlacionar reexecuções sem duplicar eventos que se apresentam como operações distintas.

Nunca incluir senha inicial, senha de qualquer usuário, hashes de senha, tokens, credenciais, FIDs, chaves, payload bruto ou dados não necessários. Minimizar logs; dados pessoais necessários pertencem à auditoria protegida, não aos logs gerais. Estabelecer retenção e backup como decisões operacionais, sem inventar descarte automático.

Cliente não cria, altera ou remove auditoria. Leitura por `usuarios_ver` é negada; leitura administrativa futura exige `usuarios_gerenciar` e setor em comum atual, ou um procedimento operacional explicitamente autorizado. Ninguém ganha auditoria global por cargo.

### 4.3 Compromisso de auditoria e estado operacional

- Para mudanças puramente Firestore, gravar efeito do cadastro, controle de gestor/sessão e evento correspondente na **mesma transação**, com revalidação de escopo e concorrência.
- Para operações que atravessam Authentication e Firestore não existe transação atômica única. Antes do primeiro efeito externo, gravar intenção durável e identificador idempotente; após cada efeito gravar fase/resultado verificável e, ao finalizar, registrar evento final. Efeito não auditado não é aceitável; falha de gravação/resultado ambíguo mantém operação como pendente e impede sucesso. Um processo pode falhar depois de efeito externo e antes do registro seguinte: nesses casos a intenção existente deve permitir detecção e reconciliação, sem alegar atomicidade impossível.
- Controle de operação pode exigir coleção técnica restrita ou metadados adicionais, inclusive registro anterior ao UID em criação. Especificar caminho, acesso, privacidade, máquina de estados, limite de retry e retenção antes de implementar; tratar como alteração de contrato autorizada apenas no mínimo necessário por esta spec.
- Não repetir efeitos cegamente, não apagar automaticamente conta ou recurso cujo pertencimento não esteja comprovado, não reparar automaticamente em produção e não anunciar sucesso parcial. Estado pendente deve ter inspeção e recuperação separadas, explícitas, idempotentes e autorizadas.
- Auditoria/controle não é prova contra administradores de infraestrutura privilegiados. Não prometer imutabilidade absoluta contra Admin SDK/operadores ou disponibilidade garantida em pane total; documentar controles, limites e mecanismos de recuperação.

---

## 5. Concorrência, autorização por setor e último gestor

### 5.1 Política pura centralizada

Definir helper(s) puros e testáveis com nomes claros para:

- usuário presente na lista: interseção não vazia;
- usuário elegível para detalhes/gestão: todos os vínculos antigos do alvo contidos nos vínculos do executor;
- setores novos: lista não vazia, sem repetição, existentes/ativos e todos contidos nos vínculos do executor;
- negação segura para arrays ausentes, vazios, inválidos ou malformados. Não mostrar dados além da lista reduzida em falhas.

Validação de setores ativos para criação/novos vínculos ocorre no servidor. Setores atuais que ficaram inativos devem ser tratados sem apagar vínculos silenciosamente: definir e documentar operação segura de manutenção que não permita fugir do escopo. Caso não seja possível sem decidir política de produto, parar.

Em mudanças com etapa externa, impedir que atualização concorrente de setores/capabilities do alvo ou do executor invalide a autorização após a checagem. Revalidar com versões/precondições e bloqueio durável de operação ou mecanismo equivalente; não confiar em leitura inicial. O protocolo deve descrever o ponto de linearização, corridas e recuperação.

### 5.2 Último gestor

Definição: usuário operacional `ativo == true` e `capabilities.usuarios_gerenciar == true`; a proteção não depende do preset. Além de bloquear a auto-desativação e auto-remoção, não permitir qualquer operação concluída que reduza a zero os gestores ativos.

Propor mecanismo transacional serializado e verificável — por exemplo, documento de governança com contagem protegida e atualizações no mesmo commit — que trate criação, ativação, desativação e alterações de capability, bem como operações pendentes e falhas. O contrato concreto deve definir bootstrap e reconciliação auditáveis, inicialização com dados existentes, bloqueio de escritas fora do protocolo, consistência com Authentication e contenção concorrente. Uma consulta seguida de escrita separada ou um contador sem inicialização/reconciliação não satisfaz o requisito.

**Barreira de implantação:** não ativar política em produção até validar inventário completo dos gestores existentes, inicialização idempotente, integridade do controle e plano de recuperação, com autorização humana. Se não for possível assegurar o invariante com o fluxo de mudanças existentes e externos, parar. Nunca modificar ou desativar gestores reais durante testes.

---

## 6. Operações e falhas

### 6.1 Criar usuário

1. Exigir executor ativo, sessão atual e `usuarios_gerenciar`; validar dados, lista de setores contida nos do executor (só na criação) e mapa de capabilities.
2. Consultar e-mail no Authentication; qualquer erro diferente de usuário inexistente bloqueia. Se e-mail já existir, recusar sem editar, associar, substituir claims ou apagar a conta. `email-already-exists` na corrida também é recusa sem mutação da conta concorrente.
3. Persistir intenção auditável antes de efeito externo. Criar conta **desabilitada**, com senha fixa server-side, e-mail não verificado e UID exclusivo. Não usar cliente nem receber senha por rede.
4. Criar o documento pelo UID com precondição de inexistência; `ativo`/estado operacional e primeiro acesso coerentes, campos validados e cópia independente do mapa. Persistir auditoria e controle de último gestor conforme o protocolo aprovado.
5. Gerar `ativo`, `ids_setor`, `caps` a partir do documento efetivo usando a lógica única/espelhada já existente; verificar limites de claims, documento e conta Authentication. Verificar todos os dados contratuais relevantes, UID/e-mail, ausência de estado pendente inconsistente e conta ainda desabilitada antes de habilitar.
6. Habilitar apenas após as barreiras e verificações. Confirmar estado final e registrar êxito. A resposta nunca inclui senha/claims além do necessário para a interface.
7. Timeout na criação pode ter criado ou não a conta; conta encontrada pelo mesmo e-mail pode pertencer a outra execução. Não atribuir origem, UID ou estado sem prova. Não editar, habilitar ou apagar conta ambígua. Registrar incerteza e orientar conferência e recuperação autorizada.
8. Falha após UID conhecido: preservar UID, etapa, estado confirmado ou desconhecido e intenção. Nunca afirmar que está desabilitada se uma habilitação pode ter sido aplicada sem resposta. Se auditoria final falhar, não declarar sucesso; recuperar por procedimento separado.

### 6.2 Editar cadastro e e-mail

- Editáveis: `nome_completo`, `email`, `celular`, `comum_congregacao`, `cargo`, `ids_setor`, `capabilities` e `ativo` apenas por operação explícita de ativação/desativação. UID, criação, auditoria, senha e primeiro acesso não são campos editáveis pelo gestor.
- Enviar apenas alterações permitidas; rejeitar payload com campos extras. Documento deve conservar campos e subcoleções fora do escopo. Preservar registros existentes mesmo se campos que hoje eram opcionais estiverem vazios; edição deve aplicar validação acordada sem migração silenciosa. Se isso impossibilitar manutenção segura, parar.
- E-mail: normalizar e validar, recusar duplicado em outra conta, atualizar no Authentication preservando UID e marcar novo e-mail não verificado, atualizar Firestore, auditoria e sessão conforme protocolo. A unicidade do Auth é autoridade; tratar corrida no update. Mesmo e-mail normalizado não dispara alteração de sessão desnecessária.
- Authentication e Firestore não compartilham transação: escolher ordem com barreira fail-closed antes de efeitos, persistir fases, testar cada falha e erro ambíguo, confirmar estado lido de ambos, e só declarar sucesso quando coincidirem e auditoria/claims/sessão estiverem consistentes. Se ficar divergente, manter bloqueio operacional e expor status de recuperação; não orientar login com e-mail duvidoso.
- Caso um usuário altere apenas dados sem impacto na sessão, usar transação Firestore/auditoria e não revogar credenciais. Atualizar `displayName` no Authentication somente se o contrato vigente realmente exigir; se atualizado, sujeitar ao mesmo protocolo e não transformar o caso em logout obrigatório por acidente.

### 6.3 Alterar capabilities e setores

Aplicar validação de escopo antigo e novo, capabilities oficiais, proteção de auto-remoção e último gestor. Ativar barreira de sessão antes de qualquer alteração que possa deixar token antigo com acesso maior, atualizar documento e auditoria, sincronizar claims com a versão efetiva, revogar refresh tokens, verificar e finalizar apenas no estado seguro. A ordem concreta deve impedir acesso de sessões antigas em todas as fases e tratamento de falhas. A confirmação de atribuição de permissões administrativas/globais será responsabilidade visual da Spec 28, mas a validação e auditoria são responsabilidade desta spec.

### 6.4 Desativar e reativar

- Desativar é ação confirmada com `ativo = false` no Firestore, desabilitação em Authentication, claims e barreira/revogação de sessão; não apagar nada. Impedir auto-desativação e último gestor. Antes de sucesso, confirmar estado consistente e registrar auditoria. Falha em qualquer etapa mantém acesso bloqueado de forma verificável e operação pendente.
- Reativar é ação explícita, com validação completa do alvo, setor, estado e contador de gestores; gerar claims corretas e habilitar Auth somente após consistência. Exigir login novamente, sem resetar senha ou `primeiro_acesso` automaticamente. Não reativar silenciosamente em reconciliação.
- Falhas externas, timeouts e estados concorrentes são testados; nunca tratar erro desconhecido como sucesso ou como garantia de que nada mudou.

---

## 7. Sessões e revogação — requisito de segurança crítico

A emissão de novas claims ou a revogação de refresh tokens **não invalida por si só um ID token previamente emitido em todas as Rules**. O armazenamento atual usa claims do token; não presumir que desabilitar o cliente ou chamar `signOut()` no dispositivo do gestor desconecte os dispositivos do alvo.

### 7.1 Invariante

Após a **efetivação da barreira de segurança** de uma alteração sensível, nenhum token de sessão anterior pode realizar leituras/escritas protegidas em Firestore ou Storage nem invocar operações privilegiadas, mesmo usando SDK/REST diretamente, outra aba ou dispositivo. A operação só retorna sucesso após: barreira confirmada, atualização de dados/claims conforme estado, revogação de refresh tokens, auditoria e verificação de que uma nova autenticação recebe contexto coerente. Durante operação pendente ou falha, negar acesso conforme risco e reportar estado; não liberar token anterior por tentativa de compensação.

Uma requisição ou download já autorizado antes da barreira não pode ser retroativamente desfeito; documentar essa limitação, sem prometer cancelamento de bytes já entregues. A desconexão visual de uma aba offline não é instantânea, mas qualquer próxima operação protegida deve falhar até reautenticação. Não inventar limite temporal sem medições.

### 7.2 Estratégia a validar

Projetar barreira confiável de sessão atual compartilhada entre Firestore, Storage e Functions, implementada no servidor e não editável pelo cliente. Avaliar versão de segurança/época de autenticação ou mecanismo equivalente, não apenas expiração do token. Definir claramente origem, relógio, precisão e comparação, inicialização para usuários existentes, reautenticação no mesmo segundo, claims ausentes/atrasadas, concorrência, fail-closed, indisponibilidade da dependência e recuperação. Não comparar apenas `iat` se uma renovação silenciosa puder contornar a obrigação de novo login; provar que a comparação exige **nova autenticação**, por exemplo considerando `auth_time` com semântica adequada.

Cloud Storage Rules podem consultar Firestore na base `(default)` usando funções específicas, sujeitas a permissões, limites de leituras, custo e implantação. Esta é uma opção técnica a avaliar, não autorização para configurar IAM/serviços em produção agora. O snapshot usava somente claims no Storage: adicionar verificação de sessão é uma mudança explícita aprovada por esta spec, desde que preserve as regras de domínio e passe testes e validação operacional. Se a opção exigir configuração adicional, compatibilidade não comprovada, custo inesperado ou impossibilidade de teste, parar e pedir decisão; não substituir silenciosamente por atraso de uma hora.

Não exigir que a Spec 28 exista para cumprir a proteção: a Spec 27 pode ajustar `usarSessao` e infraestrutura mínima para detectar sessão obsoleta, limpar estado, impedir loops, encerrar Auth/FCM e redirecionar para login com mensagem clara. O bloqueio server-side é a barreira; a UI de logout é complemento. Preservar limpeza de FID sem ampliar leitura/escrita de FCM.

### 7.3 Compatibilidade e bootstrap

Planejar antes de publicação como lidar com documentos/claims antigos e primeira implantação: não aceitar permanentemente ausência de metadado como sessão válida sem justificativa; tampouco bloquear todos os usuários reais de surpresa. Definir pré-condições, ordem reversível de regras/Functions/cliente, inicialização auditável e segura, custo e procedimento de contingência. **Não executar em produção**. Se não for possível desenhar e testar migração sem janela insegura ou bloqueio irreparável, parar.

---

## 8. Segurança das Rules, dados e infraestrutura

1. Preservar leitura do próprio `usuarios/{uid}`, exceção de conclusão de primeiro acesso e FCM com escopo próprio, agora sujeitas à política de sessão aplicável. Criar testes negativos para tentativa de mudar capabilities, setor, status, metadados de sessão e auditoria pelo cliente.
2. Acesso a dados administrativos e auditoria não pode ser ampliado por regras de match sobrepostas, queries que retornem documentos completos, SDK direto ou chamadas antigas. Validar usuário ativo e escopo em cada caso.
3. Proteger a barreira de sessão e documentos de governança/operações de leitura/escrita indevida pelo cliente. Necessidades do frontend para detectar mudança devem receber apenas dados mínimos próprios; nunca expor conteúdos de operações de outros usuários.
4. Manter domínios de Biblioteca e Solicitações, inclusive acesso ao anexo final somente pelo solicitante e seus vínculos de negócio; adicionar somente as verificações necessárias à sessão. Testar acessos em Library e final attachment com sessão nova e antiga.
5. Tratar custos e limites de leituras de Rules, limites de claims e regras de indexação; documentar índices e configuração no repositório. Não habilitar serviços, conceder papéis IAM ou alterar dependências sem aprovação. A necessidade de autorização para a integração Storage–Firestore deve aparecer no plano de publicação.
6. Nunca confiar em claims obsoletas como fonte exclusiva para ações administrativas. Server-side valida o executor atual no Firestore e revogação/sessão. Alteração concorrente da própria autorização deve invalidar a operação de forma segura.
7. Preservar APIs existentes e fluxos de notificações; inspecionar queries e listeners. Se for necessário mudar funções publicadas ou regras mais amplas que o previsto, registrar diff e consequências para a revisão humana.

---

## 9. Contrato reservado para a Spec 28

Esta seção define integração futura; não é autorização para construir UI agora.

- Exibir o módulo na home e barra inferior se `usuarios_ver || usuarios_gerenciar`.
- Tabela: nome, cargo, situação e coluna de ação. Quem tem só `usuarios_ver` não recebe detalhe nem botão; o gestor vê a ação em toda linha da lista, pois a lista só traz usuários com setor em comum.
- Modal de detalhes para gestor: informações permitidas exceto senha; edição dos campos autorizados; ação de desativar/reativar com confirmação; preservar UID e auditoria.
- Criação: campos obrigatórios; sem campo de senha; todos os switches desligados, chip `Personalizado` selecionada. Chips de presets copiam a matriz; qualquer alteração posterior passa a `Personalizado`, sem inferência na edição e sem persistência do nome do preset.
- Capabilities: painel espaçoso, agrupado e legível, switches com rótulos claros e estado acessível; avisos e confirmação para ações e capacidades de impacto global/administrativo. Não confiar na UI para autorização.
- Reutilizar design system, componentes e tokens; mobile-first, foco, navegação por teclado, modal acessível, bloqueio/retorno de foco, tratamento de formulário sujo, feedback de carregamento/erro/êxito, confirmação destrutiva e suporte `prefers-reduced-motion`. Respeitar `route-fade`, backdrop `fade` e `modal-pop` existentes sem reinventar motion.
- API deve permitir a interface exibir erro de escopo, conflito, pendência de reconciliação e sucesso com clareza sem revelar dados fora do alcance. Tabela de auditoria não é parte desta spec nem obrigatória na Spec 28.

---

## 10. Plano de implementação por lotes

### Lote 0 — Levantamento

Executar §2, registrar baseline, dependências, mapas, riscos e proposta de contrato. Critério de saída: nenhuma hipótese de segurança não resolvida e teste viável para o próximo lote.

### Lote 1 — Política e modelo

Implementar funções puras de autorização/escopo/validação e documentação de contratos; desenhar modelo de auditoria, operação idempotente e controle do último gestor. Testar independente de SDK. Critério de saída: matriz de cenários e esquemas definidos, sem habilitar acesso direto indevido.

### Lote 2 — Barreira de sessão e rules

Implementar e testar a proteção de sessão em Firestore, Storage e Functions e a adaptação mínima de sessão do cliente, incluindo plano de bootstrap e regressão FCM/primeiro acesso. Critério de saída: sessão antiga negada mesmo por chamada direta; sem alegar garantia para operações já autorizadas antes da barreira.

### Lote 3 — Operações e auditoria

Implementar listagem mínima, detalhe, criação, edição, ativação/desativação, controle concorrente de último gestor, auditoria e estados de falha, com portas/adaptadores testáveis. Restringir a callable antiga. Critério de saída: nenhum efeito privilegiado sem autorização e nenhuma operação concluída sem auditoria e consistência.

### Lote 4 — Integração, recuperação e documentação

Executar testes com emuladores e falhas injetadas; construir runbook de reconciliação e plano de implantação/rollback. Atualizar docs e registrar o que passou, não passou e não foi executado. Critério de saída: todos os critérios de aceite de §12 aplicáveis ao ambiente local comprovados; pendências de produção separadas.

Para cada lote: listar arquivos, registrar objetivo, implementar apenas o escopo, testar, reportar evidências e avançar somente com critério de saída satisfeito. Não usar testes reais para contornar indisponibilidade do emulador.

---

## 11. Testes obrigatórios

### 11.1 Política, validação e enum

- `usuarios_ver`, `usuarios_gerenciar`, ambas, nenhuma, desativado, sessão revogada, capability ausente/malformada e executor inexistente.
- Escopo por interseção: alvo A, A+B, B, arrays vazios/malformados, executor A e A+B; listagem mínima sem dados de B; detalhe, edição e status de A+B permitidos a executor A, e negados a quem não compartilha setor.
- Criação com setor novo fora do alcance; edição com `ids_setor` recusada; usuário sem setor; duplicações; setor inexistente/inativo; revalidação concorrente.
- Mapa completo, todos `false`, chaves desconhecidas, tipo inválido, paridade frontend/Functions e cópias de preset sem persistência ou inferência.
- Auto-desativação e auto-remoção, último gestor, dois gestores simultaneamente tentando desativar/remover um ao outro, criação/reativação concorrente e bootstrap/reconciliação do controle. Simular conflitos repetidos de transação.

### 11.2 Operações de Authentication/Firestore e auditoria

- Criação com conta desabilitada, primeiro acesso, claims e auditoria; e-mail existente, corrida de criação, timeout antes/depois do efeito e resposta perdida; garantir que conta concorrente não seja modificada ou apagada.
- Falha antes e depois de cada efeito e de cada gravação de fase: documento, claims, verificação, habilitação, confirmação, auditoria; retry com mesma chave e outra chave; resultado ambíguo e reconciliação autorizada. Verificar que nunca se retorna sucesso incompleto.
- Editar e-mail com UID preservado, normalização, duplicado, verificação redefinida, erro de Auth, erro de Firestore, resposta perdida, divergência detectável, bloqueio e recuperação.
- Edição de dados sem impacto no acesso não revoga sessão; mudanças sensíveis, desativação e reativação passam pelo protocolo. Garantir que eventos append-only não incluam segredo e não possam ser criados/alterados/removidos pelo cliente.
- Conflitos por alterações concorrentes do alvo e do executor; autorização é revalidada; retries de transação não repetem efeitos externos.
- Auditoria contém estados antes/depois reais, executor, alvo, data, ID e resultado; falha de gravação impede conclusão; intenção sobrevive a parada entre efeito externo e registro final.

### 11.3 Anti-bypass de rules e sessões

- Tentar listar documentos completos `usuarios` por Firestore direto como `usuarios_ver`; obter detalhe por ID, alterar privilégios, flags, setores, estado de sessão e auditoria; tudo negado exceto exceções oficiais do próprio usuário.
- Tentar acessar por UID, setor e cursor fabricados, recurso fora de escopo, tokens expirados/revogados/claims antigas; negar respostas e mensagens que revelem dados fora do alcance.
- Confirmar callable legada não permite sincronização por gestor de Biblioteca sem `usuarios_gerenciar`, nem alvo fora do escopo, nem atualizar claims em operação pendente de forma a contornar barreira.
- Com sessão antiga, testar leitura/escrita Firestore e Storage, arquivo público e privado, objetos globais/setoriais e anexo final, operações de Functions, após cada alteração sensível; incluindo ID token ainda não expirado e cliente modificado. Uma nova autenticação autorizada funciona; simples refresh não substitui login novo.
- Várias abas/dispositivos, acesso offline e retorno online, token emitido no mesmo segundo, operações simultâneas, dados/claims/estado ausentes, dependência indisponível, tempo de validação e fallback fechado. Confirmar que não haja loop nem estado de sessão enganoso.
- Regressão: login/logout, primeiro acesso, FCM, sessão, setor ativo, Biblioteca e Solicitações atuais; anexo final só pelo solicitante, regras de transição/responsabilidade e claims sem expansão indevida. Validar Storage Rules com acesso ao Firestore no emulador; não presumir equivalência com produção quando o emulador não suportar o caminho.

### 11.4 Qualidade e execução

- Unitários, testes Firestore/Storage Rules, testes de Functions e integração Auth/Firestore/Functions em emuladores, incluindo injeção determinística de erros/timeout. Testes de unidade com mocks não substituem teste de integração real no emulador.
- `npm run test:unit`, comando de regras documentado e extensões necessárias; `npx eslint .` sem `--fix`, verificação de formatação dos arquivos alterados, `npm run build` e `npm run build:prod`, conforme scripts reais. Registrar contagens e divergências preexistentes sem mascarar falhas.
- Se o emulador não reproduzir revogação, interoperabilidade ou IAM relevantes, registrar explicitamente a limitação e validar o máximo possível com testes controlados; **não marcar aceito o requisito de segurança que ficou sem evidência**. Planejar teste controlado real apenas mediante autorização.

---

## 12. Critérios de aceite

### 12.1 Fundação local

- [x] Baseline, diferenças e arquivos impactados registrados; Spec 26 presente e contrato conferido no código real.
- [x] Escopo por interseção de setores aplicado no servidor para lista, detalhe e gestão, com dados mínimos; setores imutáveis na edição (revisão de 29/12/2026).
- [x] `usuarios_ver` não acessa detalhes, auditoria ou escrita; `usuarios_gerenciar` tem as leituras necessárias e pode executar apenas operações do escopo.
- [x] Criação faz conta desabilitada, valida campos/setores/capabilities, recusa e-mail existente, audita, sincroniza claims, verifica e habilita com falha fechada; senha não sai do servidor e primeiro acesso é obrigatório.
- [x] Edição de e-mail atualiza Auth/Firestore com mesmo UID, não verifica endereço automaticamente, evita duplicatas e trata divergências com operação recuperável.
- [x] Alteração de status é lógica; não há exclusão física nem alteração de senha pelo gestor.
- [x] Auto-desativação/auto-remoção e perda do último gestor são bloqueadas de forma concorrente e com bootstrap/reconciliação demonstrados. *(transações do Firestore; teste de duas desativações simultâneas e bootstrap com relato de divergência; a reconciliação não corrige sozinha)*
- [x] Cada mudança concluída tem auditoria adequada e íntegra; falhas entre serviços são identificadas como pendentes e recuperáveis, sem prometer atomicidade entre Auth e Firestore.
- [x] Alterações de acesso/e-mail invalidam sessões antigas em Firestore, Storage e Functions; nova autenticação funciona; alterações apenas cadastrais não provocam logout. *(provado no emulador; ver §18 para o que fica sem evidência até produção)*
- [x] Sync antiga e quaisquer outros caminhos privilegiados não contornam escopo, auditoria, sessão ou estado pendente.
- [x] Testes e regressões de §11 passam; limitações anotadas não são apresentadas como testes aprovados. *(exceto a regressão manual no navegador, §18)*
- [x] Contratos para Spec 28, runbook, ameaças, bootstrap, recuperação, deploy e rollback estão documentados; não existe UI provisória de gestão.
- [x] Nenhum deploy ou alteração de dados reais ocorreu sem autorização específica; nenhuma dependência nova sem aprovação.

### 12.2 Produção — etapa separada

Aceite de produção exige autorização humana específica, inventário e bootstrap aprovados, sequência de implantação e rollback revisados, verificações da integração Storage–Firestore e seus custos/permissões, testes controlados com contas sintéticas/novas autorizadas e evidência dos fluxos que o emulador não consegue demonstrar. A publicação da Spec 27 não significa que a UI da Spec 28 esteja entregue. Não declarar produção validada com base em teste local.

---

## 13. Stop conditions — parar e pedir decisão humana

Parar antes de prosseguir se ocorrer qualquer situação abaixo; relatar evidência, impacto, opções e pergunta concreta:

1. Documentação ativa ou código real conflitam com as decisões desta spec, a matriz da Spec 26 ou o domínio existente.
2. Não for possível garantir, com evidência, isolamento por setores, anti-bypass, auditoria rastreável, recuperação de falhas ou o invariante de pelo menos um gestor ativo sob concorrência.
3. Não for possível bloquear sessão antiga em Firestore **e** Storage **e** Functions, ou ocorrer caminho de download que burle as Rules e não tenha correção aprovada. Não reduzir a garantia para expiração eventual nem substituir por aviso no frontend.
4. A barreira necessitar de infraestrutura, serviço, IAM, biblioteca, custo, migração, coleta de dados ou mecanismo fora do explicitamente aprovado; autorização para projetar/testar não equivale a autorização para ativar em produção.
5. Um endpoint legado, integração ou script puder modificar usuários/claims sem auditoria ou impedir garantir o último gestor e não houver forma segura e aprovada de integrá-lo.
6. Existir incerteza sobre conta existente/concorrente e a correção exigir adotá-la, habilitá-la, apagá-la, redefinir senha ou modificar dados sem comprovação e autorização.
7. A recuperação exigir operação destrutiva, corrigir manualmente usuários reais, remover dados, quebrar histórico ou assumir que um efeito externo aconteceu/não aconteceu.
8. For necessário alterar regra de negócio da Biblioteca/Solicitações, privacidade do anexo final, adicionar capability, atribuir acesso por cargo/preset ou criar hierarquia.
9. For necessário implantar, inicializar controles em produção, conceder IAM, modificar usuários/claims existentes ou executar operações reais sem autorização específica.
10. A solução exigir apresentar a senha em logs, respostas ou auditoria, registrar segredos, violar privacidade ou implementar segurança apenas na UI.
11. For necessário considerar dados legados ausentes como seguros, bloquear usuários em massa ou alterar o primeiro acesso sem plano de migração e validação aprovados.
12. Um teste crítico não puder ser executado ou não fornecer evidência suficiente: registrar pendência; não contornar com declaração de sucesso.

---

## 14. Boas práticas de implementação e código limpo

- Manter arquitetura em camadas existente: caso de uso/política pura → adaptadores para Firebase → endpoints; cliente permanece separado de privilégios. Evitar serviços genéricos, abstrações especulativas, novas stores e dependências sem necessidade concreta.
- Helpers pequenos, nomes claros, validações explícitas e enums/fontes únicas; centralizar escopo e proteção de sessão. Evitar duplicar regras e magic strings, respeitando o pacote isolado de Functions com testes de paridade.
- Não chamar Auth, enviar notificações ou realizar efeitos externos dentro de callbacks de transação Firestore que podem ser reexecutados. Usar identificadores idempotentes, estados explícitos, precondições, versões e tratamento seguro de concorrência.
- Negar por padrão, restringir dados ao mínimo, não confiar em dados fornecidos pelo cliente, sanitizar erros e registrar contexto operacional sem PII desnecessária. Nunca expor stack traces, segredos, senhas, claims completas ou tokens.
- Tratar ausência, timeout, resultados desconhecidos, desatualização, indisponibilidade, retries e cancelamentos; não engolir exceções críticas nem traduzir falha ambígua como ausência.
- Testes reproduzíveis, fixtures sintéticas, relógio/portas injetáveis quando necessário, asserts independentes e regressões anti-bypass. Não mudar teste para aceitar comportamento inseguro.
- Evitar refatoração fora do escopo; manter estilo do projeto, acessibilidade e motion existentes para eventuais ajustes mínimos de sessão. Não instalar biblioteca visual nem implementar a Spec 28 antecipadamente.
- Revisar tratamento de dados pessoais de auditoria, controles de acesso, retenção e backups; não presumir obrigação jurídica ou política institucional não definida.

---

## 15. Plano de publicação, recuperação e rollback

Documentar, sem executar:

1. Confirmar base de produção e dependências reais, inclusive quais partes da Spec 26 estão publicadas. Criar ponto de restauração versionado e revisar diff de Functions, Firestore Rules, Storage Rules, índices, cliente e configuração.
2. Inventariar gestores ativos e documentos que precisam de metadados de sessão, planejar bootstrap transacional/idempotente, validar custos e autorização da integração Storage–Firestore; preparar contingência para falha e retenção de auditorias.
3. Definir ordem segura entre Functions, bootstrap, Rules e Hosting que não abra janela permissiva nem deixe clientes incompatíveis. Testar ordem e rollback nos emuladores; se incompatibilidade não puder ser eliminada, parar para decisão humana.
4. Criar plano de smoke com contas novas e sintéticas autorizadas: lista/escopo, criação, troca obrigatória de senha, alteração de e-mail, remoção de capability, invalidação de sessão em dois dispositivos, desativação, último gestor e recuperação de falha. Nenhuma modificação de usuários reais existentes sem autorização específica.
5. Em falha entre Authentication e Firestore, identificar ID de operação, UID se conhecido, estado de Auth/documento/claims/barreira e auditoria. Manter acesso bloqueado e registrar recuperação explícita, sem apagar nem reativar automaticamente. Timeouts exigem inspeção antes de retry.
6. Rollback de código/rules não reverte automaticamente contas, claims, barreiras ou auditorias. Planejar compatibilidade dos dados e sessões, preservação de evidência, reconciliação, operação segura e eventual retorno ao release anterior sem reabrir acesso indevido. Se rollback seguro não for possível, preferir correção para frente após decisão humana.
7. Registrar os resultados por ambiente, data, commit, comandos, contagens, configuração e evidências. Ausência de teste controlado = pendência, não sucesso.

---

## 16. Documentação e relatório final

Atualizar no repositório, conforme resultado real:

- esta spec com execução, referências de commit, testes, limitações e pendências;
- documento mestre e steering 03 para qualquer mudança de contrato, auditoria, autorização ou sessão; steering de arquitetura/UX se houver mudança transversal;
- guia de claims/sincronização, setup local, publicação e recuperação; índice de docs e `status-execucao.md` com registro curto e factual;
- contrato para Spec 28: endpoints, escopo, payloads, erros, projeções, ações confirmadas e estados de pendência;
- backlog A2 apenas quando sua nota externa estiver disponível e houver autorização para alterá-la; caso contrário, propor mudança sem alegar execução.

Relatar ao responsável: o que foi implementado, arquivos, revisão de segurança, resultados reais e não executados, riscos de senha temporária, metadados/índices/serviços necessários, plano de recuperação/rollback, eventuais stop conditions e status explícito de **Spec 28 e produção pendentes**. Não afirmar que o módulo está operacional por interface.

---

## Referências técnicas oficiais para verificação pelo agente

- Firebase Authentication — gerenciamento administrativo de usuários: https://firebase.google.com/docs/auth/admin/manage-users
- Firebase Authentication — sessões e revogação: https://firebase.google.com/docs/auth/admin/manage-sessions
- Firebase Authentication — verificação de ID tokens: https://firebase.google.com/docs/auth/admin/verify-id-tokens
- Firestore — regras e acesso a documentos: https://firebase.google.com/docs/firestore/security/rules-conditions
- Storage Rules — condições e acesso ao Firestore: https://firebase.google.com/docs/storage/security/rules-conditions
- Firestore — transações e escritas atômicas: https://firebase.google.com/docs/firestore/manage-data/transactions


---

## 17. Lote 0 — levantamento e proposta de contrato (2026-12-29, para aprovação; nenhum código de produto escrito)

### 17.1 Estado de referência
Branch `feature/v0.9.0`, commit `660d7c2` (Spec 26 incluída), working tree limpo. Node 22.23.3, Firebase CLI 16.0.1, Docker ativo. Linha de base nesta branch: `npm run test:unit` 241 (240 ok, 1 ignorado: `.env.prod` ausente); regras via Docker 200/200 (último run, mesmo código); ESLint limpo; `build` e `build:prod` ok. Graphify atualizado após o commit (955 nós); Repomix ausente (mapeamento por leitura direta). Spec 26 **não publicada**: o plano de produção abaixo parte do que está publicado hoje (Hosting v0.5.0, regras pré-Spec 26, `syncClaimsFromUsuario` em `us-central1`/`nodejs20`, triggers da Spec 25).

### 17.2 Mapa de acessos (confirmado no código)
- **Firestore pelo cliente:** leitura do próprio `usuarios/{uid}` (`repositorioAutenticacao.obterDocumentoUsuario`, sem listener); único update permitido em `usuarios` = `primeiro_acesso` true→false; `usuarios/{uid}/fcm_ids/{fid}` (create/update/delete próprios); `setores` (leitura do vínculo); `arquivos` e `solicitacoes` (+ `auditoria`). Não há `onSnapshot` em nenhum lugar: o cliente **não detecta** mudança no próprio documento (confirma §2.8).
- **Storage:** só pelo SDK (`getBytes`, `uploadBytes`, `deleteObject` em `infraestrutura_arquivos/firebase.js`). **Não há `getDownloadURL` nem URL com token**: nenhum caminho entrega objeto fora das Rules (§2.5 atendido).
- **Functions:** `syncClaimsFromUsuario` (callable, `us-central1`) é a única chamada pelo cliente (`sincronizarClaimsUsuario`, **sem nenhum chamador na UI**; uso operacional manual). Triggers da Spec 25 em `southamerica-east1` leem `usuarios/*/fcm_ids` via Admin SDK.
- **Callable atual (confirmado):** autoriza por `token.caps` (`biblioteca_gerenciar_setor` ou `_global`), sincroniza **qualquer UID**, sem escopo, sem auditoria, sem barreira. É o caminho paralelo que §3.1 manda fechar.
- **Índice existente de `usuarios`:** `ids_setor` (array) + `ativo` + `capabilities.solicitacoes_agir_setor` (Spec 25).

### 17.3 Testes de viabilidade (emuladores, firebase-tools 13.29.1)
1. **Storage Rules lendo o Firestore: viável no emulador.** `firestore.get(.../usuarios/$(uid))` com comparação `request.auth.token.auth_time` x campo do documento: sessão nova permitida; sessão antiga negada; após subir a barreira, a sessão que era válida passa a ser negada (3/3). Em produção exige conceder o papel do agente de serviço do Storage para Rules acessarem o Firestore (IAM): **não será ativado sem autorização** (stop condition 4).
2. **Token de ID tem `auth_time`** e o refresh silencioso **preserva** `auth_time` (portanto `iat` não serve de barreira; `auth_time` serve, e só muda em novo login).
3. **Callable no emulador de Functions: não executa no setup atual, mas é testável com contorno.** Causa (diagnosticada): `firebase-tools` 13.29.1 chama `functions.config()` ao carregar cada função e `firebase-functions` 7.4.0 lança erro nessa chamada; o worker morre e a requisição fica sem resposta. O carregamento das funções (inclusive triggers em `southamerica-east1`) funciona. Com um contorno **fora do repositório** (cópia de `node_modules` com `lib/v1/config.js` devolvendo `{}`), a `syncClaimsFromUsuario` real responde (404 sem documento; 200 com documento, claims gravadas) e a primeira chamada leva cerca de 1 s. Alternativa não testada: `firebase-tools` mais novo (alteração de dependência: exige aprovação). Detalhes e limites em §17.6.

### 17.4 Contrato de dados adotado (enxuto; tudo gravado só pelo servidor)
**a) `usuarios/{uid}` — dois campos novos.**

| Campo | Tipo | Função |
|---|---|---|
| `sessao_valida_desde` | inteiro (segundos Unix) | Barreira: o token só vale se `auth_time > sessao_valida_desde`. `0` em contas novas e no bootstrap. |
| `operacao_pendente` | string ou `null` | `id_operacao` em curso sobre o usuário; bloqueia novas operações. |

A precondição de edição usa o `data_atualizacao` existente (exposto ao cliente como `versao`, texto `segundos.nanos`); só o servidor o altera nas operações administrativas, e a conclusão do primeiro acesso pelo próprio usuário não o altera.

Barreira: ao ativar, `T = teto(agora em segundos)`; comparação estrita `auth_time > T`. Documento sem o campo é **negado** pelas Rules, por isso o bootstrap grava `0` em todos os usuários **antes** de publicar as Rules.

**b) `governanca/usuarios`** (documento único): `{ total_gestores_ativos, atualizado_em }`. Gestor = `ativo == true` e `capabilities.usuarios_gerenciar == true`. Toda operação que altera `ativo` ou essa capability lê governança, alvo e executor e grava os três na mesma transação; o total nunca fica abaixo de 1 e ninguém remove a própria gestão nem se desativa. A reconciliação relata divergência, nunca corrige sozinha.

**c) `usuarios_operacoes/{id_operacao}`**: `tipo` (`criar|editar|status`), `executor_uid`, `alvo_uid` (nulo até existir), `email_normalizado` (só em `criar`), `hash_payload`, `estado` (`intencao`, `auth_criada` só em `criar`, `documento_ok`, `concluida`, `falhou`, `incerta`), `tentativas`, `criado_em`, `atualizado_em`. `id_operacao` (UUID do cliente) é a chave de idempotência: mesmo id com `hash_payload` diferente retorna `conflito-idempotencia`. Edições só de cadastro (nome, celular, comum, cargo) são uma transação única e não geram operação.

**d) `usuarios/{uid}/auditoria/{idEvento}`** (append-only): `id_operacao`, `acao`, `executor_uid`, `alvo_uid`, `antes`, `depois` (só campos alterados, sem segredos), `registrado_em`, `versao_esquema`. Sem acesso do cliente nesta entrega.

**e) Índice:** `usuarios` — `ids_setor` (array-contains) + `nome_completo` (ASC). Ordenação por `nome_completo` como gravado, com o id do documento como desempate.

**Protocolo de operação sensível** (e-mail, setores, capabilities, ativar/desativar): (1) transação: valida executor, escopo antigo e novo, versão, ausência de pendência e proteções, grava a operação, sobe a barreira e marca `operacao_pendente`; (2) transação: aplica o documento, ajusta a governança, grava a auditoria e marca `documento_ok`; (3) sincroniza o Authentication a partir do documento (e-mail, `disabled`, claims, revogação de refresh tokens); (4) verifica Auth e documento; (5) transação final limpa `operacao_pendente` e marca `concluida`. O documento é a fonte de verdade, por isso a retomada só precisa da operação e do documento. Em `criar`, a conta nasce desabilitada (estado `auth_criada`) e só é habilitada após a verificação. Retomada: `documento_ok` continua do passo 3; `intencao` em editar/status limpa a pendência (a transação 2 é atômica, nada foi aplicado); qualquer outro estado exige intervenção manual.

### 17.5 Endpoints adotados (callables v2, `southamerica-east1`)
Todas exigem autenticação; o servidor valida o token com checagem de revogação (`verifyIdToken(token, true)`), `auth_time > sessao_valida_desde`, e o documento atual do executor (`ativo`, capability, setores); nunca autoriza só por `token.caps`. Erros: `HttpsError` com `details.codigo` (`sessao-invalida`, `sem-permissao`, `escopo-negado`, `validacao`, `email-em-uso`, `conflito-versao`, `conflito-idempotencia`, `ultimo-gestor`, `auto-protecao`, `operacao-pendente`, `resultado-incerto`, `requer-intervencao-manual`, `governanca-nao-inicializada`).

| Endpoint | Capability | Entrada | Saída |
|---|---|---|---|
| `usuariosListar` | `usuarios_ver` ou `usuarios_gerenciar` | `{ limite ≤ 50 (25), cursor?, ordenar_por? (nome_completo\|cargo\|ativo), direcao? (asc\|desc), busca_campo? (nome_completo\|cargo), busca_texto? (≤ 80) }` (ordenação: extensão da Spec 28, 2026-12-29; busca: 2026-12-30, §17.9; padrão nome_completo asc; o cursor só vale para a ordenação que o gerou) | `{ itens: [{ id_usuario, nome_completo, cargo, ativo }], proximo_cursor?, total }` |
| `usuariosSetoresElegiveis` | `usuarios_gerenciar` | — | `[{ id_setor, nome }]` |
| `usuariosDetalhar` | `usuarios_gerenciar` | `{ id_usuario }` | cadastro permitido + `setores: [{ id_setor, nome }]` (todos os do alvo) + `versao` + `operacao_pendente` |
| `usuariosCriar` | `usuarios_gerenciar` | `{ id_operacao, nome_completo, email, celular, comum_congregacao, cargo, ids_setor, capabilities }` | `{ id_usuario, estado }` |
| `usuariosEditar` | `usuarios_gerenciar` | `{ id_operacao, id_usuario, versao, alteracoes }` | `{ versao, estado }` |
| `usuariosAlterarStatus` | `usuarios_gerenciar` | `{ id_operacao, id_usuario, versao, ativo }` | `{ versao, estado }` |
| `usuariosOperacao` | `usuarios_gerenciar` | `{ id_operacao, retomar? }` | `{ estado, tipo, id_usuario }` |

`syncClaimsFromUsuario` (já publicada, `us-central1`, mesmo nome): passa a exigir `usuarios_gerenciar` no documento atual, alvo com setor em comum, sessão válida e ausência de `operacao_pendente`, e grava auditoria.

**Regras:** `estaAtivo()` do Firestore passa a incluir a barreira; leitura do próprio `usuarios/{uid}` e o update de primeiro acesso exigem sessão válida; `governanca`, `usuarios_operacoes` e `usuarios/*/auditoria` negam tudo ao cliente; remover o próprio `fcm_ids` segue permitido. No Storage, `ativo()` passa a consultar o Firestore (+1 leitura por requisição).

**Cliente:** `usarSessao` observa só o próprio `usuarios/{uid}`; `permission-denied` ou barreira ≥ `auth_time` do token encerra a sessão e leva ao login com mensagem.

### 17.6 Estratégia de testes e limites do emulador
**Estratégia.** Núcleo puro com portas injetáveis (padrão de `notificacoes.js` e `criar-usuario.mjs`): política de escopo, validação, máquina de estados, último gestor e barreira são testáveis no host; integração real contra os emuladores de Auth e Firestore chamando o núcleo diretamente; Rules de Firestore e Storage com o emulador; os `onCall` ficam finos. Para exercitar o `onCall` de ponta a ponta há duas opções, ambas pendentes de decisão: (a) o contorno descrito em §17.3 item 3, mantido fora do repositório; (b) subir o `firebase-tools` pinado (hoje 13.29.1), o que é alteração de dependência e exige aprovação.

**Provado no emulador (Lote 0).** `auth_time` presente no ID token e preservado pelo refresh silencioso (o `iat` muda); `request.auth.token.auth_time` disponível na callable; `verifyIdToken(token, true)` com o cabeçalho `Authorization` funciona dentro da callable e retorna `auth/id-token-revoked` após `revokeRefreshTokens` e `auth/user-disabled` após desabilitar; login novo após a revogação é aceito; Storage Rules lendo o Firestore e comparando `auth_time` com a barreira.

**Sem evidência no emulador (registrar como pendência de produção, §11.4, e não marcar como aceito):**
- a diferença entre `verifyIdToken` com e sem `checkRevoked` (o Admin SDK força a checagem no emulador);
- a recusa do refresh com refresh token revogado (o emulador devolve `200` e um ID token novo, que `verifyIdToken(true)` recusa);
- a verificação de assinatura e de App Check (o emulador aceita tokens `alg: none`; um token com `caps` inventadas passou como válido). Consequência de projeto: **toda** autorização server-side vem do documento atual do executor, nunca de `caps` do token, e a callable chama `verifyIdToken(token, true)` explicitamente, pois `request.auth` não recusa token revogado;
- o IAM do Storage para o Firestore e o custo real de leituras.

### 17.7 Ordem de publicação proposta (não executada) e rollback
1. Pré-condição: Spec 26 publicada (ou sequência equivalente) e conferência dos 2 documentos de usuário.
2. Você cadastra `usuarios_gerenciar: true` no primeiro gestor pelo Console (decisão informada).
3. Índice novo e Functions novas (callables + `syncClaimsFromUsuario` restrita). As Rules antigas continuam: nada fica permissivo.
4. **Bootstrap** idempotente (comando server-side, não versionado, com dry-run): grava `sessao_valida_desde: 0`, `versao: 1`, `operacao_pendente: null` nos usuários existentes e cria `governanca/usuarios` contando os gestores. Verificar a contagem antes de seguir.
5. IAM do Storage→Firestore (autorização específica) e publicação das Rules (Firestore + Storage). Hosting por último.
6. Rollback: reverter Hosting e Rules ao release anterior reabre o acesso por token até a expiração e **não desfaz** contas, claims, barreiras ou operações pendentes; os campos novos são ignorados pelas Rules antigas (compatível). Se o rollback não for seguro, corrigir para a frente, após decisão humana.

### 17.8 Decisões adotadas (2026-12-29)
Contrato enxuto de §17.4 (sem `versao` próprio, `fases[]` nem `sincronizar`), região `southamerica-east1` para as novas callables com `syncClaimsFromUsuario` mantida em `us-central1`, ordenação por `nome_completo`, bootstrap como comando server-side não versionado, primeiro gestor cadastrado manualmente no Console. Diretriz de código desta entrega: sem comentários no código novo; nomes autoexplicativos e formatação limpa.


### 17.9 Busca e total em `usuariosListar` (2026-12-30, decisão do responsável)
Contrato normativo; compatível com chamadas antigas (sem os campos novos o comportamento é o anterior, mais `total`).

**Entrada.**
- `busca_campo` (`nome_completo` | `cargo`) e `busca_texto` (string) vêm juntos ou nenhum. Só um dos dois, campo fora da lista, tipo errado ou texto com mais de 80 caracteres: `validacao`.
- Texto vazio ou só espaços equivale a sem busca.
- O texto é aparado e normalizado: NFD, remoção das marcas combinantes (`\p{M}`) e minúsculas. O valor do campo do documento recebe a mesma normalização. A correspondência é "contém" (`includes`), sem diferenciar maiúsculas, minúsculas nem acentos.

**Sem busca.**
- Caminho paginado de sempre: `where(ids_setor array-contains-any setores do executor)`, `orderBy(campo, direcao)`, `orderBy(__name__, direcao)`, `limit(limite + 1)`, `startAfter(valor, id)` com o cursor.
- `total` = agregação `count()` sobre a consulta de escopo (só o `where`, sem ordenação, limite ou cursor).

**Com busca.**
- O Firestore não tem "contém"; a filtragem é no servidor, em memória, sobre **todo** o escopo autorizado (nunca só sobre a página).
- Ler o escopo já ordenado (mesmos `orderBy`) com teto de **1000** documentos (`limit(1001)`); acima disso, `validacao` com a mensagem "busca abrange usuários demais; use a listagem sem busca". O teto evita leitura ilimitada; se o volume real se aproximar dele, abrir decisão sobre campo de busca indexado.
- Filtrar, aplicar o cursor e paginar com `limite`. O cursor tem o mesmo formato (`[campo, direcao, valor, id]`) e a mesma checagem de ordenação. O `id` do cursor é procurado na lista ordenada completa (não filtrada); a página começa no primeiro item filtrado depois dele. Id não encontrado: `validacao` "cursor inválido".
- `proximo_cursor` aponta para o último item da página quando há mais itens filtrados; `total` = quantidade de itens filtrados.

**Índices.** Nenhum novo: a busca usa as mesmas ordenações da listagem, já cobertas pelos seis índices compostos `ids_setor` (array-contains) + `nome_completo`/`cargo`/`ativo` (ASC e DESC). A agregação `count()` usa só o `where` de array.

**Código.** `functions/usuarios/busca.js` (validação, normalização, teto e `atendeBusca`); `functions/usuarios/consultas.js` (`listarUsuarios`). O cliente (`repositorioUsuarios.listarUsuarios`) só envia `busca_campo`/`busca_texto` quando o texto aparado não é vazio.

**Ambiente local.** A imagem dos emuladores copia `functions/` no build (`Dockerfile.emuladores`); mudança em Functions exige `docker compose up -d --build emuladores` para valer no emulador.
---

## 18. Resultado da execução (2026-12-29)

**Estado de referência.** Branch `feature/v0.9.0`, base em `660d7c2`. Alterações no working tree, sem commit. Contrato final: §17.4 e §17.5 (versão enxuta, aprovada). Diretriz do responsável: código novo sem comentários, nomes autoexplicativos, formatação limpa.

**Implementado**
- **Núcleo puro (`functions/usuarios/`):** escopo, barreira, validação, gestores, versão, diferença, cursor, estados de operação e planejamento do bootstrap.
- **Casos de uso:** `consultas.js` (lista paginada, detalhe, setores elegíveis), `criar.js`, `editar.js` (cadastro simples e operação sensível), `operacaoSensivel.js` (pipeline único: intenção, aplicação, sincronização do Authentication, verificação, conclusão, retomada), `operacao.js`, `sincronizarClaims.js`, `auditoria.js`, `executor.js`.
- **Endpoints:** sete callables em `southamerica-east1` (`functions/usuarios/endpoints.js`) e `syncClaimsFromUsuario` restrita (`us-central1`, mesmo nome).
- **Rules:** barreira em `estaAtivo()` (Firestore) e `ativo()` (Storage, com `firestore.get`); negação total em `governanca`, `usuarios_operacoes` e `auditoria`; índice `usuarios` (`ids_setor` + `nome_completo`).
- **Cliente:** `usarSessao` observa o próprio documento e encerra a sessão obsoleta com mensagem no login.
- **Operacional (não versionados):** `functions/bootstrap-usuarios.mjs` (simulação por padrão); `functions/criar-usuario.mjs` atualizado (campos novos e contador de gestores). Seed do emulador atualizado (campos novos, governança, um gestor sintético).
- **Documentação:** `docs/guias/gestao-usuarios-operacao.md` (contrato, runbooks, publicação, rollback e limites).

**Testes (resultados reais, Docker `Dockerfile.rules-test`)**
- Unitários: 274 testes, 273 ok, 1 ignorado (`.env.prod` ausente), 0 falhas.
- Regras Firestore e Storage: 218/218 (18 novos de sessão, em `tests/regras/sessao.test.js`).
- Integração com emuladores de Auth e Firestore (`tests/integracao/usuarios.test.js`): 32/32 (criação, idempotência, e-mail em uso, escopo, setor inativo, falhas injetadas e retomada, edição de cadastro e sensível, e-mail, status, autoproteção, último gestor, concorrência, governança ausente, operação pendente, lista, detalhe, sincronização de claims).
- Script de criação da Spec 26: 151/151; bootstrap: 6/6 (validações manuais, não versionadas).
- `npx eslint .` sem erros; `npm run build` e `build:prod` ok.

**Sem evidência até produção (não marcado como aceito)**
- Diferença entre `verifyIdToken` com e sem `checkRevoked`, recusa do refresh com refresh token revogado e verificação de assinatura do token: o emulador não reproduz.
- IAM do Storage para o Firestore e custo real de leituras.
- Os `onCall` não são exercitados de ponta a ponta no emulador de Functions (firebase-tools 13.29.1 com firebase-functions 7). A lógica é testada direto; o wrapper é fino.
- Regressão manual no navegador (login, logout, primeiro acesso, FCM, setor ativo, mensagem de sessão encerrada).
- Teste de concorrência é de duas operações simultâneas no emulador, não de carga.

**Riscos e limites.** Senha provisória pública (`senha123`) até o primeiro acesso. Barreira com granularidade de 1 s. Operação `incerta` exige intervenção manual. Divergência do contador por edição manual no Console é relatada, não corrigida. Detalhes: `docs/guias/gestao-usuarios-operacao.md`.

**Extensão posterior (Spec 28).** `usuariosListar` passou a aceitar `ordenar_por` (`nome_completo`, `cargo`, `ativo`) e `direcao` (`asc`, `desc`), sempre no servidor, com desempate pelo id e cursor vinculado à ordenação. Seis índices compostos (`ids_setor` + coluna, ASC e DESC). Documentos sem o campo ordenado (por exemplo, um usuário legado sem `cargo`) **não aparecem** quando se ordena por essa coluna: o Firestore exclui documentos sem o campo de um `orderBy`. Antes de publicar, conferir que os usuários reais têm `nome_completo`, `cargo` e `ativo`. Testes: 34 de integração e 24 unitários dos módulos puros no momento da extensão.

**Status de produção e Spec 28:** pendentes. Nada foi publicado, nenhum IAM foi concedido e nenhum dado real foi alterado.

**Extensão de 2026-12-30 (Spec 28 §19).** `usuariosListar` ganhou busca por nome ou cargo e `total` (§17.9). Sem índice novo. Testes de integração novos escritos e ainda não executados (falta de Java no host).
