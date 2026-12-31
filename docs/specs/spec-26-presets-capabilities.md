# Spec 26 — Presets de capabilities

**Projeto:** Secretaria Musical / Portal Musical (Vue + Firebase)  
**Status:** implementada e validada localmente em 29 de dezembro de 2026, na branch `feature/v0.8.0` (a primeira implementação, de 24 de novembro de 2026, foi perdida sem commit e refeita a partir desta spec); **publicada em produção em 2026-12-31** (Rules e Hosting, junto com as Specs 27 e 28); regressão manual no navegador, execução do script em produção e aceite funcional (§9.2) sem registro.  
**Data:** 24 de novembro de 2026  
**Base:** Specs 22–25, contrato vigente de capabilities e decisões de produto desta discussão. Confirmar o estado real do repositório antes de implementar.

> Spec orientada à execução por agente de IA; não substitui revisão humana, especialmente em segurança. A matriz de §3 foi aprovada pelo responsável nesta discussão; isso não comprova que o snapshot coincide com o código atual ou com a produção. Não declarar recursos, testes, provisionamento ou deploy como entregues sem evidência.

## 0) Objetivo

Oficializar cinco presets nomeados de capabilities (`master`, `admin`, `subadmin`, `user` e `readonly`), independentes de cargo e de setores, sem substituir a autorização existente. Permitir combinações individuais de capabilities fora dos presets, sem vinculá-las a um preset. Viabilizar a experiência `readonly` de consulta à Biblioteca e às solicitações dos setores vinculados, inclusive para usuários multissetor. Preparar um contrato simples e reutilizável para o futuro módulo A2 de gestão de usuários.

Entregar também um **script operacional de criação de usuários**, para execução manual no Cloud Shell, que receba os dados básicos, os setores e um dos presets e provisione Authentication, documento do usuário e claims. Não implementar o módulo A2 nem presumir sua política de administração, edição ou auditoria.

## 1) Decisões fixas

1. **Separação de conceitos:** `cargo` é informativo; preset é uma combinação inicial nomeada; `capabilities` efetivas determinam o acesso configurável; `ids_setor` delimita o escopo setorial. Nome de preset, cargo ou hierarquia de rótulos não autoriza por si só.
2. **Permissões existentes:** usar as capabilities oficiais vigentes. Capability ausente equivale a `false`. Não criar capability nem alterar o significado de uma existente sem autorização expressa.
3. **Personalização:** combinações individuais podem ser diferentes de todos os presets e independem de cargo. Nesta entrega, o script aceita apenas presets; ajustes individuais permanecem no procedimento manual autorizado de alteração do Firestore e sincronização dos claims. O script não é editor de usuários.
4. **Regras de negócio não são override de perfil:** preservar regras de domínio e de Firestore/Storage que não sejam configurações de capability, incluindo transições, responsabilidade e acesso ao anexo final. `master` não é bypass. Se uma combinação expuser conflito entre capability e regra de domínio, parar e solicitar decisão; não afrouxar a regra.
5. **Escopo por vínculo:** um `master` com um setor só opera os dados setoriais daquele vínculo; um `readonly` com quatro setores pode alternar entre os quatro sem ganhar gestão. A capability global da Biblioteca não concede acesso global a solicitações nem a setores não vinculados.
6. **Diferença entre admin e subadmin:** `admin` inclui `biblioteca_gerenciar_global`; `subadmin` não. A matriz integral está aprovada em §3. Ambas as operações setoriais respeitam vínculos.
7. **Troca de setor:** qualquer usuário com mais de um setor vinculado pode escolher entre eles, independentemente de cargo, preset ou capabilities. Com um só, ele permanece ativo e não há alternância. Uma escolha nunca pode sair dos vínculos.
8. **Fonte efetiva:** Firestore continua autorizando pelo mapa persistido `usuarios/{uid}.capabilities`; Storage continua por claims `ativo`, `ids_setor` e `caps` derivados da fonte efetiva. A UI é defesa em profundidade, não proteção de dados. Rules não consultam presets como fonte de autorização.
9. **Preset é cópia, não vínculo:** aplicar um preset produz uma cópia independente do mapa. **Não armazenar nome, origem ou vínculo de preset no usuário.** Alterar uma definição não modifica usuários existentes. Reaplicação em massa, migração automática e concessão automática de capabilities futuras estão fora do escopo.
10. **A2 é futuro:** sem interface de gestão de usuários, atribuição de capabilities via cliente, gestão de presets por interface, novas funções administrativas ou auditoria administrativa nesta entrega. O script operacional controlado de §6 é a única ferramenta nova de provisionamento incluída. `usuarios_ver` e `usuarios_gerenciar` no enum não implementam A2.
11. Preservar capabilities, dados, credenciais e claims dos usuários existentes; não reprovisionar, sobrescrever, reclassificar ou alterá-los como consequência da entrega. O script cria somente contas novas. Deploy e execução contra produção exigem autorização humana específica.
12. Manter a arquitetura Vue + Firebase, dependências e runtimes atuais. Não adicionar infraestrutura, serviço ou pacote por conveniência.
13. **Readonly:** somente leitura de arquivos públicos permitidos e de solicitações dos setores vinculados, incluindo detalhes, comentários/resposta e histórico completos, preservadas as regras de domínio, inclusive a leitura do anexo final somente pelo solicitante. Não cria solicitações, age sobre elas ou gerencia/faz upload de arquivos. Não conceder capabilities para contornar limitações de navegação.
14. **Senha inicial:** o script usa `senha123` como senha provisória dos novos usuários e estabelece `primeiro_acesso: true`, respeitando o fluxo vigente de troca obrigatória. Por ser pública e comum, a senha oferece risco de primeiro acesso indevido: o operador deve provisionar a conta quando puder comunicar o acesso prontamente. A troca obrigatória não elimina esse risco. Não afirmar que a senha é secreta ou aleatória.
15. **E-mail existente:** ao detectar e-mail já cadastrado no Authentication, informar que já está cadastrado e que nenhuma capability ou outro dado foi alterado; encerrar sem modificar conta, documento ou claims. Se o estado não puder ser confirmado, não afirmar ausência de alterações: informar o erro e encerrar.
16. **Local, versionamento e presets (decisão de 2026-11-24):** o script é `functions/criar-usuario.mjs`, **não versionado** (entrada no `.gitignore`), executado manualmente pelo responsável no Cloud Shell, nunca de forma automática. Os presets ficam em um enum único, `src/enums/presets.js`, que o script importa de `../src/enums/presets.js`; sem cópia da matriz. O `firebase-admin` vem de `functions/node_modules` (pré-requisito: `npm ci` em `functions/`); nenhuma dependência nova na raiz.

