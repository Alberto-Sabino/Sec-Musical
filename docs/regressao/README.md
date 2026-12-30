# Cenários de regressão

Um arquivo por módulo. Cada cenário tem identificador estável, pré-condição, passos, resultado esperado e o último resultado verificado no navegador. Base para a futura regressão automatizada.

Ambiente: `npm run dev` (modo `emulador`), emuladores no Docker (`docker compose up emuladores`), `npm run seed:emulador`. Contas do seed: `preset-<nome>@exemplo.com`, senha `senha123` (`master`, `admin`, `subadmin`, `user`, `readonly`, `personalizado`).

Resultado: `OK` passou, `CORRIGIDO` falhou e foi corrigido, `ABERTO` falha conhecida, `PENDENTE` ainda não executado.

| Módulo | Arquivo |
| --- | --- |
| Autenticação e sessão | `autenticacao-sessao.md` |
| Usuários (Specs 27 e 28) | `usuarios.md` |
| Acesso por rota e perfil | `acesso-rotas.md` |
| Ambiente local sem produção | `ambiente-local.md` |

## Limites conhecidos, documentados e não corrigidos

Casos de corrida que dependem de duas pessoas agindo ao mesmo tempo. Ficam como estão. Descrevem o comportamento pelo desenho do código; nenhum foi reproduzido no navegador.

- **Edição simultânea:** se outro gestor altera o mesmo usuário enquanto o formulário está aberto, o servidor recusa o salvamento por conflito de versão e a tela oferece recarregar. Nada é sobrescrito em silêncio.
- **Sessão encerrada com formulário preenchido:** o usuário vai para `/login` e perde o que digitou. A alteração de acesso que encerra a sessão vale mais que o rascunho.
- **Ação em andamento quando a sessão termina:** a operação já enviada ao servidor conclui; a resposta chega a uma tela que já saiu da rota e é descartada. O resultado fica na auditoria.
- **Detalhes de usuário apagado entre a lista e o clique:** a mensagem é a genérica "Não foi possível carregar os dados."
