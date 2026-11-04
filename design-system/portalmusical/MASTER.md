# Design System — Secretaria Musical (MASTER)

> Fonte única de verdade visual do projeto. Documenta o design system **existente**;
> não é uma proposta nova. Código-fonte dos tokens: `src/componentes/tokens.css`.
> Origem das regras: `docs/specs/spec-03-design-system-base.md` e `docs/specs/spec-19-UI-motion.md`.
>
> Hierarquia: `pages/<pagina>.md` (se existir) sobrescreve este arquivo apenas no que divergir.
> Se `tokens.css` e este documento divergirem, `tokens.css` vence e este arquivo deve ser atualizado.

## 1. Identidade e princípios

- Estilo: funcional, limpo, mobile-first. Próximo de "Minimalism & Swiss Style", sem ornamentos.
- Princípios (Spec 03): simplicidade, clareza, legibilidade no celular, consistência entre módulos,
  mínimo atrito em tarefas recorrentes, **visual funcional antes de sofisticado**.
- Escopo enxuto: o design system cresce só a partir de necessidades reais das telas do MVP.
- Stack: Vue 3 (SFC + `<style scoped>`), CSS puro com custom properties. **Sem** Tailwind,
  sem biblioteca de componentes, sem biblioteca de animação, sem fontes externas.

## 2. Tokens

Sempre referenciar via `var(--token)`. Nunca usar hex/px soltos quando houver token equivalente.

### 2.1 Cores

| Papel | Token | Valor |
|---|---|---|
| Primária | `--cor-primaria` | `#2456c4` |
| Primária (hover/pressionado) | `--cor-primaria-escura` | `#1b419a` |
| Primária (fundo suave/seleção) | `--cor-primaria-clara` | `#e8effb` |
| Texto | `--cor-texto` | `#1c2430` |
| Texto secundário | `--cor-texto-suave` | `#5b6674` |
| Borda | `--cor-borda` | `#d5dbe3` |
| Fundo da página | `--cor-fundo` | `#f6f8fb` |
| Superfície (cards, inputs, modais) | `--cor-superficie` | `#ffffff` |

Estados (sempre em par texto + fundo):

| Estado | Texto | Fundo |
|---|---|---|
| Sucesso | `--cor-sucesso` `#1f7a4d` | `--cor-sucesso-fundo` `#e4f4ec` |
| Erro | `--cor-erro` `#b3261e` | `--cor-erro-fundo` `#fbe7e6` |
| Alerta | `--cor-alerta` `#9a6a00` | `--cor-alerta-fundo` `#fbf1dc` |
| Info | `--cor-info` `#1b56a4` | `--cor-info-fundo` `#e6f0fb` |

Desabilitado (padrão único de formulário): `--cor-desabilitado-fundo` `#eceff3`,
`--cor-desabilitado-texto` `#9aa4b2`, `--cor-desabilitado-borda` `#d5dbe3`.

Status de solicitação (estáveis, usados por `BadgeStatus`):

| Status | Texto | Fundo |
|---|---|---|
| Em aberto | `--status-em-aberto` | `--status-em-aberto-fundo` |
| Em andamento | `--status-em-andamento` | `--status-em-andamento-fundo` |
| Concluída | `--status-concluida` | `--status-concluida-fundo` |
| Cancelada | `--status-cancelada` | `--status-cancelada-fundo` |

### 2.2 Tipografia

- Família: `--fonte-base` = `system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif` (fontes do sistema, sem webfont).
- Escala: `--fonte-tamanho-sm` 13px · `--fonte-tamanho-md` 15px (base do `body`) ·
  `--fonte-tamanho-lg` 18px · `--fonte-tamanho-xl` 22px.
- Não criar novos tamanhos; escolher o mais próximo da escala.

### 2.3 Espaçamento, raios e sombra

- Espaço: `--espaco-xs` 4 · `--espaco-sm` 8 · `--espaco-md` 16 · `--espaco-lg` 24 · `--espaco-xl` 32 (px).
  `--espaco-md` é o padrão para padding de cards e gaps entre blocos.
- Raios: `--raio-sm` 6 · `--raio-md` 10 · `--raio-lg` 14 (px).
- Sombra: apenas `--sombra-card` (`0 1px 3px rgba(28,36,48,.08)`). Elevação é sutil; não adicionar sombras novas.

### 2.4 Motion (Spec 19)

- Durações: `--dur-1` 120ms (micro) · `--dur-2` 180ms (padrão) · `--dur-3` 240ms (ênfase leve).
- Easing: `--ease-standard` / `--ease-emphasized` (`cubic-bezier(0.2, 0, 0, 1)`).
- Distâncias: `--motion-y` 6px, `--motion-scale` 0.98.
- Classes prontas para `<Transition>`: `fade`, `fade-slide-up`, `modal-pop`, `route-fade` (só entrada).
- Regras: animar **somente** `opacity` e `transform`; sem layout shift; sem loops/parallax;
  motion seletivo e decorativo; `prefers-reduced-motion` já tratado globalmente em `tokens.css`.

## 3. Componentes base (`src/componentes/`)

Reutilizar antes de criar. Nova tela = composição destes componentes.