## 2) Pré-condições e mapeamento do repositório

### 2.1 Fontes obrigatórias

Ler esta spec, Spec 25, Specs 22–24 quando pertinentes, documento técnico mestre, steering vigente, guias de claims e seed, status de execução e backlog A2/A3, se disponíveis. Examinar enum de capabilities, sincronização de claims, Firestore/Storage Rules, scripts de seed, sessão, navegação/guards, telas de Biblioteca e Solicitações, destino de notificações, testes unitários e de rules.

O script de produção anteriormente descrito na documentação foi mantido fora do versionamento por conter dados reais. Não presumir acesso a seu conteúdo ou sobrescrevê-lo: inspecioná-lo somente se disponível e autorizado, sem copiar dados pessoais ou credenciais para o repositório. Identificar o contrato cadastral e de autenticação vigente a partir das fontes acessíveis.

**O snapshot é indício, não fonte definitiva:** nele, `src/composables/usarSessao.js` usa `biblioteca_gerenciar_setor` em `podeTrocarSetor`, e `definirSetorAtivo` depende desse gate. Confirmar se isso ainda ocorre no código atual, inclusive exibição do seletor, restauração do setor, contexto de autenticação, consultas, guards e destino de notificações. Registrar resultado e commit/estado de referência antes da mudança.

### 2.2 Graphify e Repomix

Usar **Graphify e Repomix quando necessário** para mapear símbolos, chamadas e dependências antes de modificar código. Se `graphify-out/` e `repomix-out/` existirem, inspecionar data/commit e usar suas saídas como mapa inicial; se estiverem desatualizadas, incompletas ou ausentes, atualizar/gerar pelos procedimentos disponíveis, quando necessário e possível. Não instalar ferramentas, alterar dependências nem enviar dados privados a serviços externos sem aprovação. Se não puder usar/gerar os mapas, registrar a limitação e fazer mapeamento equivalente por busca e leitura direta.

Mapear: definição e consumidores de capabilities e presets; claims e sincronização; regras e testes; seed e provisionamento; setor ativo e seletor; navegação de Solicitações e Biblioteca; renderização e ações do detalhe; notificações e testes; documentação ativa. Confirmar conclusões no código-fonte real: grafo e empacotamento são auxiliares.

## 3) Matriz oficial aprovada

**S** = ativada; **N** = desativada. Esta matriz foi definida pelo responsável nesta discussão e substitui a matriz preliminar pendente da versão anterior da spec. As 10 chaves precisam ser conferidas contra o enum real antes de implementar. Divergência entre código atual e matriz exige parada e decisão humana.

| Capability oficial | master | admin | subadmin | user | readonly |
|---|:---:|:---:|:---:|:---:|:---:|
| `biblioteca_ler_publicos` | S | S | S | S | S |
| `biblioteca_ler_privados` | S | S | S | N | N |
| `biblioteca_gerenciar_setor` | S | S | S | N | N |
| `biblioteca_gerenciar_global` | S | S | N | N | N |
| `solicitacoes_criar` | N | N | N | S | N |
| `solicitacoes_ver_proprias` | S | S | S | S | N |
| `solicitacoes_ver_setor` | S | S | S | N | S |
| `solicitacoes_agir_setor` | S | S | S | N | N |
| `usuarios_ver` | S | N | N | N | N |
| `usuarios_gerenciar` | S | N | N | N | N |

- `master` tem todas as capabilities atuais exceto `solicitacoes_criar`. `usuarios_ver` e `usuarios_gerenciar` não tornam A2 funcional nesta entrega. Uma capability futura não é automaticamente incluída.
- `readonly` lê exclusivamente arquivos públicos permitidos, inclusive globais públicos, e não lê privados. Pode consultar detalhes, comentários/resposta e histórico completos das solicitações dos setores vinculados, sem ações de gestão. A regra de negócio do anexo final permanece.
- A presença de `solicitacoes_ver_proprias` nos três presets administrativos não ativa criação. Aplicam-se as regras atuais de domínio e autorização.
- Não inferir origem ou identidade de um preset a partir do cargo ou do mapa efetivo.

## 4) Presets e contrato reutilizável

### 4.1 Definições

Criar o enum de presets em `src/enums/presets.js`, módulo puro, com identificadores estáveis `master`, `admin`, `subadmin`, `user`, `readonly` e rótulos legíveis. Definir mapas com chaves do enum oficial, conforme §3. Separar apresentação de verificações de autorização.

Fornecer operações puras mínimas, adaptando nomes à arquitetura real:

- listar identificadores e definições conhecidas;
- gerar cópia independente e completa de capabilities para um preset;
- gerar/validar mapa personalizado usando somente capabilities oficiais, sem mutar definições;
- rejeitar preset desconhecido e chave desconhecida em entradas de configuração, sem transformá-los em permissões.

Não usar `TODAS_CAPABILITIES` como concessão dinâmica automática do `master`: capabilities aprovadas devem ser enumeradas explicitamente. Testar que uma capability futura não seja concedida sem atualização e aprovação. Retornar cópias, não referências compartilhadas.

