# Usuários (Specs 27 e 28)

Perfil: `preset-master` (setores cachoeira, cruzeiro, queluz no seed atual). Verificado em 2026-12-29 com as callables reais no emulador (`firebase-tools` 16.0.1).

| ID | Cenário | Esperado | Resultado |
| --- | --- | --- | --- |
| USR-01 | Abrir `/usuarios` | Tabela com 13 usuários, ordenada por Nome; `aria-sort` no cabeçalho ativo; "Anterior" e "Próxima" desabilitadas | OK |
| USR-02 | Ordenar por Cargo, Situação e Nome, nos dois sentidos | Ordem do servidor muda; `aria-sort` acompanha; uma coluna ordenada por vez | OK |
| USR-03 | Usuário com setor extra fora do escopo do gestor | Aparece na lista com botão de detalhes e pode ser editado; o detalhe mostra todos os setores | PENDENTE (regra revisada em 2026-12-29; cobertura por teste de integração) |
| USR-04 | "Ver detalhes" | Modal com campos, setores somente leitura (texto), permissões; "Salvar alterações" desabilitado até haver mudança | OK |
| USR-05 | Alterar cargo e uma permissão e salvar | Confirmação lista "Cargo" e "Permissões ativadas"; avisa que a sessão será encerrada; "Alterações salvas."; linha atualizada | OK |
| USR-06 | Efeito no servidor da edição | `usuarios/{uid}` com novo cargo e capabilities; `sessao_valida_desde` atualizado; claims do Auth atualizados; duas entradas em `auditoria` (`aplicada`, `concluida`); `operacao_pendente` nulo | OK |
| USR-07 | Novo usuário: enviar vazio | Erros por campo, "Selecione pelo menos um setor."; modal permanece aberto | OK |
| USR-08 | Novo usuário: escolher o modelo "Usuário" | Switches viram: ver públicos, criar solicitações, ver próprias | OK |
| USR-09 | Novo usuário: confirmar | Resumo com nome, e-mail, celular, comum, cargo, setores e permissões; "Usuário criado. Ele deverá trocar a senha no primeiro acesso."; aparece na lista | OK |
| USR-10 | E-mail já em uso | "Este e-mail já está em uso por outro usuário."; modal permanece aberto | OK |
| USR-11 | Escape com alterações no formulário | Abre "Descartar alterações" sobre o modal; Escape não fecha tudo de uma vez | OK |
| USR-12 | Desativar usuário | Confirmação; "Usuário desativado."; linha "Inativo" | OK |
| USR-13 | Reativar usuário | Confirmação "A senha não é redefinida"; usuário volta a entrar | OK |
| USR-14 | Usuário sem permissão de gerenciar abre `/usuarios` | Volta para `/` | OK |
| USR-15 | Falha da lista (rede, 500, 403) | "Não foi possível carregar a lista de usuários." com "Tentar novamente" | OK |
| USR-16 | Callable da lista sem resposta | Mensagem de erro após um tempo limite razoável | CORRIGIDO. Ficava em "Carregando usuários..." por 70 s (padrão do SDK); `repositorioUsuarios.js` agora usa limite de 20 s |
| USR-17 | Falha ao carregar detalhes (rede, 404) | "Não foi possível carregar os dados." com "Tentar novamente" | OK. O 404 usa a mesma mensagem genérica |
| USR-18 | Detalhes sem resposta | Erro após tempo limite | CORRIGIDO (mesma causa de USR-16) |
| USR-19 | Usuário com apenas `usuarios_ver` | Lista sem coluna "Ações" e sem "Novo usuário" | PENDENTE |
| USR-20 | Paginação com mais de uma página | "Próxima" e "Anterior" mantêm a ordenação | PENDENTE (seed tem 13 usuários) |
| USR-21 | Conflito de versão e resultado incerto | Mensagens e "Consultar estado" / "Tentar concluir" | PENDENTE (só cobertos por teste de integração) |
| USR-22 | Tela estreita (375 px) | Tabela e modais sem corte | PENDENTE |
| USR-23 | `prefers-reduced-motion` | Sem animações | PENDENTE |
| USR-24 | Novo usuário: seletor de setores | Só os setores do gestor; ao menos um obrigatório | PENDENTE |
| USR-25 | Editar usuário: não há controle de setores | Setores aparecem só como texto no bloco de informações | PENDENTE |
| USR-26 | `preset-master` não vê `preset-personalizado` na lista; `preset-master-b` vê os dois | Escopo por interseção com o seed | PENDENTE |
