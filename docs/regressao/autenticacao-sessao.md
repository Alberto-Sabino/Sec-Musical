# Autenticação e sessão

Verificado em 2026-12-29, emuladores com callables reais.

| ID | Cenário | Esperado | Resultado |
| --- | --- | --- | --- |
| AUT-01 | Login com `preset-master` | Vai para `/`; home com nome, cargo, setor | OK |
| AUT-02 | Primeiro acesso de conta criada pelo módulo Usuários (senha `senha123`) | Redireciona para `/alterar-senha`; acessar `/usuarios` pela URL volta para `/alterar-senha` | OK |
| AUT-03 | Trocar a senha no primeiro acesso | Sessão encerrada e volta ao `/login`; novo login com a senha nova entra em `/` | OK |
| AUT-04 | Login de usuário desativado | Permanece no login com "E-mail ou senha inválidos." | OK |
| AUT-05 | Sessão aberta, outro gestor altera permissões do usuário | Em até 5 s o usuário vai para `/login` com "Sua sessão foi encerrada por uma alteração no seu acesso." | CORRIGIDO. A tela ficava aberta, vazia ("—") e sem mensagem; `App.vue` agora redireciona quando `estado.autenticado` vira falso numa rota protegida |
| AUT-06 | Sessão aberta, documento `usuarios/{uid}` apagado | Mesmo comportamento de AUT-05 | OK (depois da correção de AUT-05) |
| AUT-07 | Sessão aberta, outro gestor desativa o usuário | Mesmo comportamento de AUT-05 | OK |
| AUT-08 | Conta existe no Auth e não tem `usuarios/{uid}` | Login mostra "Sua conta não possui contexto operacional válido."; recarregar `/` leva ao login | CORRIGIDO. A leitura do documento falhava com permission-denied, a sessão nunca terminava de inicializar e o app ficava em branco, sem mensagem; `usarSessao.js` trata a falha e libera `inicializando` |
| AUT-09 | Conta com documento inativo ou sem setor | Mensagem do motivo no login | PENDENTE |
| AUT-10 | Logout em uma aba com outra aba aberta | A outra aba vai para `/login` | PENDENTE |
| AUT-11 | Esqueci minha senha e redefinição | Fluxo completo | PENDENTE |
