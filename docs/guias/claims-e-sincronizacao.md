# Custom Claims e sincronização (Spec 17)

Como o Secretaria Musical autoriza acesso no **Cloud Storage** usando **Custom Claims**
do Firebase Auth, como provisioná-los e como depurar.

> Firestore continua autorizando via documento `usuarios/{uid}` (as regras do
> Firestore leem o Firestore). As **Storage Rules** não leem o Firestore, por isso
> dependem dos **claims** no token.

---

## 1) Quais claims existem

Fonte de verdade: documento `usuarios/{uid}`. As claims espelham:

| Claim          | Tipo            | Origem (`usuarios/{uid}`) | Significado                          |
| -------------- | --------------- | ------------------------- | ------------------------------------ |
| `ativo`        | `boolean`       | `ativo`                   | `false` → nega tudo no Storage       |
| `ids_setor`    | `array<string>` | `ids_setor`               | setores aos quais o usuário pertence |
| `caps`         | `array<string>` | `capabilities`            | capabilities concedidas (Spec 22/23) |

A claim `caps` é a lista de strings derivada **exclusivamente** do mapa
`usuarios/{uid}.capabilities` (ausente => `[]`). Capabilities oficiais:
`biblioteca_ler_publicos`, `biblioteca_ler_privados`, `biblioteca_gerenciar_setor`,
`biblioteca_gerenciar_global`, `solicitacoes_criar`, `solicitacoes_ver_proprias`,
`solicitacoes_ver_setor`, `solicitacoes_agir_setor`, `usuarios_ver`,
`usuarios_gerenciar`. Ausência de uma capability = não permitido. Não há mais
`nivel_acesso`/`admin_global` no token (removidos no hard cut da Spec 23).

As Storage Rules (`storage.rules`) usam esses claims via `temCap(cap)` (membership
em `caps`):

- **Biblioteca por setor** (`biblioteca/{id_setor}/nivel_1|nivel_2/...`):
  - leitura: `biblioteca_ler_publicos` (nivel_1) / `biblioteca_ler_privados` (nivel_2) + pertencer ao setor;
  - escrita/remoção: `biblioteca_gerenciar_setor` + pertencer ao setor.
- **Biblioteca global** (`biblioteca_global/nivel_1|nivel_2/...`):
  - leitura: `biblioteca_ler_publicos` (nivel_1) / `biblioteca_ler_privados` (nivel_2);
  - escrita/remoção: `biblioteca_gerenciar_global`.
- **Solicitações** (`solicitacoes/{id_setor}/{id_solicitante}/{id}/resposta.pdf`):
  - leitura: **somente o solicitante** (`request.auth.uid == id_solicitante`) — nem admin lê;
  - escrita/remoção: `solicitacoes_agir_setor` + pertencer ao setor.

Limites: claims têm limite de tamanho no token; manter apenas os campos acima.
Não usar nomes reservados de OIDC (`sub`, `iat`, `iss`, etc.).

---

## 2) Como sincronizar claims (produção)

> **Descontinuado.** A callable `syncClaimsFromUsuario` foi removida do código. Os claims passam a ser gravados pelas callables `usuarios*` (`sincronizarConta`, ao concluir cada operação sensível). Remover a função publicada: `firebase functions:delete syncClaimsFromUsuario --region us-central1`. O texto abaixo é histórico.

A sincronização é feita pela Cloud Function callable **`syncClaimsFromUsuario`**
(`functions/index.js`).

Contrato:

- Entrada: `{ uid: string }`
- Saída: `{ ok: true }` (ou erro padronizado `HttpsError`)
- Autorização: **qualquer admin ativo** pode executar (ver §5, melhoria futura).
- Efeito: lê `usuarios/{uid}` e grava os claims `ativo`, `ids_setor` e `caps`
  (lista de capabilities derivada do mapa `capabilities`).

### Deploy (Billing/Blaze ativo)

```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```

> A Function `syncClaimsFromUsuario` está **publicada e validada em produção**
> (`us-central1`). Billing ativo. Use os comandos acima para redeploys futuros.

### Chamada pelo cliente (admin autenticado)

No frontend existe o wrapper em `src/servicos/repositorios/repositorioAutenticacao.js`:

```js
import {
  sincronizarClaimsUsuario,
  forcarAtualizacaoToken,
} from '@/servicos/repositorios/repositorioAutenticacao'

await sincronizarClaimsUsuario(uidAlvo) // chama a Function
await forcarAtualizacaoToken() // renova o token do usuário atual
```

Quando sincronizar: ao criar o usuário, ao mudar `capabilities`/`ids_setor`/`ativo`,
ou ao revogar acesso (`ativo = false`).

---

## 3) Como forçar o refresh no cliente

Os claims só entram no token quando um token novo é emitido. Para refletir
imediatamente após a sincronização:

```js
import { forcarAtualizacaoToken } from '@/servicos/repositorios/repositorioAutenticacao'
await forcarAtualizacaoToken() // getIdTokenResult(user, true) por baixo
```

A sessão (`src/composables/usarSessao.js`) observa `onIdTokenChanged`, então após o
refresh os derivados `claims`, `idsSetorClaim`, `ativoClaim` se
atualizam sozinhos.