### 4.2 Personalização e ausência de metadados

Combinação personalizada é mapa de capabilities efetivas independente de cargo e identificadores de preset. **Não adicionar nem persistir campo de perfil, preset, origem, versão, override ou `personalizado` no documento do usuário ou nos claims.** O sistema não precisa saber qual preset foi usado na criação. Comparação eventual com a matriz atual não prova origem e não deve ser usada como autorização; não é requisito desta entrega.

Uma mudança de preset não pode afetar documentos ou claims existentes. Não gerar sincronizações em massa. Manter consistência entre enum, derivação de claims e regras; não duplicar a matriz em múltiplos lugares sem razão técnica comprovada e teste de consistência.

## 5) Setor ativo e experiência readonly

### 5.1 Setor ativo

1. Verificar no código atual se existe dependência de `biblioteca_gerenciar_setor` ou outra capability para seleção, restauração e troca. Se existir, corrigir para depender de haver **mais de um setor vinculado válido**.
2. Exibir/habilitar seletor somente com mais de um setor disponível. Com exatamente um, escolhê-lo como ativo sem oferecer alternância; manter tratamento existente para ausência de contexto/vínculo válido.
3. Validar `id_setor` contra `ids_setor` do usuário atual; rejeitar setor não vinculado sem alterar estado. Restaurar valor persistido somente se ainda vinculado; caso contrário usar o primeiro setor válido. Verificar troca de usuário e mudanças de vínculos.
4. Preservar navegação e notificações, inclusive troca automática para setor validado do documento e restauração do setor anterior quando a navegação é cancelada. O caso de setor único não deve bloquear notificação do próprio setor.
5. Troca de setor define contexto operacional, não concede leitura ou escrita. Continuam valendo rules, capabilities e permissões do recurso.

### 5.2 Solicitações somente leitura

Analisar entrada, home, barra inferior, fila e detalhe. Quem tem `solicitacoes_ver_setor` deve consultar fila e abrir detalhes completos, comentários/resposta e histórico de solicitações do setor ativo vinculado mesmo sem `solicitacoes_agir_setor` ou capacidades administrativas da Biblioteca. Usar fluxo existente quando seguro e adequado; não criar rota paralela desnecessária.

Com `solicitacoes_agir_setor == false`, ocultar controles de assumir, comentar/gravar resposta, editar, anexar, concluir e cancelar; não depender só da UI. Garantir que carregamento e navegação não executem gravações automaticamente. Preservar usuário personalizado que possa criar/consultar próprias solicitações e também ver a fila, respeitando cada gate e regras vigentes.

Anexo final mantém o contrato: somente o solicitante pode baixá-lo, ainda que outra pessoa tenha acesso à solicitação. Não atribuir automaticamente criação, visualização de próprias ou capability adicional ao `readonly` para navegação.

Caso detalhes ou histórico completos exijam mudar uma regra de negócio vigente, parar e pedir decisão; não ampliar acesso para contornar falha de interface.

### 5.3 Biblioteca

Listar e baixar somente documentos permitidos por capabilities e escopo, distinguindo público/privado e global/setor. `readonly` acessa públicos, não privados. Não mostrar ou permitir formulário, upload, edição ou remoção sem capability correspondente. O preset não permite acesso a arquivos setoriais fora dos vínculos.

## 6) Script de provisionamento para Cloud Shell, segurança e compatibilidade

### 6.1 Escopo e interface operacional

Criar o script `functions/criar-usuario.mjs`, **não versionado** (listado no `.gitignore`; execução manual pelo responsável no Cloud Shell, nunca automática), sem dados pessoais, contas reais nem credenciais de serviço embutidos; a única senha inicial fixa é a decisão explícita `senha123`. A ferramenta usa o Firebase Admin SDK e a autenticação já disponível no ambiente, se compatíveis com o repositório, sem instalar dependências desnecessárias. O script resolve `firebase-admin` por `functions/node_modules` (pré-requisito: `npm ci` em `functions/`; sem dependência nova na raiz). Documentar o caminho, pré-requisitos, permissões mínimas, comandos reais e diretório de execução. Se for indispensável nova dependência, parar e pedir autorização.

O operador deve poder executar o script no Cloud Shell, preencher os dados básicos exigidos pelo contrato vigente (incluindo `cargo`, independente do preset), informar um ou mais `ids_setor` e escolher um dos cinco presets. A implementação pode usar entrada interativa ou configuração local não versionada com instruções claras; não exigir edição do código versionado para cada pessoa. Não oferecer edição individual de capabilities ou operação sobre conta existente.

Os presets ficam em um enum único, `src/enums/presets.js`; o script os importa de `../src/enums/presets.js`. Sem cópia da matriz nem geradores independentes que possam divergir silenciosamente.

### 6.2 Validação, confirmação e criação

Antes de qualquer gravação:

1. Identificar e exibir o projeto Firebase/GCP efetivamente selecionado; exigir confirmação explícita do identificador de projeto e, em seguida, do resumo da operação. Nunca presumir o projeto de produção a partir do ambiente sem validação. Cancelar em caso de divergência, entrada inválida ou ausência de confirmação.
2. Validar campos exigidos, e-mail, preset conhecido, setores não vazios e sem duplicatas; verificar existência e elegibilidade dos setores conforme contrato e regras vigentes. Não criar setores implicitamente. Não registrar senhas ou dados pessoais além do necessário ao resumo operacional e diagnóstico.
3. Verificar se o e-mail já existe no Authentication. Se existir, informar que já está cadastrado e que nenhuma capability ou outro dado foi alterado e encerrar sem modificações. Se a consulta falhar, não confundir erro com inexistência. Tratar corrida de criação: se outra execução criar o e-mail entre consulta e criação, encerrar sem editar a conta concorrente.
4. Exibir resumo com dados necessários, setores, preset escolhido e capabilities efetivas; pedir confirmação. O nome do preset é transitório e não será gravado no usuário nem nos claims.

