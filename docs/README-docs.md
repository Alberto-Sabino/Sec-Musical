# Índice da documentação — Secretaria Musical MVP

Mapa da pasta `docs/`. A documentação registra as decisões, o contrato do
domínio e a evolução das specs.

> **Estado vivo** (o que está entregue, publicado e pendente): ver
> [`decisoes/status-execucao.md`](decisoes/status-execucao.md). É o único lugar onde
> esse estado é mantido; os demais documentos apontam para ele.

---

## Estrutura da pasta

```
docs/
  README-docs.md            ← este índice
  master/                   ← documento técnico mestre (fonte de verdade do produto)
  steering/                 ← guardrails permanentes (01 a 05)
  specs/                    ← specs de domínio e de execução (01 a 28, contínuas)
  guias/                    ← runbooks e referências operacionais
  decisoes/                 ← decisões de UX/código e status de execução
```

---

## Precedência e ordem de leitura

A ordem de precedência (mestre → steering → spec mais específica → estado vivo →
código), a ordem obrigatória de leitura e a regra de parar diante de conflito
ficam no [`README.md`](../README.md) da raiz, seções "Fonte de verdade" e "Ordem
obrigatória de leitura". Para subir o ambiente, comece por `guias/setup-local.md`.

---

## master/

- `documento-tecnico-mestre-portal-musical-mvp.md` — visão técnica do produto,
  contrato de dados, arquitetura Vue + Firebase e limites do MVP.

## steering/

Guardrails permanentes (ler antes de qualquer implementação):

- `steering-01.md` — Produto e limites do MVP
- `steering-02.md` — Arquitetura Vue + Firebase
- `steering-03.md` — Dados, autorização e segurança
- `steering-04.md` — Design system base e UX mobile-first
- `steering-05.md` — Protocolo de uso do Kiro

## specs/

Numeração contínua. **01 a 08** são as specs base de domínio (contrato funcional
e técnico, permanecem válidas como referência). **09 em diante** são execução e
evoluções.

| Spec | Tema |
|------|------|
| 01 | Fundação técnica, ambiente e estrutura inicial |
| 02 | Autenticação, sessão e contexto do usuário |
| 03 | Design system base e layout mobile-first |
| 04 | Biblioteca — consulta, listagem, filtro e download |
| 05 | Biblioteca admin — cadastro, edição, remoção e auditoria |
| 06 | Solicitações do usuário — criação, acompanhamento, edição, cancelamento |
| 07 | Solicitações admin — fila, tratamento, comentário, anexo final, conclusão |
| 08 | Segurança, auditoria e testes críticos |
| 09 | Execução operacional da Sprint 1 |
| 10 | Execução operacional da Sprint 2 |
| 11 | Melhoria de infraestrutura local (flag `VITE_APP_MODE`, fim do mock) |
| 12 | Ajustes de tipos e campo `comum_congregacao` |
| 13 | Shell autenticado e orientação global |
| 14 | Biblioteca — nova descoberta, busca e metadados |
| 15 | Solicitações — filtros, listagem, paginação e linearidade |
| 16 | Autenticação — senha e perfil do usuário |
| 17 | Custom Claims + hardening de rules + sync via Cloud Functions |
| 18 | Biblioteca Global (escopo global\|setor) + `admin_global` |
| 19 | UI Motion (animações leves e padronizadas) |
| 20 | Primeiro acesso — troca obrigatória de senha (flag `primeiro_acesso`) |
| 21 | Solicitações — auditoria `anexo_visualizado` (após download com sucesso) |
| 22 | Capabilities & Claims — `usuarios.capabilities` + claim `caps[]` (legado mantido) |
| 23 | Hard cut — remove `nivel_acesso`/`admin_global`; `cargo` + `arquivo_privado`; capabilities/caps como única base |
| 24 | Hardening de Storage Rules (extensão no path + nível válido) + testes anti-bypass + consistência de seeds |
| 25 | FCM Web (notificações) por FID + envio server-side por Cloud Functions — implementada e validada localmente; publicação e smoke test pendentes |
| 26 | Presets de capabilities (`master`, `admin`, `subadmin`, `user`, `readonly`), setor ativo por vínculo, experiência somente leitura e script operacional de criação de usuários — implementada e validada localmente; publicação e aceite funcional pendentes |
| 27 | Fundação segura para gestão de usuários (server-side, auditoria, barreira de sessão) — implementada e validada localmente; sem interface; publicação e validação em produção pendentes |
| 28 | Interface do módulo de gestão de usuários (lista ordenável, detalhes, edição, criação, ativar/desativar) — implementada e validada localmente, sem validação no navegador; publicação pendente |
| 29 | Otimização de performance e economia de cotas do Firestore (listas, cache, busca) — rascunho para refinamento; nenhuma ação decidida |

## guias/

Runbooks e referências operacionais:

- `setup-local.md` — como rodar o projeto localmente (emuladores via Docker, seeds, testes).
- `guia-publicacao-piloto.md` — runbook de publicação e ativação do Billing (deploys restantes).
- `gestao-usuarios-operacao.md` — fundação de gestão de usuários (Spec 27): contrato, runbooks (bootstrap, operação pendente), ordem de publicação, IAM, rollback e limites.
- `guia-publicacao-v2.md` — roteiro da publicação da Spec 25 (notificações FCM) e do upgrade de base: regressão local, console, deploy, teste em produção e reversão.
- `claims-e-sincronizacao.md` — Custom Claims do Storage: o que são, como sincronizar e depurar.
- `analytics-eventos.md` — eventos GA4, parâmetros e relatórios sugeridos.
- `piloto-seed-dados.md` — estrutura exata dos documentos iniciais (contrato de dados).
- `piloto-indicadores.md` — indicadores simples para acompanhar o piloto.

## decisoes/

- `decisoes-ux.md` — decisões de UX e de código do ciclo de polimento (o "porquê").
- `status-execucao.md` — **estado vivo**: histórico por lote, specs aplicadas e pendências.

---

> As Specs 09 (Sprint 1) e 10 (Sprint 2) descrevem os lotes de execução e estão
> concluídas; novas evoluções entram como specs próprias (padrão das Specs 11 a 29).

---

## Regra de manutenção

Se uma decisão funcional ou técnica mudar: atualizar primeiro a spec mais
específica afetada, refletir no documento mestre/steering se necessário e
registrar o resultado em `decisoes/status-execucao.md`. Não deixar a documentação
afirmar algo que o código ou o estado de produção não sustentem.