---

## 4) Como depurar (ver claims no token)

No console do navegador, com o usuário logado:

```js
import { getAuth } from 'firebase/auth'
const r = await getAuth().currentUser.getIdTokenResult(true)
console.log(r.claims) // { ativo, ids_setor, caps, ... }
```

Ou inspecione `usarSessao().estado.claims` no app.

---

## 5) Ambiente local (emulador)

O ambiente local usa **a mesma versão** de `storage.rules` de produção (que exige
claims). Por isso o seeder injeta os claims:

```bash
docker compose up -d emuladores
npm run seed:emulador   # cria usuários + setores E injeta claims (ativo/ids_setor/caps)
```

O seeder chama o endpoint REST `accounts:update` do Auth emulator (o mesmo que o
Admin SDK usa), sem precisar do Admin SDK no host. Se recriar usuários, rode o seed
novamente para reinjetar os claims.

> Como ainda não há piloto implantado, os dados locais podem ser descartados e
> recriados do zero (sandbox). Ver `docs/guias/setup-local.md`.

---

## 6) Melhoria futura (registrada — não implementada nesta spec)

**(Implementado na Spec 27.)** `syncClaimsFromUsuario` agora exige `usuarios_gerenciar` no
documento atual do executor, alvo integralmente no escopo e ausência de operação
pendente, e grava auditoria. O texto abaixo é o histórico da proposta original: antes
da Spec 27, **qualquer admin ativo podia sincronizar qualquer uid**. Melhoria
proposta para spec futura: exigir interseção entre os `ids_setor` do admin
executor e os `ids_setor` do uid alvo, de modo que um admin só sincronize usuários
dos setores que ele administra. Impacto: reduz superfície de abuso entre setores.

---

## 7) Presets, personalização manual e criação de usuários (Spec 26)

**Presets.** `src/enums/presets.js` define cinco mapas iniciais de capabilities
(`master`, `admin`, `subadmin`, `user`, `readonly`; matriz em
`docs/specs/spec-26-presets-capabilities.md` §3). Um preset é **copiado** para
`usuarios/{uid}.capabilities`; o nome do preset **não é gravado** no usuário nem nos
claims, e alterar a definição de um preset não muda usuários existentes. Os claims
(`ativo`, `ids_setor`, `caps`) derivam sempre do mapa efetivo, nunca de cargo ou preset.

**Personalização manual (usuário existente).** Não há interface (gestão de usuários é
a futura A2). Procedimento autorizado, no Console/Cloud Shell:

1. Editar `capabilities` do `usuarios/{uid}` usando **apenas** as chaves oficiais, com
   valores booleanos (chave ausente = `false`).
2. Sincronizar os claims (§2: callable `syncClaimsFromUsuario`).
3. O usuário precisa renovar o token (§3: sair e entrar, ou `getIdToken(true)`). O
   Firestore passa a valer na hora; o Storage só obedece ao novo token após o refresh
   (não há revogação instantânea).

> **Descontinuado.** O script `functions/criar-usuario.mjs` foi removido; a criação de usuários é feita pelo módulo de gestão de usuários. O texto abaixo é histórico.

**Script de criação (`functions/criar-usuario.mjs`, não versionado).** Cria somente
contas novas (nunca edita nem apaga existentes). Execução manual no Cloud Shell:

```bash
git clone <repositório> && cd <repositório>/functions && npm ci   # firebase-admin local
cp /caminho/seguro/criar-usuario.mjs .                             # o script não vem no clone
export GOOGLE_CLOUD_PROJECT=<ID_DO_PROJETO>
node criar-usuario.mjs                    # interativo (ou --config dados.json local, fora do git)
```

Desde a Spec 27 o script também grava `sessao_valida_desde: 0` e `operacao_pendente: null`, e um
preset com `usuarios_gerenciar` (`master`) só é criado se `governanca/usuarios` existir
(o contador de gestores é incrementado junto com o documento).

Permissões mínimas: Authentication Admin e Datastore User. O script mostra o projeto
efetivo e exige digitar o ID para confirmar, valida entrada e setores (existentes e
ativos; não cria setores), recusa e-mail já cadastrado ("já está cadastrado; nenhuma
capability ou outro dado foi alterado") e pede confirmação do resumo. A conta nasce
**desabilitada**, grava o documento (`primeiro_acesso: true`) e os claims, verifica
tudo e só então habilita. Falha em qualquer etapa deixa a conta incompleta
**desabilitada**, informa etapa e UID e **não apaga nada**; repetir o script para o
mesmo e-mail apenas recusa. Reparo é procedimento separado, explícito e autorizado.
Códigos de saída: 0 concluído ou e-mail já cadastrado; 1 cancelado/erro antes de
gravar; 2 parcial ou ambíguo.

> **Risco da senha provisória.** A senha inicial é `senha123` (pública e comum). Quem
> souber o e-mail pode entrar antes do dono; a troca obrigatória no primeiro acesso não
> elimina isso. Crie a conta só quando puder comunicar o acesso em seguida, por canal
> apropriado, e desative a conta ou redefina a senha se houver suspeita de acesso
> indevido. A senha não é impressa, registrada em log nem gravada em documento.