Após confirmação, criar somente um novo usuário, preenchendo Authentication, `usuarios/{uid}` segundo contrato vigente com `ativo`, `ids_setor`, mapa independente do preset e `primeiro_acesso: true`, e os claims necessários (`ativo`, `ids_setor`, `caps`) derivados do mapa e vínculos efetivos. Aplicar a senha inicial `senha123`. Claims não contêm cargo ou preset. Não chamar uma callable que exija privilégios de usuário cliente se a ferramenta operacional usar Admin SDK; respeitar a política existente da callable sem ampliá-la.

**Segurança de credenciais:** a senha inicial é conhecida publicamente e é de responsabilidade operacional; não imprimi-la em logs, não incluí-la em histórico de comandos nem registrá-la em documentos de usuário. O guia pode descrever a senha fixa aprovada e o risco; deve instruir comunicação por canal apropriado, provisionamento próximo ao primeiro acesso e desativação/redefinição se houver suspeita de acesso indevido. Troca obrigatória não elimina risco de tomada de conta antes do primeiro login.

### 6.3 Falhas parciais e recuperação

Authentication, Firestore e claims não formam transação atômica. Projetar criação com falha fechada: uma conta parcialmente provisionada não deve ser considerada apta para uso. Preferir criar a nova conta desabilitada e habilitá-la apenas após documento e claims serem gravados e verificados, se o contrato e o SDK o permitirem; sem enfraquecer a segurança. Se isso não for viável, parar para decisão humana, não substituir por fluxo inseguro.

Em falha após criação, não habilitar a conta incompleta; reportar etapa, UID quando existir e instruções seguras de verificação e recuperação. Não apagar automaticamente dados ou contas preexistentes; qualquer limpeza automática somente pode atingir recursos comprovadamente criados pela execução, não concorrentes, e deve ser definida e testada. Não apagar conta nova automaticamente sem procedimento seguro aprovado; manter desabilitada e orientar o operador. Uma repetição simples que encontra o e-mail deve continuar obedecendo à regra de não alteração: recuperação/reparo é procedimento separado, explícito e autorizado, sem atualização silenciosa. Nunca anunciar sucesso parcial como sucesso completo.

Testar falhas, timeouts e resultados ambíguos em cada etapa, inclusive criação com resposta perdida, falha de documento, claims, verificação e habilitação. Registrar o que se sabe e o que não se sabe; não declarar que nada mudou quando houver incerteza. Não executar reparo ou limpeza em produção sem autorização específica.

### 6.4 Claims, rules, seed e produção

- Verificar regras e caminhos reais; adequar somente o necessário, sem mudar regra de negócio, privilegiar cargo/preset ou reintroduzir `nivel_acesso`/`admin_global` como autorização.
- Cliente não pode editar `capabilities`, `ids_setor`, `ativo` ou campos de privilégio. Preservar exceções vigentes de primeiro acesso e FCM.
- Não tornar `usuarios_gerenciar` uma permissão funcional de gestão nesta entrega nem ampliar poderes da `syncClaimsFromUsuario`; parar se correção de inconsistência exigir mudança de política.
- Claims refletem mapa efetivo e vínculos; validar processo existente de sincronização e refresh, sem prometer revogação instantânea. Documentar procedimento manual já autorizado para personalização posterior e sincronização, sem inventar permissão de cliente.
- Emulador: adequar seed ou fixtures com os cinco presets e combinação personalizada, inclusive readonly multissetor. Usar dados sintéticos e a definição aprovada; proteger usuários reais contra sobrescrita.
- Produção: entregar plano de publicação, teste controlado, verificação, recuperação e rollback. Deploy ou execução do script em produção dependem de autorização humana específica. Não modificar usuários existentes como efeito da entrega ou dos testes.

## 7) Plano de execução

**Lote 0 — mapeamento:** ler fontes; usar Graphify/Repomix quando necessário; registrar estado, arquivos e dependências; conferir enum e matriz aprovada. Parar diante de conflito de domínio ou divergência do contrato.

**Lote 1 — núcleo de presets:** implementar módulo puro e testes, identificadores estáveis, cópias independentes e suporte ao mapa personalizado; aplicar §3. Sem campo persistido nem UI A2.

**Lote 2 — setor e readonly:** verificar e corrigir seleção/restauração de setor; ajustar navegação e telas para leitura da fila e detalhe completos sem gestão; preservar notificações, Biblioteca e fluxos atuais.

**Lote 3 — integração e proteção:** revisar claims, regras, seed e fixtures; fazer ajustes estritamente necessários e testes positivos, negativos e regressão sem alterar domínio.

**Lote 4 — provisionamento controlado:** implementar `functions/criar-usuario.mjs` (não versionado) conforme §6 e a entrada no `.gitignore`; validar manualmente no emulador com dados sintéticos (§8.4) antes de qualquer produção. Não executar em produção sem autorização.

**Lote 5 — documentação e validação:** executar testes e builds; registrar evidências reais; atualizar documentação ativa; entregar roteiro de publicação, rollback, uso e recuperação.

## 8) Adequação obrigatória de testes

Os caminhos são indicativos: verificar organização real e usar fluxo oficial. Não eliminar cobertura anterior para fazer suíte passar.

### 8.1 Unitários / integração de frontend