| Componente | Uso / API principal |
|---|---|
| `BaseBotao` | `variante`: `primario` (padrão) · `secundario` · `destrutivo` · `destrutivo-sutil`; `carregando`, `disabled`, `bloco` (largura total), `type` |
| `BaseInput` / `BaseSelect` / `BaseTextarea` | `v-model`, `rotulo`, `placeholder`, `erro` (mensagem inline), `disabled`; select usa `opcoes: [{ valor, rotulo }]` |
| `UploaderArquivo` | `rotulo`, `accept` (padrão `.pdf`), `textoPadrao`, `hint`, `erro`, `disabled`; emite `selecionar` |
| `BaseCard` | superfície padrão (fundo, borda, raio, sombra) |
| `ContainerPagina` | largura/padding de conteúdo de página |
| `CabecalhoPagina` | `titulo`, `subtitulo`, `voltar` (`null` = decide pelo módulo) |
| `BarraInferior` | navegação inferior do shell autenticado (mobile) |
| `BadgeStatus` | `status` da solicitação → tokens `--status-*` |
| `MensagemFeedback` | `tipo`: `sucesso` · `erro` · `alerta` · `info` |
| `EstadoCarregando` | `texto` (padrão "Carregando...") |
| `EstadoVazio` | `titulo`, `descricao` |
| `ModalConfirmacao` | `aberto`, `titulo`, `mensagem`, `rotuloConfirmar/Cancelar`, `destrutivo`, `carregando`; emite `confirmar`/`cancelar`; acessível via `usarModalAcessivel` |
| `PaginacaoLista` | `pagina`, `totalItens`, `porPagina` (15) |
| `FiltrosSolicitacoes` | filtros por `status[]` e `tipo` |
| `icones/IconeBase` + `Icone*` | ícones SVG inline; novos ícones estendem `IconeBase` |

## 4. Layout e padrões

- Mobile-first; breakpoint principal **600px** (mesmo do utilitário `.acoes-responsivas`).
- `.acoes-responsivas`: no mobile, botões empilhados em largura total; ≥600px, lado a lado à direita
  (ação primária/destrutiva à direita).
- Formulários diretos, poucos campos visíveis, erro inline no próprio campo.
- Listagens simples e escaneáveis, filtros objetivos, paginação com `PaginacaoLista`.
- Estados sempre explícitos: carregando (`EstadoCarregando`), vazio (`EstadoVazio`),
  erro/sucesso (`MensagemFeedback`), confirmação destrutiva (`ModalConfirmacao destrutivo`).
- Formulários de edição: evitar o flash "vazio → carregando → preenchido" (Spec 19, §9.2).

## 5. Regras de consistência

- A mesma ação tem a mesma aparência em todo o app (mesma `variante` de `BaseBotao`).
- Status iguais usam o mesmo badge e as mesmas cores.
- Feedback de erro/sucesso sempre via `MensagemFeedback`.
- Upload/download com comportamento previsível (`UploaderArquivo`).
- Telas admin e de usuário variam no conteúdo, não na linguagem visual.

## 6. Acessibilidade

- Foco visível global via `:focus-visible` (outline 2px `--cor-primaria`, offset 2px). Não remover.
- Contraste medido (WCAG 2.x) dos pares atuais:

| Par | Razão | Situação |
|---|---|---|
| texto / fundo | 14.68 | AA ✔ |
| texto-suave / fundo · superfície | 5.49 · 5.84 | AA ✔ |
| branco / primária | 6.56 | AA ✔ |
| primária / primária-clara | 5.67 | AA ✔ |
| sucesso · erro · info / fundos | 4.67 · 5.50 · 6.25 | AA ✔ |
| cancelada / fundo | 5.06 | AA ✔ |
| **alerta / alerta-fundo** | **4.22** | **abaixo de 4.5 (AA texto normal)** — afeta badge "Em aberto" e `MensagemFeedback` alerta |
| desabilitado-texto / fundo | 2.19 | isento (elemento desabilitado) |
| **borda / superfície** | **1.39** | **abaixo de 3:1 (WCAG 1.4.11)** para contorno de inputs |

## 7. Pendências conhecidas (não corrigidas ainda)

- `--cor-primaria-fundo` é usado em `src/modulos/biblioteca/DetalheArquivo.vue` mas **não existe** em `tokens.css`
  (cai no fallback `--cor-superficie`). Decidir: trocar por `--cor-primaria-clara` ou criar o token.
- `BaseBotao.vue` usa `#fff` literal; candidato a token (ex.: `--cor-texto-sobre-primaria`).
- Contrastes de alerta e borda da seção 6.

## 8. Como evoluir este design system

1. Preferir reutilizar token/componente existente.
2. Se faltar algo, **estender**: adicionar o token em `tokens.css` seguindo a nomenclatura em português
   (`--cor-*`, `--espaco-*`, `--fonte-*`, `--raio-*`, `--dur-*`) e documentar aqui.
3. Nunca criar sistema de tema paralelo, nova paleta, nova fonte ou nova escala sem decisão explícita.
4. Regras específicas de uma tela vão em `design-system/portalmusical/pages/<pagina>.md`, só com o que diverge.
