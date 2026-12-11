# Fluxos comuns do frontend

Receitas operacionais para quem mantém o app (Android, iOS e web, uma base
de código só). Interface: [`interface.md`](interface.md). Arquitetura:
[`arquitetura.md`](arquitetura.md). Testes: [`testes.md`](testes.md).

## Ambientes

| Arquivo | Usado por | Aponta para |
|---|---|---|
| `.env` (não versionado; modelo em `.env.example`) | `npm run web`, `npm run android` (desenvolvimento) | o que você quiser; normalmente Supabase local + `http://127.0.0.1:8000` |
| `.env.production` (versionado) | builds de release (APK, EAS Build), `scripts/update.sh` (EAS Update) e, como reserva, o Vercel | Supabase de produção + backend no Render |

Variáveis lidas pelo app (todas `EXPO_PUBLIC_*`, embutidas no bundle na hora
do build):

| Variável | Para que serve | Padrão |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | cliente Supabase, URL das imagens dos comunicados e checagem da CSP em `scripts/web-head.mjs`; **sem ela o app falha ao importar `lib/supabase.ts`** | nenhum |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | chave anônima do Supabase | nenhum (falha ao importar) |
| `EXPO_PUBLIC_BACKEND_URL` | backend chamado direto no Android/iOS; destino do proxy do Metro na web em desenvolvimento. Ignorada no site em produção (usa `/api`) | `http://127.0.0.1:8000` |

O site para onde o link de recuperação de senha aponta (pedido do app, só
nativo) não é variável: é `SITE_URL` em [`lib/config.ts`](../lib/config.ts).

Fora do app, o build lê: `EXPO_UPDATES_CHANNEL` (canal; veja "OTA"),
`GOOGLE_SERVICES_JSON` (arquivo do FCM) e `IOS_SEM_PUSH` (tira o recurso de
push do iOS). Veja `app.config.js`.

Tudo que começa com `EXPO_PUBLIC_` vai para dentro do app e é público por
definição (a chave anônima do Supabase depende de RLS, não de sigilo).
Nunca coloque segredos aqui. Em builds de release (`NODE_ENV=production`) o
`.env.production` vale mais que o `.env`; variáveis do shell (ou do Vercel)
valem mais que os dois arquivos.

No navegador, `/api/*` usa a origem do frontend em todos os ambientes. Em
desenvolvimento, o Metro encaminha as chamadas para `EXPO_PUBLIC_BACKEND_URL`
([`scripts/dev-proxy.cjs`](../scripts/dev-proxy.cjs), ligado em
[`metro.config.js`](../metro.config.js)); em produção, o Vercel faz esse
encaminhamento. Assim é possível rodar só o frontend local com os serviços
online existentes, sem adicionar localhost ao CORS de produção. O proxy
preserva o token de cada sessão e o streaming do chat, só encaminha `/api`
(e `/api/...`) e responde 502 com JSON se o backend não responde. Reinicie
`npm run web` depois de alterar a URL do backend ou a configuração do
Metro. No Android/iOS, a URL é usada diretamente.

## Rodar localmente

```bash
npm ci                  # postinstall: KaTeX em public/katex e lib/katex-css.generated.ts
cp .env.example .env    # ajuste Supabase e EXPO_PUBLIC_BACKEND_URL
npm run web             # http://localhost:8081
```

O `postinstall` (`scripts/katex.mjs`) grava duas saídas, ambas ignoradas pelo
git: `public/katex/` (CSS e fontes `.woff2` que a web serve do próprio site) e
`lib/katex-css.generated.ts` (o CSS com as fontes embutidas como data URI, para
o WebView nativo desenhar fórmulas offline). Num clone novo rode `npm ci` (ou
`node scripts/katex.mjs`) antes de `typecheck` e `jest`: sem o arquivo gerado
`lib/katex-nativo.ts` não compila.

Pré-requisitos: Node 22 (o mesmo do CI). O backend precisa estar de pé em
`EXPO_PUBLIC_BACKEND_URL` (veja o repositório do backend) ou aponte para o
de produção. Para Android: Android SDK e emulador ou aparelho; para iOS: Mac
com Xcode. Um build de produção do site, localmente:

```bash
npm run export:web && npx serve dist --single
```

## Android (emulador ou aparelho) com o backend local

```bash
npm run android                      # build debug + Metro; precisa de emulador ou aparelho via USB
adb reverse tcp:54321 tcp:54321      # Supabase local
adb reverse tcp:8000 tcp:8000        # backend local
```

Com os `adb reverse`, o `127.0.0.1` do `.env` funciona dentro do emulador.
Builds debug aceitam HTTP; builds release não.

Para medir desempenho de verdade (blur, rolagem), use um build **release**
apontando para o ambiente local: exporte `EXPO_PUBLIC_BACKEND_URL`,
`EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_ANON_KEY` no shell (eles
vencem os arquivos `.env`), acrescente `android:usesCleartextTraffic="true"`
ao `<application>` de `android/app/src/main/AndroidManifest.xml` e rode o
Gradle. Nunca distribua esse APK: gere o final com `npm run apk:preview`,
que recria `android/` do zero.

```bash
adb shell dumpsys gfxinfo org.turingusp.uspapo reset   # zera as estatísticas
# ... role a tela, abra a gaveta ...
adb shell dumpsys gfxinfo org.turingusp.uspapo | grep -E "Janky|50th|90th"
```

Não envie teclas pelo adb (`input keyevent`, `input text`) durante testes
visuais: elas tiram o Android do modo toque, e ele passa a desenhar o
realce de foco e a rolar a tela até o elemento focado.

## Gerar um APK

```bash
npm run apk:preview
# -> android/app/build/outputs/apk/release/app-release.apk (arm64, canal preview)
```

O script exporta `EXPO_UPDATES_CHANNEL=preview`, regenera `android/` do zero
(`expo prebuild -p android --clean`) e roda
`./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`. Para um
emulador x86_64, rode o Gradle de novo com
`-PreactNativeArchitectures=arm64-v8a,x86_64`. O APK é assinado com a chave
de debug: serve para testes internos, não para a Play Store. Ele lê o
`.env.production` (release) e o `google-services.json` da raiz, se existir
(o arquivo está no `.gitignore`).
Sem `EXPO_UPDATES_CHANNEL=preview`, um APK local escutaria o canal
`production` (o padrão de `app.config.js`).

Alternativa na nuvem: `npx eas-cli build --profile preview` (APK, distribuição
interna, canal `preview`).

> **Não recompile em cima de um `android/` antigo depois de mudar
> configuração.** O Gradle reaproveita o fingerprint calculado no build
> anterior, e o APK passa a recusar os updates novos. Use sempre
> `npm run apk:preview` ou apague
> `android/app/build/generated/assets/createReleaseUpdatesResources/`.

## iPhone (Mac com Xcode, sem conta paga)

Sem o Apple Developer Program, o EAS não assina builds para aparelho; o Mac
assina com um Apple ID gratuito ("Personal Team"). Esse tipo de assinatura
não permite push, então o build sai sem ele (`IOS_SEM_PUSH=1`), vale 7 dias
e só instala nos aparelhos ligados a esse Mac.

```bash
npm ci
export EXPO_UPDATES_CHANNEL=preview IOS_SEM_PUSH=1
npx expo prebuild -p ios --clean
npx expo run:ios --device --configuration Release   # backend de produção (.env.production)
```

Na primeira vez, abra `ios/USPapo.xcworkspace` no Xcode, escolha o seu
Apple ID em *Signing & Capabilities → Team* e, se o Xcode recusar o
bundle id, troque-o só ali (ex.: `org.turingusp.uspapo.<nome>`). No iPhone:
ative *Ajustes → Privacidade e Segurança → Modo de Desenvolvedor* e confie
no certificado em *Ajustes → Geral → VPN e Gerenciamento de Dispositivos*.
Sem aparelho, `npx expo run:ios` (sem `--device`) abre no Simulador.