- Cada preset corresponde exatamente à matriz §3; somente chaves oficiais; ausência é negada; preset desconhecido rejeitado. `master` não ganha capability futura. `admin` tem gestão global; `subadmin` não.
- Cópias independentes: alterar cópia ou mapa personalizado não modifica definições ou outras cópias; personalização dentro do enum e independente de cargo. Nome/origem de preset não são persistidos nem consultados para autorização.
- Setor ativo: readonly com quatro setores alterna; master com um opera sem seletor; múltiplos setores sem gestão alternam; setor não vinculado rejeitado; salvo válido restaurado; salvo inválido, troca de usuário ou retirada de vínculo não mantêm setor indevido.
- Home/barra/rota, listagem e detalhe: `solicitacoes_ver_setor` sem `agir` acessa detalhes, comentários/resposta e histórico completos; sem `ver_setor` não acessa fila por esse gate; ações e escrita ausentes/bloqueadas. Mistura de ver próprias, criar e ver setor não perde funcionalidade pelo rótulo.
- Biblioteca: gates público/privado/setorial/global e ocultação de gestão para readonly. Cobrir casos positivos e negativos da matriz.
- Notificações Spec 25: setor obtido do documento e validado contra vínculos; troca para setor vinculado e caso único; cancelamento restaura contexto anterior; setor não vinculado não abre. Destinatários push não mudam por ser readonly ou por alteração do seletor.
- Claims: lista do mapa efetivo sem concessão por cargo/preset; capabilities desconhecidas não criam acesso; sincronização e refresh testados pelo contrato vigente, inclusive claims atrasadas quando aplicável.

### 8.2 Firestore Rules — emulador

- Readonly ativo lê solicitações do setor vinculado e não de outro; múltiplos vínculos limitam leitura aos setores autorizados. Verificar detalhes, comentários e auditoria conforme superfícies efetivas, mantendo regras de negócio.
- Readonly não cria, atualiza, assume, responde, conclui ou cancela; testar chamadas diretas contornando UI e escrita em subcoleções pertinentes.
- Não cria/edita/remove metadados da Biblioteca; leitura pública e privada conforme §3, em escopo global e setores vinculados/não vinculados.
- Combinações personalizadas seguem as mesmas regras e ausência não concede permissão.
- Usuário não modifica o próprio mapa, vínculos, `ativo` ou privilégios de outro pelo cliente, inclusive com nome master ou capabilities reservadas; preservar exceções de primeiro acesso e FCM.
- Inativos e não autenticados continuam negados conforme regras vigentes; operações válidas, transições, responsabilidade e escopo sem regressão.

Testar cada superfície de escrita pertinente. Se regra vigente não proteger o comportamento prometido, registrar evidência e parar se correção exigir decisão de negócio fora do escopo.

### 8.3 Storage Rules — emulador

- Readonly baixa apenas arquivos públicos permitidos por claim e escopo; leitura privada negada; cobrir global/setorial e setor não vinculado.
- Readonly não envia, sobrescreve nem remove arquivos, inclusive por chamadas diretas.
- Admin com gestão global pode executar operações globais permitidas; subadmin sem ela não pode, embora possa gerir setor vinculado. Testar separadamente escrita global e setorial.
- Master segue domínio: anexo final legível somente pelo solicitante; readonly não solicitante também não lê. Quem tem `solicitacoes_agir_setor` escreve anexo apenas conforme setor e regras vigentes.
- Claims/capability ausentes, inativo e setor não vinculado negados conforme rules. Exercitar discrepância entre documento e token sem presumir atualização instantânea.

### 8.4 Script de provisionamento

O script não é versionado, então seus testes automatizados não entram no repositório. Validar manualmente contra os emuladores de Authentication e Firestore, com dados sintéticos, e registrar o resultado em §11. Verificar contrato operacional e efeitos em Authentication, Firestore e claims:

- Cada preset gera mapa exato §3 e claims coerentes; `cargo` é independente; nenhum nome/origem de preset é gravado; `primeiro_acesso` é true e senha inicial é `senha123`.
- Projeto correto exibido e confirmado; projeto divergente, confirmação negada, e-mail inválido, preset desconhecido, setores ausentes/inválidos ou erro de leitura interrompem antes de qualquer gravação.
- E-mail existente: mensagem aprovada, zero alterações em Authentication, documento e claims. Concorrência de criação por e-mail não causa alteração da conta concorrente.
- Conta nova permanece desabilitada até documento e claims serem escritos e verificados; somente então é habilitada. Testar sucesso, falha e resultado ambíguo em cada etapa, inclusive resposta perdida, e o procedimento de recuperação. Nenhum teste pode afirmar atomicidade entre serviços.
- Repetição após falha encontra conta existente e não a modifica; recuperação é separada e explícita. Não excluir conta preexistente; testar proteção de recursos concorrentes.
- Resumo e diagnósticos não expõem senha nem credenciais; não registrar dados pessoais além do necessário. Sem ajustes individuais de capabilities pelo script.
- O script importa `src/enums/presets.js`; a matriz exata é coberta pelos testes unitários do enum (§8.1).

### 8.5 Regressão e comandos

Executar e registrar comandos efetivamente disponíveis: `npm run test:unit`; testes de Firestore e Storage Rules pelo fluxo Docker documentado; `npx eslint .`; verificação de formatação dos arquivos alterados; `npm run build` e `npm run build:prod`. Verificar scripts no `package.json`. Registrar falhas preexistentes, ambiente e evidência, sem marcá-las como aprovadas; falha relacionada impede aceite.

Em emulador, fazer regressão manual de login/logout, primeiro acesso e recuperação, navegação, Biblioteca, fluxo completo de solicitações próprias e fila, alternância de setor, notificações e restrições. Usar dados sintéticos; nenhum teste destrutivo em produção. Pendência de validação e impacto devem ser registrados.

## 9) Critérios de aceite e DoD

A entrega só é concluída com evidência dos itens abaixo. Uma execução não comprovada não deve ser marcada como realizada.

### 9.1 Aceite técnico

