# Acesso por rota e perfil

Varredura de 13 rotas por perfil do seed, em 2026-12-29. Sem erros de console nem exceções.

| ID | Cenário | Esperado | Resultado |
| --- | --- | --- | --- |
| ROT-01 | `master`: `/`, `/perfil`, `/biblioteca*`, `/solicitacoes`, `/fila`, `/usuarios` | Todas abrem | OK |
| ROT-02 | `master`, `admin`, `subadmin`: `/solicitacoes/nova` | Voltam para `/` (sem criar solicitação) | OK |
| ROT-03 | `admin`, `subadmin`: `/usuarios` | Voltam para `/` | OK |
| ROT-04 | `user`: `/biblioteca/novo`, `/fila`, `/usuarios` | Voltam para `/` | OK |
| ROT-05 | `readonly`, `personalizado`: `/biblioteca/novo`, `/solicitacoes*`, `/usuarios` | Voltam para `/` | OK |
| ROT-06 | `/solicitacoes/inexistente` e `/fila/inexistente` | "Não foi possível carregar a solicitação." | OK |
| ROT-07 | `/biblioteca/inexistente/editar` com perfil que edita arquivos | Mensagem de erro e sem formulário editável | CORRIGIDO. Mostrava o formulário de edição vazio e a mensagem só no fim dele; agora a página mostra apenas "Não foi possível carregar o arquivo." (`PaginaArquivoForm.vue`) |
| ROT-08 | Seletor de setor do `readonly` (6 setores): trocar, recarregar, setor salvo inválido no `localStorage` | Setor persiste; setor inválido cai para um setor vinculado | PENDENTE. A tentativa desta rodada usou o filtro de tipo, não o seletor |
| ROT-09 | Biblioteca: download de item público e privado | Arquivo baixa conforme a permissão | PENDENTE (seed sem arquivos) |
