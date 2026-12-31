# Notas de revisão

Resultado das verificações de consistência e de completude. Atualizado após a segunda passada, que leu os `.vue`, o `tokens.css`, os composables e os casos de uso principais.

## Inconsistências e riscos encontrados

| # | Onde | Observação | Sugestão |
| --- | --- | --- | --- |
| 1 | `functions/usuarios/criar.js` | `SENHA_PROVISORIA = 'senha123'` é uma constante no código. Toda conta criada pelo módulo nasce com ela, e o seed do emulador usa a mesma senha. O `primeiro_acesso` obriga a troca no primeiro login, mas a janela existe | Já consta como pendência ("senha gerada e e-mail de boas-vindas") em `status-execucao.md`. Tratar antes de usar em produção |
| 2 | Limite de upload da biblioteca | O cliente limita a 2 MB (50 MB só para `metodos`). `storage.rules` aceita até 50 MB para qualquer tipo | Documentado. Quem precisar de limite forte por tipo no servidor terá de mudar as Rules |
| 3 | Cópias entre `src/` e `functions/` | `functions/` repete capabilities (`claims.js`) e rótulos de tipo e status (`notificacoes.js`). Os comentários do código dizem que há teste de paridade para os rótulos. Não encontrei teste que compare as duas listas de capabilities | Confirmar e, se faltar, adicionar um teste de paridade |
| 4 | Auditoria de solicitações e arquivos | O cliente grava o histórico numa segunda escrita, depois da mudança. Se a segunda falhar, a mudança existe sem registro | Comportamento atual. Considerar ao exigir auditoria completa |
| 5 | Histórico git cita "SPEC 29 de performance" | `docs/specs/` e os dois READMEs vão até a Spec 28 | Atualizar os índices quando a Spec 29 for concluída |
| 6 | `firebase-tools` | Imagem dos emuladores usa 16.0.1. `package.json` e a imagem de testes usam 13.29.1 | Já listado como pendência em `status-execucao.md` |
| 7 | `MASTER.md` §7 | `--cor-primaria-fundo` é citado como usado em `DetalheArquivo.vue`, mas não existe em `tokens.css` | Pendência já registrada no MASTER |

Nenhum conflito foi encontrado entre os arquivos de `docs/ia/` e o `CONTRIBUTING.md`, o `README.md` e o código lido.

## Resolvidos

- `functions/criar-usuario.mjs`, `functions/criar-usuario.validacao.mjs`, a callable `syncClaimsFromUsuario` (código e teste de integração), `IconeDetalhes.vue`, `IconeBase.vue`, `ModalUsuario.vue` e os `.gitkeep` de pastas com conteúdo foram removidos. `tests/unit/syncClaims.test.js` virou `extrairClaims.test.js`.
- A função `syncClaimsFromUsuario` publicada em `us-central1` precisa ser apagada à parte (`firebase functions:delete syncClaimsFromUsuario --region us-central1`).

## Pendências novas

- Não há mais ferramenta para ressincronizar claims após edição manual de `ids_setor` ou `capabilities` no Firestore. Só as callables `usuarios*` gravam claims.

## Lacunas restantes

| Área | Situação | Onde buscar |
| --- | --- | --- |
| Interior dos `.vue` | Lidos a lógica (script) e o papel de cada tela. Templates e CSS não foram revisados linha a linha | Os arquivos e o MASTER |
| `PaginaFilaDetalhe`, `PaginaSolicitacaoDetalhe`, `PaginaArquivoForm` | Fluxos resumidos pelos nomes das funções, sem as mensagens e variações de botão | Os arquivos |
| `usuarios.js` e `operacaoUsuario.js` (casos de uso) | Lidos em parte: constantes e payloads. Regras de validação do formulário e avisos de edição só por nome | Os arquivos e `tests/unit/usuariosCasoDeUso.test.js` |
| `usarSessao.js` | Estado, observadores e `pode*` lidos. Detalhe de `login` e `carregarContextoSemFalhar` não | O arquivo |
| `notificacoes.js` (montagem de mensagem e lotes) | Eventos, destinatários e limites lidos. Corpo e título exatos não | O arquivo e a Spec 25 |
| Contrato de dados completo | Derivado das Rules e do código, não do documento mestre | `docs/master/documento-tecnico-mestre-portal-musical-mvp.md` |
| `tests/` | Só a estrutura e os nomes dos arquivos | `tests/unit`, `tests/regras`, `tests/integracao` |
| Publicação e IAM | Não detalhados | `docs/guias/guia-publicacao-v2.md`, `gestao-usuarios-operacao.md` |

## Recomendações

1. Resolver o item 1 (senha provisória) antes de novas mudanças no módulo de usuários.
2. Ao fechar a Spec 29, atualizar `README.md`, `docs/README-docs.md` e esta documentação.
3. Manter `AGENTS.md` curto. Detalhe novo vai para `docs/ia/` e o `AGENTS.md` só aponta.
4. Apontar para `status-execucao.md` em vez de copiar estado ou contagens.

## Observação sobre a estrutura

O procedimento previa subdiretórios para os artefatos. Foram dispensados: são poucos arquivos e uma pasta plana é mais simples de navegar.