- [x] Cinco presets estáveis correspondem exatamente à matriz §3; combinações personalizadas são possíveis sem vínculo a cargo ou preset.
- [x] Nenhum nome, origem ou vínculo de preset é gravado no usuário ou claims; alterações em presets não modificam usuários existentes e não há concessão automática futura.
- [x] Admin inclui gestão global de Biblioteca e subadmin não; preset não concede acesso a setores não vinculados. Master não tem bypass de domínio.
- [x] Autorização usa capabilities efetivas, claims e vínculos, nunca nome de cargo/preset.
- [x] Usuário multissetor alterna independentemente de capabilities; setor único não oferece alternância; seleção indevida é recusada e restauração segura. *(lógica e fluxo de notificação testados; conferência visual no navegador pendente, §9.2)*
- [x] Readonly consulta Biblioteca pública permitida e detalhes, comentários/resposta e histórico completos das solicitações do setor vinculado, sem criar, gerir, enviar ou alterar dados. Anexo final e regras de negócio permanecem preservados. *(regras Firestore/Storage e lógica testadas; conferência visual no navegador pendente, §9.2)*
- [x] O script `functions/criar-usuario.mjs` (não versionado, no `.gitignore`) permite preencher dados básicos, setores e preset, mostra projeto/resumo, pede confirmação, cria nova conta e produz documento/claims coerentes; exige troca no primeiro acesso.
- [x] E-mail existente é informado e não é modificado; falhas parciais, resultados ambíguos, concorrência e recuperação são tratados conforme §6 e verificados no emulador (§8.4).
- [ ] Testes unitários e de Firestore/Storage Rules, positivos e anti-bypass, adequados e aprovados; regressão e builds executados e reportados. Pendência relacionada impede conclusão. *(automatizados e builds aprovados, §11; falta a regressão manual no navegador, §8.5)*
- [x] Seed/fixtures e documentação ativa refletem o estado real; A2 permanece futuro; não há afirmação falsa de implementação, teste ou deploy.
- [x] Não houve publicação, provisionamento ou alteração de dados em produção sem autorização específica; plano de implantação e retorno entregue.

### 9.2 Aceite funcional do responsável

Após validação no emulador e autorização específica para ambiente real, o responsável poderá executar o roteiro com contas e dados de teste controlados:

1. Criar pelo script um `readonly`, com cargo escolhido livremente e ao menos dois setores vinculados. Conferir projeto, resumo e confirmação.
2. Entrar no Portal e concluir a troca obrigatória da senha inicial.
3. Alternar entre os setores vinculados; abrir solicitações de cada um e verificar detalhes, comentários e histórico completos. Confirmar que outro setor não vinculado não fica acessível.
4. Listar e baixar arquivo público permitido; confirmar que arquivo privado não está disponível e que não há upload/gestão, criação de solicitação ou ações administrativas.
5. Criar ou utilizar contas de teste `admin` e `subadmin` autorizadas; confirmar que ambos gerenciam arquivos setoriais vinculados e apenas admin gerencia arquivos globais. Testar contas novas sem alterar usuários existentes.
6. Tentar o mesmo e-mail novamente; confirmar mensagem de já cadastrado e ausência de alteração na conta, documento e claims. Confirmar que usuários preexistentes não foram alterados pela entrega.
7. Registrar resultado, ambiente e evidências. Se testes reais não forem autorizados ou não puderem ser executados, registrar pendência; não afirmar aceite funcional de produção.

## 10) Stop conditions

Parar e pedir decisão humana antes de prosseguir se for necessário:

- alterar qualquer célula da matriz aprovada ou se o enum real divergir da matriz;
- mudar regra de negócio, acesso ao anexo final, transições, responsabilidade ou regras de privacidade;
- criar capability, modificar significado, permitir bypass por master ou acrescentar automaticamente permissões futuras;
- criar campo/coleção persistente de perfil, preset, versão ou override; alterar schema existente fora do documento de usuário já necessário ao provisionamento; implementar autorização por nome de perfil/cargo;
- abrir escrita privilegiada em `usuarios` ao cliente, criar módulo A2, interface/serviço administrativo novo, auditoria administrativa ou alterar política de sincronização de claims. O script operacional autorizado de §6 é exceção explícita, sem permissões novas ao cliente;
- criar hierarquia Administração/Regional, acesso implícito a todos os setores ou migração/reclassificação automática de usuários;
- modificar destinatários/eventos de push, domínio das notificações ou exigir infraestrutura adicional;
- adicionar dependência, trocar runtime ou executar deploy/provisionamento/alteração de dados de produção sem autorização específica;
- não conseguir garantir confirmação de projeto, recusa segura para e-mail existente ou tratamento seguro de conta parcialmente criada; exigir reparo/limpeza destrutivos sem autorização;
- constatar conflito entre código atual e spec, comportamento não protegível sem mudar domínio, risco de segurança não coberto ou incapacidade de validar a regra aplicável.

Registrar evidência, impacto e pergunta específica. Não substituir decisão humana por suposição.

## 11) Resultado da execução (2026-12-29)

**Estado de referência.** Branch `feature/v0.8.0`, base no commit `1a92023` (que adicionou as Specs 26 a 28; o código vem de `091b58d`). As alterações desta entrega estão no working tree, sem commit. O grafo do Graphify (`graphify --code-only`, gerado em 2026-12-29 antes da mudança) serviu de mapa inicial; as conclusões foram confirmadas por leitura do código. Repomix não foi necessário.

**Reexecução.** O trabalho de 24/11 foi perdido (nenhum dos arquivos descritos existia no repositório). Tudo abaixo foi refeito e medido de novo; nenhum resultado foi herdado do registro anterior.

**Matriz.** As 10 chaves de `src/enums/capabilities.js` e `functions/claims.js` coincidem com §3; nenhuma célula foi alterada. Um teste de paridade (`tests/unit/presets.test.js`) compara a matriz escrita por extenso com o enum e o espelho de `functions/`.

