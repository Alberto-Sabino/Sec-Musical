# Ambiente local sem produção

| ID | Cenário | Esperado | Resultado |
| --- | --- | --- | --- |
| AMB-01 | Navegar pelo app em modo emulador | Requisições só para `localhost` (5173, 9099, 8080, 5001, 9199) | CORRIGIDO. `index.html` carregava `googletagmanager.com` com o ID real de produção; o bloco agora só entra no build com `VITE_APP_MODE=producao` (`vite.config.js`) |
| AMB-02 | `.env` só com `VITE_APP_MODE=emulador` | App funciona; `apiKey`, `appId` etc. valem `emulador-local` | OK |
| AMB-03 | `npm run build` (modo emulador) não leva o gtag; `build --mode prod` leva | Verificado por `grep` no `dist/index.html` | OK |
| AMB-04 | FCM em modo emulador | `suportado()` falso; nenhuma chamada ao Firebase Installations | OK (por código); PENDENTE no navegador |
| AMB-05 | Callables no emulador de Functions | `usuariosListar` responde com dados | OK com `firebase-tools` 16.0.1 e JRE 25 |
| AMB-06 | Favicon | Todos os `<link rel="icon">` apontam para arquivos que existem | CORRIGIDO. A referência ao SVG inexistente saiu do `index.html`; ficam os PNGs |
| AMB-07 | Campos de senha e e-mail do login e da troca de senha | `autocomplete` correto (`username`, `current-password`, `new-password`); sem aviso do Chrome | OK |
