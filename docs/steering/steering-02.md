# Steering 02 — Arquitetura Vue + Firebase

## Objetivo
Definir a arquitetura prática do projeto para que Vue e Firebase sejam usados com simplicidade, clareza e boa separação de responsabilidades.

## Stack oficial
- Vue, Vue Router e Vite
- Firebase Authentication
- Cloud Firestore
- Cloud Storage
- Firebase Hosting
- Firebase Security Rules
- Firebase Emulator Suite
- Cloud Functions (Node 22), restritas aos usos listados abaixo
- Firebase Cloud Messaging (Web), para notificações push

Versões e funções publicadas: ver o documento técnico mestre (§8) e `package.json`.

## Decisão arquitetural central
O MVP não depende de backend tradicional no fluxo principal.

Isso significa:
- upload e download acontecem pela aplicação;
- regras do Firebase fazem parte da proteção real do sistema;
- Firestore e Storage não são detalhes de infraestrutura, mas parte central da arquitetura;
- Cloud Functions só entram por necessidade real e aprovada; hoje existem a sincronização de claims, o envio de notificações e as callables de gestão de usuários (documento técnico mestre §8).

## Organização sugerida do projeto
- `src/app`
- `src/modulos`
- `src/modulos/autenticacao`
- `src/modulos/biblioteca`
- `src/modulos/solicitacoes`
- `src/modulos/admin`
- `src/modulos/usuarios`
- `src/enums` (fontes únicas: capabilities, presets, claims)
- `src/componentes`
- `src/composables`
- `src/servicos/firebase`
- `src/servicos/repositorios`
- `src/servicos/casos_de_uso`
- `src/router`
- `public` (arquivos estáticos servidos na raiz, como o Service Worker do FCM)
- `functions` (pacote isolado das Cloud Functions; não importa de `src/`); `functions/usuarios` concentra a gestão de usuários
- `scripts` (seed do emulador e utilitários)
- `tests` (`unit`, `regras`, `integracao`)

## Separação de responsabilidades
### Interface
Responsável por:
- páginas;
- componentes;
- formulários;
- estado visual;
- navegação;
- feedback ao usuário.

### Casos de uso
Responsável por:
- orquestrar fluxos de negócio;
- chamar repositórios;
- validar regras de experiência;
- manter legibilidade das ações principais.

Exemplos:
- criarSolicitacao
- editarSolicitacao
- cancelarSolicitacao
- assumirSolicitacao
- concluirSolicitacao
- cadastrarArquivo
- atualizarArquivo
- removerArquivo

### Repositórios
Responsável por:
- encapsular acesso a Firestore e Storage;
- centralizar consultas;
- esconder detalhes do SDK do restante da aplicação.

### Serviços Firebase
Responsável por:
- inicialização do app Firebase;
- configuração de Auth, Firestore e Storage;
- integração com emuladores, quando aplicável.

## Diretrizes de implementação
- preferir funções pequenas e específicas;
- centralizar consultas por entidade em repositórios;
- evitar abstrações genéricas cedo demais;
- evitar “framework interno” dentro do projeto;
- estruturar por domínio real, não por categorias excessivamente abstratas;
- código autoexplicativo: nomes claros, bem indentado, sem comentários desnecessários; comentário só para o porquê não óbvio;
- sem overengineering (YAGNI): nada de abstração, opção ou camada sem uso real hoje;
- regras de escopo e autorização no servidor ficam em um único ponto (`functions/usuarios/escopo.js`); a UI nunca é a barreira;
- toda tela com dados trata carregando, erro e vazio; quando a sessão termina, a tela sai da rota (login) em vez de ficar em branco;
- chamadas a callables no cliente têm timeout explícito (`repositorioUsuarios.js`: `TEMPO_LIMITE_MS`).

## Decisões contra overengineering
Não criar no início:
- camada de domínio formalista desnecessária;
- sistema de eventos interno complexo;
- serviço universal de arquivos multiuso super abstrato;
- máquina de estados completa se transições simples resolverem;
- backend espelho do que já está protegido por regras.

## Quando novas Cloud Functions podem entrar
Somente se surgir necessidade real de:
- rotinas agendadas;
- integrações externas;
- operações privilegiadas fora do alcance confortável das regras;
- saneamento automatizado recorrente.

## Camada de infraestrutura de arquivos
Integrações externas e recursos de plataforma são acessados por uma camada de
infraestrutura isolada.

### Diretriz
A UI não fala diretamente com o SDK de arquivos. Os casos de uso consomem uma
interface estável; a infraestrutura concentra o acesso ao Cloud Storage.

### Implementação única
As operações de arquivo têm uma única implementação real (SDK do Storage). O
destino — emulador em desenvolvimento, Cloud Storage real em produção (Billing
ativo) — é selecionado por `VITE_APP_MODE`, de forma central, sem bifurcação
espalhada pela UI nem contrato diferente por ambiente.

### Proibição
- o modo emulador nunca toca produção: sem chave real em desenvolvimento (valores fixos `emulador-local`) e sem gtag, FCM ou Analytics fora de `VITE_APP_MODE=producao`;
- não espalhar seleção de ambiente dentro de componentes visuais;
- não duplicar regra de negócio por causa da infraestrutura;
- não variar o contrato de arquivos entre ambientes.

## Diretrizes para o Kiro
Ao gerar arquitetura ou código:
- respeitar a estrutura de pastas sugerida;
- manter separação entre interface, caso de uso e repositório;
- não pular direto para solução complexa;
- não introduzir dependências que compliquem o MVP sem retorno claro;
- sempre justificar nova camada pela dor que ela resolve.

## Resultado esperado
A base do projeto deve nascer pequena, legível, reproduzível e preparada para crescimento controlado.