**Diferenças entre o snapshot e o código real (confirmadas)**
1. `podeTrocarSetor`, `resolverSetorAtivo` e `definirSetorAtivo` (`usarSessao.js`) dependiam de `biblioteca_gerenciar_setor`; o seletor da home usava a mesma capability sem checar o número de setores.
2. `PaginaFilaDetalhe.vue` mostrava assumir, anexar, comentar e concluir sem gate por `solicitacoes_agir_setor`.
3. As rotas de solicitações próprias não tinham `requerCapability`.
4. **Lacuna de regra (Firestore):** a `auditoria` de solicitação aceitava escrita de quem só tinha `solicitacoes_ver_setor`. Os dois testes anti-bypass novos falharam antes da correção (198/200) e passaram depois (200/200): o somente leitura conseguia gravar histórico forjado. Correção mínima em `firestore.rules`: quem não é o solicitante precisa de `solicitacoes_agir_setor`. Não muda perfis existentes (admin tem `agir`) nem regra de negócio, mas altera uma regra de segurança publicada: **requer revisão humana** e está listada na publicação (`guia-publicacao-piloto.md` §10). Contexto informado pelo responsável (2026-12-29): produção tem apenas 2 usuários, ambos com perfil admin atual (têm `agir`), e serão remapeados pelo módulo de gestão (Specs 27 e 28) depois do lançamento; por isso o impacto da regra é considerado baixo e nenhuma migração ou reclassificação é feita nesta entrega.

**Arquivos e contratos**
- Novos: `src/enums/presets.js`, `src/servicos/casos_de_uso/setorAtivo.js`, `tests/unit/presets.test.js`, `tests/unit/setorAtivo.test.js`, `tests/regras/presets.test.js`, `tests/regras/presetsStorage.test.js`; `functions/criar-usuario.mjs` e `functions/criar-usuario.validacao.mjs` (ambos não versionados).
- Alterados: `src/composables/usarSessao.js`, `src/app/PaginaInicial.vue`, `src/modulos/admin/PaginaFilaDetalhe.vue` (controles de gestão só com `agir`; comentário/resposta em leitura), `src/modulos/solicitacoes/PaginaMinhasSolicitacoes.vue` (botão "Nova solicitação" só com `solicitacoes_criar`), `src/router/index.js` (`solicitacoes_ver_proprias` nas rotas de próprias solicitações; `solicitacoes_criar` em `solicitacao-nova`), `firestore.rules`, `scripts/seed-emulador.mjs` (contas sintéticas dos cinco presets e uma combinação personalizada), `Dockerfile.rules-test` e `.dockerignore` (copiam `src/enums`, necessário para os testes de regras importarem o enum), `eslint.config.js` (globais Node também para `functions/**/*.mjs`), `.gitignore` e a documentação de §12.
- Contrato de dados: sem campo novo; nenhum nome, origem ou vínculo de preset é persistido. `usuarios/{uid}` usa só o que o contrato já previa (`capabilities`, `primeiro_acesso`).
- Decisões do responsável (2026-11-24, mantidas): script em `functions/`, não versionado e de uso manual; presets em enum único em `src/`, importado pelo script; `firebase-admin` vem de `functions/node_modules` (`npm ci`, dependência já declarada); nenhuma dependência nova.

**Testes e comandos (resultados reais)**
- `npm run test:unit`: 241 testes, 240 ok, 1 ignorado (`.env.prod` ausente neste ambiente), 0 falhas. Linha de base antes da mudança: 209 (207 ok, 2 ignorados; o segundo agora executa porque `dist/` existe após o build).
- Regras via Docker (`Dockerfile.rules-test`): **200/200** (Firestore e Storage), com os testes novos de presets em `tests/regras/presets*.test.js`: readonly multissetor, admin x subadmin x master, user, personalizado, mapa vazio, inativo, claims atrasadas, anexo final só do solicitante, cliente não eleva o próprio privilégio, exceções de primeiro acesso e FCM.
- `npx eslint .`: sem erros. `prettier --check`: arquivos novos e `usarSessao.js`/`PaginaMinhasSolicitacoes.vue` formatados; `scripts/seed-emulador.mjs`, `PaginaInicial.vue`, `PaginaFilaDetalhe.vue` e `router/index.js` já estavam fora do padrão no HEAD e não foram reformatados (`format:check` global segue falhando por arquivos anteriores).
- `npm run build` e `npm run build:prod`: ok. O seed foi executado nos emuladores (Docker) e criou as contas sintéticas.

**Script de criação (`functions/criar-usuario.mjs`).** Validado nos emuladores de Auth e Firestore, dentro do Docker, com dados sintéticos e fora do repositório: **149/149 verificações** (`functions/criar-usuario.validacao.mjs`, não versionado). Cobriu: os cinco presets (mapa e claims exatos, sem chave de preset, cargo fora dos claims, login com a senha provisória, senha não impressa); e-mail existente (igual e em maiúsculas) sem alteração em conta, documento ou claims; projeto divergente, confirmação negada, stdin encerrado, projeto ausente, emulador pela metade e 12 entradas inválidas sem nenhuma gravação; erro de consulta de e-mail sem afirmar ausência de alteração; falhas injetadas em cada etapa (criação, resposta perdida na criação, documento antes/perdida, claims antes/perdida, leitura e divergência na verificação, habilitação antes/perdida/estado desconhecido, confirmação final) com conta mantida desabilitada ou estado declarado como incerto; repetição após falha recusada sem alterar a conta; corrida por e-mail sem alterar a conta concorrente. O script não contém operações de exclusão (verificado). O aviso `MetadataLookupWarning` do Admin SDK no contêiner é inofensivo.

**Regressão manual no navegador.** **Não executada** (sem navegador nesta execução). Pendente: login/logout, primeiro acesso, navegação, Biblioteca, fluxo de solicitações próprias e fila, alternância de setor, notificações e as restrições do somente leitura. Faz parte do aceite funcional (§9.2).