Instale sempre em **Release** (o comando acima): o JavaScript vai dentro do
app, que abre sem o Mac e recebe os updates do canal. O botão Run do Xcode
compila em **Debug**, que busca o JavaScript no Metro do Mac; sem ele, o app
abre na tela vermelha *"No script URL provided… unsanitizedScriptURLString =
(null)"*, e mesmo com ele tudo roda mais lento (animações incluídas). Para
usar o Xcode, troque antes em *Product → Scheme → Edit Scheme… → Run → Build
Configuration* para **Release**.

## Atualizações OTA (`expo-updates`)

```bash
npm run update:preview -- --message "o que mudou"      # quem tem o APK de teste
npm run update:production -- --message "o que mudou"   # quem instalou pela loja
```

Os dois chamam `sh scripts/update.sh <canal> [flags do eas update]`, que
carrega o `.env.production` e roda
`npx eas-cli update --channel <canal> --environment <canal>`. O carregamento
é necessário porque, com `--environment`, o `eas-cli` ignora arquivos `.env`;
sem ele o bundle sai sem a configuração do Supabase e quebra ao abrir. O
script só aceita `preview` ou `production` como canal (qualquer outro
valor, ou nenhum, imprime o uso e sai com erro 2). A publicação é sempre manual: não há job de CI para
isso.

**Como o app recebe:** `app.json` configura `updates.checkAutomatically:
ON_LOAD` e `fallbackToCacheTimeout: 0`. O app abre na hora com o bundle em
cache, baixa o novo em segundo plano e passa a usá-lo na abertura seguinte.
Em **Configurações** aparece o id do update em uso. Se o bundle novo quebrar
na abertura, o `expo-updates` volta sozinho para a versão anterior.

**Canal:** o binário manda o cabeçalho `expo-channel-name` (definido em
`app.config.js` por `EXPO_UPDATES_CHANNEL`, padrão `production`; o
`eas.json` também fixa `channel` nos perfis `preview` e `production`).
`preview` é dos APKs de teste, `production` das lojas.

**Runtime e fingerprint:** `runtimeVersion` usa a política `fingerprint`: um
hash do projeto nativo. Um update só chega a binários com o mesmo
fingerprint. Para conferir antes de publicar:

```bash
EXPO_UPDATES_CHANNEL=preview npx expo-updates runtimeversion:resolve --platform android
```

O valor tem que ser igual ao do binário instalado. O `eas update` também
mostra o runtime de cada plataforma ao publicar.

**Ordem de lançamento quando o contrato muda:** o OTA chega aos aparelhos na
abertura seguinte e não dá para esperar o backend. Se o app passa a depender
de uma rota, de um campo ou de uma função do banco novos, a ordem é:
1. aplicar no Supabase as migrações do backend das quais o app depende
   (hoje `20261209130000_memoria_rpc`, que cria `memoria_ativar`,
   `memoria_esquecer` e `memoria_limpar`);
2. fazer o deploy do **backend**;
3. só então publicar o OTA.