**Limitações e riscos**
- A senha provisória `senha123` é pública e comum: a conta pode ser tomada antes do primeiro login. Mitigações: criar só quando o acesso puder ser comunicado; a conta só é habilitada depois de gravar e conferir documento e claims.
- Claims atrasadas: o Storage obedece ao token até o refresh (sem revogação instantânea); o Firestore vale na hora (testado).
- O `readonly` não recebe push: os destinatários continuam sendo quem tem `solicitacoes_agir_setor` (Spec 25, sem mudança).
- `master` não tem `solicitacoes_criar` (matriz aprovada) e não é bypass: não age em solicitação assumida por outro nem lê setor não vinculado.
- Presets são cópias: alterar uma definição não atualiza usuários existentes (por decisão).
- O script não é versionado: é preciso copiá-lo para `functions/` no Cloud Shell. Não há teste automatizado dele no repositório (validação manual acima).
- O `readonly` não lê o anexo final nem a fila de "minhas solicitações" (não recebe `solicitacoes_ver_proprias`); a rota `/solicitacoes` e as rotas de solicitações próprias agora exigem `solicitacoes_ver_proprias`.
- `usuarios_ver` e `usuarios_gerenciar` continuam reservadas; A2 (Specs 27 e 28) não foi iniciado.

**Contrato para as Specs 27 e 28 (consistência).** Estes nomes e comportamentos são a base que as próximas specs consomem; não renomear sem atualizar as duas:
- `src/enums/presets.js` exporta `PRESET`, `PRESETS` (`{ id, rotulo }`, rótulos "Master", "Admin", "Subadmin", "Usuário", "Visualizador"), `listarIdsPreset`, `listarPresets`, `presetValido`, `capabilitiesDoPreset(id)` (cópia completa com as dez chaves), `capabilitiesPersonalizadas(mapa)` (valida chaves oficiais e booleanos, devolve cópia) e `ErroPreset`. A chip "Personalizado" da Spec 28 é estado visual e não existe no enum.
- A fundação da Spec 27 recebe e valida o **mapa efetivo**; como `functions/` não importa de `src/`, a validação server-side deve usar o espelho `functions/claims.js` (`CAP`, `TODAS_CAPABILITIES`), protegido por teste de paridade (`tests/unit/presets.test.js`). Os claims continuam derivando só do mapa.
- O script desta spec e a futura criação pela interface gravam o mesmo contrato de `usuarios/{uid}` (`id_usuario`, `nome_completo`, `email`, `celular`, `comum_congregacao`, `cargo`, `ativo`, `ids_setor`, `capabilities`, `primeiro_acesso`, datas), sem campo de preset. Metadados de sessão e de operação ficam para a Spec 27, que os especifica antes de gravar.
- `requerCapability` das rotas segue aceitando uma capability; o "qualquer de `usuarios_ver`/`usuarios_gerenciar`" é da Spec 28, que estende o guard sem alterar as rotas atuais.
- Setor ativo: `usarSessao().podeAlternarSetor` e `setorAtivo.js` não dependem de capability; a lista de usuários da Spec 28 opera sobre todos os `ids_setor` do gestor, não sobre o setor ativo.
- `syncClaimsFromUsuario` não foi alterada (política de sincronização é da Spec 27 §3.1).

**Publicação e rollback.** Publicada em 2026-12-31 (ver status abaixo). Reversão: `docs/guias/gestao-usuarios-operacao.md`. A publicação afeta Hosting e regras do Firestore; Storage, índices e Functions não mudam.

**Status de deploy/provisionamento:** Rules e Hosting publicados em 2026-12-31 com as Specs 27 e 28. Execução do script em produção: sem registro.

**Nota posterior (Spec 27, 2026-12-29).** Os números e arquivos acima são os da entrega da Spec 26 (commit `660d7c2`). A Spec 27 alterou depois as Rules (barreira de sessão), o seed, o script de criação (campos `sessao_valida_desde` e `operacao_pendente`; preset com `usuarios_gerenciar` exige `governanca/usuarios`) e a suíte de regras (218 testes). A Spec 26 pode ser publicada isolada a partir do commit `660d7c2`; publicar o estado atual da branch exige antes o bootstrap da Spec 27 (`docs/guias/gestao-usuarios-operacao.md`).


## 12) Documentação obrigatória ao concluir

Atualizar, conforme os arquivos existentes e afetados, documento técnico mestre, steering ativo, índice operacional, guias de claims e de seed/provisionamento, referências de navegação e setor ativo, documentação de Biblioteca e Solicitações, status de execução, README e demais referências identificadas.

Documentar matriz aprovada; separação cargo/preset/capabilities/vínculos; personalização manual; aplicação por cópia; ausência de persistência de origem e de UI A2; setor ativo; regras de domínio preservadas; sincronização/refresh de claims; testes/limitações reais. Documentar o script: pré-requisitos do Cloud Shell, seleção e confirmação de projeto, dados necessários, escolha de preset, senha provisória aprovada e risco, primeiro acesso, recusa de e-mail existente, falhas parciais, verificação e recuperação autorizada. Nunca publicar dados reais, credenciais de serviço ou logs sensíveis.

Pesquisar referências ativas que afirmem que apenas administradores trocam setor, que cargos/perfis autorizam, que readonly precisa de gestão ou que admin implica acesso a todos os setores; atualizar/remover regras desatualizadas. Corrigir exemplos ativos que reintroduzam `nivel_acesso`/`admin_global` como autorização. **Preservar histórico quando útil**, identificando-o claramente como histórico/superado.

Atualizar backlog A2/A3 **somente após execução e conforme resultado real**: distinguir fundação de presets, readonly e script entregues da gestão de usuários futura. Se backlog for externo ou indisponível, registrar proposta para aprovação, sem alegar alteração. Ao final, relatar páginas atualizadas, resultados reais, pendências e riscos.