O OTA atual depende de `GET /api/widget/{tipo}` (tipos `onibus`, `mapa`,
`calendario`, `curriculo`, `requisitos`, `sala`, `avaliacao`, `lugar`), de
`temporario` no corpo de `POST /api/chat`, de o backend criar a conversa e o
turno e gravar a resposta antes do `end` (o app só mantém a escrita de
reserva) e das RPCs de memória. Sem elas os widgets falham, o chat temporário
perde a marca e ligar, desligar ou esquecer a memória falha. Contrato: [contratos.md](contratos.md#chamadas-ao-backend).

**Vai por OTA:** JavaScript e TypeScript, estilos, fontes e imagens usadas
pelo JS (inclusive `assets/mapa/campus.json`).

**Exige binário novo** (muda o fingerprint): dependência com código nativo,
plugins e campos nativos do `app.json` (pacote, scheme, permissões
bloqueadas, `ios.icon`, `adaptiveIcon`...), ícone e splash, `eas.json`,
versão do Expo, opções de plugin (cor da notificação, `granularPermissions`).
Trocar os ícones com `npm run icones` está nessa lista.

**Fora do fingerprint:** scripts npm e `.gitignore`
(`fingerprint.config.js`, `sourceSkips`) e `**/.kotlin/**/*`
(`.fingerprintignore`): o Kotlin 2 escreve sessões de compilação em
`node_modules/*/.kotlin` durante o Gradle local, e sem a exclusão o runtime
do APK recém-compilado deixaria de bater com o do `eas update`.

Para desfazer um update: `npx eas-cli update:republish --group <id anterior>`
(os ids aparecem em `npx eas-cli update:list --branch <canal>`).

## Publicar nas lojas

```bash
npx eas-cli build --profile production --platform android   # AAB, versão incrementada no EAS (autoIncrement)
npx eas-cli submit --profile production --platform android
```

O mesmo vale para `--platform ios` (exige conta Apple Developer; sem ela, use
a receita do iPhone acima). O perfil `production` publica no canal
`production`; `eas.json` não guarda credenciais de loja (`submit.production`
é vazio) e a versão de loja vem do EAS (`appVersionSource: remote`).

## Site (Vercel)

Merge em `main` → o Vercel instala (`npm ci`), gera (`npm run export:web`) e
publica `dist/`. A branch que dispara o deploy é configuração do projeto no
Vercel, não do repositório.

- [`vercel.json`](../vercel.json): `/api/:path*` é reescrito para
  `https://uspapo-backend.onrender.com/api/:path*`; todo o resto cai em
  `/index.html` (SPA); `/_expo/*` tem cache imutável de 1 ano; cabeçalhos de
  segurança: CSP, HSTS, `nosniff`, `Referrer-Policy` e `Permissions-Policy`
  liberando só o microfone.
- A CSP libera o próprio site (`script-src 'self'`, sem scripts inline),
  `style-src 'unsafe-inline'`, imagens do próprio site, `data:`, `blob:`,
  `https://lh3.googleusercontent.com` (avatar do Google) e o Supabase do
  projeto, e `connect-src` só para o site e o Supabase. Qualquer domínio novo
  que o navegador precise acessar (imagens, APIs) tem que entrar lá. Por isso
  imagens de comunicados precisam estar no bucket do Supabase e o KaTeX é
  copiado para `public/katex/` em vez de vir de CDN.
- **Trava da CSP:** [`scripts/web-head.mjs`](../scripts/web-head.mjs) roda
  depois de `expo export`. Se `EXPO_PUBLIC_SUPABASE_URL` está definida e não
  é localhost, ele lê o `connect-src` de `vercel.json` e **falha o build**
  (`exit 1`) quando a origem do Supabase do build não está lá: um site que
  não consegue logar ninguém não vai ao ar. Ao trocar o projeto do Supabase,
  edite a CSP em `vercel.json` (o host aparece em `img-src` e `connect-src`;
  a trava só confere `connect-src`).
- O mesmo script escreve o `<head>` do `dist/index.html` (o app usa
  `web.output: "single"`, então `app/+html.tsx` não vale): `lang="pt-BR"`,
  ícones, manifesto, `theme-color` claro (`#ededf5`) e escuro (`#272830`),
  descrição e o estilo do fundo escuro. É idempotente (marcador
  `<!-- uspapo:head -->`) e troca os `<link rel="icon">` do Expo pelos de
  `public/`.

Ao mudar o domínio ou criar um novo ambiente web:

1. Supabase → Authentication → URL Configuration → *Redirect URLs*:
   `https://<domínio>` e `https://<domínio>/**` (e `uspapofe://**` para o
   app). O app sempre informa o destino (cadastro, Google, redefinir
   senha), e o Supabase só o aceita se estiver nessa lista; senão manda o
   usuário para a *Site URL*. **Não mude a Site URL**: o projeto é
   compartilhado e ela é o link padrão dos emails dos outros serviços do
   Turing (`https://turingusp.com/`).
2. Render → `CORS_ORIGINS` do backend com o domínio novo.
3. Vercel → Settings → Domains.
4. Ajuste a CSP em `vercel.json` se houver hosts novos.

## Notificações push (Firebase)

O push do Android passa pelo FCM. Sem esta configuração o app funciona, mas
não recebe push: o log mostra `Default FirebaseApp is not initialized` e
nenhum aparelho é registrado.

1. [Firebase Console](https://console.firebase.google.com) → criar projeto
   → **Adicionar app → Android**, pacote `org.turingusp.uspapo` → baixar o
   `google-services.json`.
2. Builds locais: salve o arquivo na raiz deste repositório
   (`app.config.js` o encontra sozinho). Builds no EAS: crie a variável de
   arquivo
   `npx eas-cli env:create --name GOOGLE_SERVICES_JSON --type file --value ./google-services.json --environment preview`
   (e `production`). Os perfis de `eas.json` não declaram `environment`: confira que a variável chega ao build.
3. Firebase → Configurações do projeto → **Contas de serviço** → *Gerar nova
   chave privada*. Envie o JSON ao Expo:
   `npx eas-cli credentials` → Android → *Google Service Account* →
   *FCM V1*. É com essa chave que o servidor da Expo entrega o push.
4. Gere um **APK novo**: o `google-services.json` vai dentro do binário.
5. Opcional: se ativar *Enhanced Security for Push Notifications* no
   expo.dev, coloque o token de acesso em `EXPO_ACCESS_TOKEN` no Render.

Para testar, faça uma pergunta, feche o app e espere: o backend grava a
resposta e manda "Sua resposta está pronta". Os tokens ficam em
`dispositivos`; o backend apaga os que a Expo diz que não existem mais.

## Comunicados (novidades e avisos)

Um comunicado aparece no app sem atualização nenhuma. Pela linha de comando
(no repositório do backend, com a service key):

```bash
export SUPABASE_URL=https://<projeto>.supabase.co SUPABASE_SERVICE_KEY=...
python scripts/comunicados.py publicar novidade "Novidades do USPapo" novidades.md --imagem tela.png
python scripts/comunicados.py publicar aviso "Manutenção programada" manutencao.md \
  --pilula "USPapo entrará em manutenção" --imagem horario.png --fim 2026-10-04T04:00-03:00
python scripts/comunicados.py listar
python scripts/comunicados.py retirar 3f2a      # id ou começo do id
python scripts/comunicados.py remover 3f2a      # só depois de retirar: apaga linha e imagens
```

Ou pelo Dashboard: suba as imagens no bucket **comunicados** (Storage) e
insira uma linha em `comunicados` (Table Editor):

| Coluna | O que colocar |
|---|---|
| `tipo` | `novidade` (vidro gigante, abre uma vez) ou `aviso` (pílula que abre o vidro) |
| `titulo` | até 120 caracteres |
| `texto` | Markdown (negrito, listas, links, tabelas) |
| `imagens` | novidade e aviso: até 6, caminhos dentro do bucket (`2026-10-01-novidades/tela.png`) ou URLs completas |
| `pilula` | só para aviso: o texto curto da pílula (até 60 caracteres) |
| `plataformas` | vazio = todas; ou `{android}`, `{web}`, `{android,ios}` |
| `inicio` / `fim` | quando entra e sai do ar (vazio = agora / nunca) |
| `ativo` | `false` retira o comunicado |

**Retirar:** `retirar` (ou `ativo = false`) tira o comunicado em até ~2
minutos. O app relê a lista ao abrir, ao voltar para ele (se passaram mais de 30 s) e a cada 2 minutos enquanto está aberto: a pílula
some e o vidro aberto fecha. Uma novidade já vista não volta a abrir.

**Remover de vez:** `remover` apaga do banco um comunicado já retirado e as
imagens dele no bucket (mantém as que outro comunicado também usa). Com o
comunicado ainda ativo, ele recusa: retire antes. Pede o id curto como
confirmação (`--sim` pula a pergunta).

Imagens de fora do Supabase não carregam no site (a CSP só libera o
projeto): use o bucket.

## Publicar calendários de uma entidade (patrocínio)

A entidade e quem publica por ela são cadastrados no backend
(`USPapo-Backend/docs/fluxos.md`, "Cadastrar uma entidade"). Depois, quem é
membro:

1. Entra no site (no computador), Configurações > **Patrocínio** > Gerenciar arquivos.
2. Dá um nome e escolhe o `.ics` em **Enviar calendário**. O USPapo lê o
   arquivo na hora: se algo estiver errado, diz o motivo e nada muda; se
   estiver certo, mostra quantos eventos publicou.
3. Para atualizar, **Enviar nova versão** no mesmo arquivo (as três últimas
   ficam guardadas). **Publicado no USPapo** tira do ar sem apagar.

No app, a mesma tela renomeia, publica ou tira do ar e apaga; enviar e baixar
pedem o seletor de arquivos, hoje só no site.

## Login com Google e senha

O código já existe (`lib/auth.ts`, barril de `lib/auth-erros.ts`, `auth-google.ts`, `auth-recuperacao.ts` e `auth-conta.ts`; telas de login, cadastro, `/reset` e
Ajustes > Conta); o que falta é configuração no Supabase, que é compartilhado
com outros serviços do Turing.

- **Google:** o projeto já tem o provedor ligado com um client OAuth do
  Turing (o fluxo chega à tela de contas do Google). O botão aparece por
  padrão e some quando `/auth/v1/settings` responde `google: false` (se a
  consulta falha, continua visível), então ligar ou desligar o provedor no
  Supabase muda o app sem atualização. Se o login terminar em
  "acesso bloqueado" ou "app em teste", quem administra aquele projeto no
  Google Cloud precisa publicar a tela de consentimento (Audience → Publish
  app). Para um client próprio do USPapo: Google Auth Platform → Clients →
  Web application, com o redirect
  `https://zgvbnmovongrigjoviyu.supabase.co/auth/v1/callback`, e o ID e o
  segredo em Supabase → Authentication → Sign In / Providers → Google. O
  app não precisa de client Android/iOS nem de SHA-1: o login abre o
  navegador e volta pelo deep link `uspapofe://auth/callback`.
- **Redirect URLs** (Authentication → URL Configuration):
  `https://uspapo.turingusp.com` (Google na web e o link de nova senha) e
  `uspapofe://**` (Google no app). Sem o `uspapofe://**`, o Google no app
  termina no site do Turing (`turingusp.com/?code=…`) e não entra. Não mude
  a Site URL.
- **Esqueci a senha** termina sempre no site, de qualquer aparelho: o app e
  o site pedem o e-mail a `/auth/v1/recover` sem PKCE e com destino na
  raiz do site **com a barra final** (`https://uspapo.turingusp.com/`). A
  configuração `https://uspapo.turingusp.com/**` aceita essa raiz, mas não
  a origem sem `/`; sem ela, o projeto compartilhado redireciona para o
  Turing. O domínio local também precisa estar nas Redirect URLs para
  testar a recuperação no localhost. O link traz a sessão no fragmento da URL (que o
  navegador não envia a ninguém). O site abre essa sessão antes de qualquer
  rota (`app/_layout.tsx`), leva a `/reset` e lá se cria a nova senha; um
  link vencido ou já usado cai em `/reset` pedindo outro. Se o link do
  e-mail levar ao site do Turing mesmo assim, o template *Reset Password*
  do projeto não usa `{{ .ConfirmationURL }}` (que respeita o destino). O
  SMTP padrão do Supabase só entrega para a equipe do projeto e com limite
  baixo; os e-mails do projeto próprio estão em
  `USPapo-Backend/supabase/templates/`.
- **Alterar senha** (Ajustes > Conta) não usa e-mail: confere a senha
  atual entrando de novo e troca em seguida. Uma conta que só entra com o
  Google cria a primeira senha ali.

## Mapa do campus

A base do mapa inline (`assets/mapa/campus.json`, 70 KB em uma linha) é gerada
do OpenStreetMap por [`scripts/mapa-campus.mjs`](../scripts/mapa-campus.mjs).
Para atualizar depois de obras ou de uma revisão no OSM:

```bash
node scripts/mapa-campus.mjs            # baixa do Overpass (tenta 4 vezes, espera 30 s entre elas)
node scripts/mapa-campus.mjs base.json  # ou reaproveita uma resposta salva
```

O script consulta a relação do campus no Overpass, projeta em metros locais
(equiretangular), simplifica as linhas (Ramer-Douglas-Peucker) e guarda só os
prédios e as ruas internas dentro do contorno. Depois, versione o
`campus.json`. O arquivo vai junto do JavaScript: chega por OTA, sem APK novo.
Os dados são © OpenStreetMap (ODbL), creditados na legenda do mapa.

## Regenerar os ícones

```bash
npm run icones     # scripts/icones.mjs; precisa do ImageMagick 7 com librsvg (comando `magick`)
```

Redesenha todos os ícones e as marcas SVG a partir do caminho único da marca:
`assets/images/` (`icon.png`, `ios-icon-dark.png`, `ios-icon-tinted.png`,
`android-icon-foreground.png`, `android-icon-monochrome.png`, `favicon.png`,
`splash-icon.png`, `notificacao.png`), `public/` (`apple-touch-icon.png`,
`icon-192.png`, `icon-512.png`, `favicon.svg`, `favicon.ico`) e
`assets/marca/` (SVGs). Quais arquivos são quais e como são desenhados:
"Ícone do app e marca" em [`interface.md`](interface.md). Rode depois de mudar
a marca ou as cores da paleta e versione os arquivos gerados. A splash tem de
continuar do tamanho da tela de abertura (`imageWidth` do `app.json` =
`LADO_DA_ABERTURA` de `components/Abertura.tsx` e do script; o
`expo-splash-screen` encaixa a imagem num quadrado desse lado, por isso a
imagem é quadrada; `tests/logo.test.ts` confere).

> Mudar ícones ou a splash muda o fingerprint nativo: o resultado só chega ao app num
> **binário novo** (`npm run apk:preview`, build do EAS ou Xcode), nunca por
> OTA. O site pega os ícones novos no próximo deploy.

## CI

[`.github/workflows/testes.yml`](../.github/workflows/testes.yml) (workflow
"Checks"): em push para `main`, `homolog` e `dev` e em todo pull request,
numa job só (ubuntu, Node 22, 20 min): `npm ci`, `npm run typecheck`,
`npm run lint`, `npm test -- --ci`. Sem build, sem `export:web`, sem EAS, sem
segredos. Detalhes em [`testes.md`](testes.md). O CI não detecta quebra do
build do site (só o Vercel) nem mudança de fingerprint.

## Tarefas de código

- **Tela nova:** crie o arquivo em `app/(main)/` (a rota sai do nome) e, se
  precisar, um item na gaveta em `components/Chrome.tsx`.
- **Ferramenta nova no backend:** nada a fazer no app. O texto de status
  mostrado enquanto a ferramenta roda vem do backend (evento `status` do
  stream), e os rótulos do painel de métricas vêm de `ferramentas[].rotulo`
  do resumo de analytics.
- **Widget novo:** o `tipo` e os campos da consulta em `DADOS_DOS_WIDGETS`
  ([`lib/widgets.ts`](../lib/widgets.ts)), o componente em `components/chat/`
  (usando `WidgetDeDados`: ele busca, mede, mostra carregando e falha e põe a
  `Moldura`) e uma linha em
  [`components/chat/widgets.tsx`](../components/chat/widgets.tsx); o
  TypeScript acusa se uma das duas faltar. O backend precisa servir
  `GET /api/widget/<tipo>`. Contrato em [`interface.md`](interface.md).
- **Cores e vidro:** só cores da paleta do manual (`theme/paleta.ts`) e,
  para variar, só a opacidade (`alfa`); os papéis de cada tema ficam em
  `theme/index.tsx`, e os componentes usam `useTheme()`.
- **Antes de abrir PR:** `npm run typecheck && npm run lint && npm test`.

## Limitações conhecidas

- O passo `env:create ... --environment preview` do push (acima) pressupõe que
  o EAS associe a variável ao build; os perfis de `eas.json` não declaram
  `environment`. Não verificado.
