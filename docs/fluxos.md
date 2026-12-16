# Fluxos do frontend

Receitas para quem mantém o app.

## Preparar a máquina

Uma vez por máquina. Só Linux foi testado.

```bash
curl -fsSL https://bun.sh/install | bash          # bun
git clone https://github.com/expo/exact && cd exact
git checkout 1a938ab224b9c82ca812321c11fa2da48b9ca252   # a base do remendo
git apply <USPapo-Frontend>/plataformas/android/exact-android.patch   # antes de instalar o `exact`
bun install --frozen-lockfile
cargo install --locked --path cli                 # o comando `exact`; mantenha o clone
export EXACT_SRC=$PWD
```

O `app.ts` precisa das ferramentas de TypeScript do Exact em uma pasta:

```bash
D=$HOME/.cache/exact/ts-tools/esbuild-0.28.2-tsc-7.0.2; mkdir -p $D/bin $D/lib
npm install --prefix $D esbuild@0.28.2 typescript@7.0.2
ln -sf $D/node_modules/@esbuild/linux-x64/bin/esbuild $D/bin/esbuild
ln -sf $D/node_modules/@typescript/typescript-linux-x64/lib/tsc $D/lib/tsc
cargo build --release -p exact-js-ts-build --bin exact-ts-build   # dentro do checkout do Exact
cp target/release/exact-ts-build $D/bin/
```

- **Android:** SDK 36, NDK, JDK e o alvo `aarch64-linux-android` do Rust.
- **Linux:** `cargo` e os pacotes de desenvolvimento do WebKitGTK 4.1.

## Construir

```bash
scripts/construir.sh web [--local]        # dist/web e .vercel/output
scripts/construir.sh android [--local]    # dist/android/uspapo.apk (arm64; precisa de EXACT_SRC)
scripts/construir.sh linux [--local]      # dist/linux/: uspapo, uspapo.desktop, uspapo.png
```

**Sem `--local`, aponta para produção**, mesmo que `SUPABASE_URL` e `BACKEND_URL` estejam no
ambiente: um login de teste feito nesse build vai para o Supabase de produção. Com `--local`, usa
`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `BACKEND_URL` do ambiente ou do `.env`. No emulador, ligue as portas com `adb reverse tcp:8000 tcp:8000`
e `adb reverse tcp:54321 tcp:54321`. `PACOTE=org.turingusp.uspapo.exact` instala ao lado do app atual.

Na primeira vez, o build do Android aplica `plataformas/android/exact-android.patch` no checkout do
Exact. O remendo também muda o compilador da web (transições de `translate`, que movem a gaveta e a
folha): o comando `exact` tem de ser instalado (`cargo install --locked --path cli`) com o remendo
já aplicado, e reinstalado quando o remendo muda; sem isso, `exact check web` recusa
`transition property "translate"`. Se o remendo do repositório mudou, desfaça o antigo antes:

```bash
git -C "$EXACT_SRC" apply --reverse <versão antiga do remendo>
```

Para mudar o remendo, edite o checkout, gere o arquivo de novo com `git diff` (marque os arquivos
novos com `git add -N`) e mantenha as linhas de descrição e `Base:`. O build recusa um checkout que não
bate com o remendo do repositório, então um remendo esquecido aparece no build seguinte. Confira se
ele se aplica à base limpa:

```bash
git -C "$EXACT_SRC" worktree add --detach /tmp/base 1a938ab224b9c82ca812321c11fa2da48b9ca252
git -C /tmp/base apply --check "$PWD/plataformas/android/exact-android.patch"
git -C "$EXACT_SRC" worktree remove --force /tmp/base
```

## Conferir

```bash
bun test tests && exact check web && python3 scripts/contraste.py
(cd "$(scripts/construir.sh preparar android)" && exact check android)
```

## Publicar o site

O Vercel não tem o Exact, então o site é construído aqui e enviado pronto. O deploy automático por
push está desligado em [`vercel.json`](../vercel.json).

```bash
scripts/construir.sh web
vercel deploy --prebuilt            # prévia; com --prod, produção
```

**Publique o backend primeiro:** o app usa `/api/chat/iniciar`, `/api/chat/eventos`, `/api/memoria` e o
campo `predios_lista`. `scripts/site.py` escreve os cabeçalhos, o encaminhamento de `/api` e a CSP, que
muda a cada build com os scripts das páginas. Ele também limita o realce de `:hover` a quem
tem mouse: no celular, o botão tocado ficava realçado sobre a tela seguinte. Um domínio novo para imagem ou API entra lá.

## Publicar o Android

A versão mostrada em Configurações (`telas/ajustes.contract`) é a do APK; o código é a hora do build,
ou `VERSION_CODE`. Sem chave, o APK sai com uma chave de depuração:

```bash
export EXACT_ANDROID_KEYSTORE=chave.jks EXACT_ANDROID_KEY_ALIAS=... \
       EXACT_ANDROID_STORE_PASS=... EXACT_ANDROID_KEY_PASS=...
scripts/construir.sh android
```

O Android só atualiza um app por cima de outro com a **mesma chave**: para substituir o app em Expo sem
desinstalar, use a chave que o EAS guarda (`eas credentials`). Não há OTA.

## Publicar o Linux

`dist/linux/uspapo` é um arquivo só, e precisa do WebKitGTK 4.1 no sistema. Instale `uspapo.desktop` em
`~/.local/share/applications` e `uspapo.png` como ícone `uspapo`. Os dados ficam em
`$XDG_DATA_HOME/uspapo`. `USPAPO_DEPURAR=1` imprime o console; `USPAPO_BACKEND` troca o backend.

## Comunicados (patrocínio, avisos e novidades)

Um comunicado aparece no app sem atualização nenhuma. O patrocínio do dia (`patrocinio`, no máximo um
ativo por vez, com `--patrocinador` e `--link`) ocupa o cartão do início e a pílula da conversa; avisos
e novidades vão para o Mural, e um aviso ocupa o cartão quando não há patrocínio. Os fatos de um
patrocínio (local, horas, prazo) são uma lista Markdown no texto. Pela linha de comando
(no repositório do backend, com a service key):

```bash
export SUPABASE_URL=https://<projeto>.supabase.co SUPABASE_SERVICE_KEY=...
python scripts/comunicados.py publicar novidade "Novidades do USPapo" novidades.md --imagem tela.png
python scripts/comunicados.py publicar aviso "Manutenção programada" manutencao.md \
  --pilula "USPapo entrará em manutenção" --imagem horario.png --fim 2026-10-04T04:00-03:00
python scripts/comunicados.py publicar patrocinio "Estágio em dados" fatos.md --patrocinador "Empresa" \
  --link https://empresa.com/vagas --inicio 2026-12-17T00:00-03:00 --fim 2026-12-18T00:00-03:00
python scripts/comunicados.py listar
python scripts/comunicados.py retirar 3f2a      # id ou começo do id
python scripts/comunicados.py remover 3f2a      # só depois de retirar: apaga linha e imagens
```

Ou pelo Dashboard: suba as imagens no bucket **comunicados** (Storage) e
insira uma linha em `comunicados` (Table Editor):

| Coluna | O que colocar |
|---|---|
| `tipo` | `patrocinio`, `aviso` ou `novidade` (o app antigo só conhece os dois últimos) |
| `patrocinador`, `link` | só no `patrocinio`, e obrigatórios nele: o nome (até 80) e o `https://` do botão principal |
| `titulo` | até 120 caracteres |
| `texto` | Markdown (negrito, listas, links, tabelas) |
| `imagens` | novidade e aviso: até 6, caminhos dentro do bucket (`2026-10-01-novidades/tela.png`) ou URLs completas |
| `pilula` | só para aviso: o texto curto que aparece no cartão e no Mural (até 60 caracteres) |
| `plataformas` | vazio = todas; ou `{android}`, `{web}`, `{android,ios}` |
| `inicio` / `fim` | quando entra e sai do ar (vazio = agora / nunca) |
| `ativo` | `false` retira o comunicado |

**Retirar:** `retirar` (ou `ativo = false`) tira o comunicado em até ~2
minutos. O app relê a lista ao abrir, ao voltar para ele (se passaram mais de 30 s) e a cada 2 minutos
enquanto está aberto: o cartão e a pílula somem, e a folha aberta fecha. Uma novidade que a pessoa
ainda não viu naquele aparelho abre sozinha uma vez, no início; depois fica no Mural.

**Remover de vez:** `remover` apaga do banco um comunicado já retirado e as
imagens dele no bucket (mantém as que outro comunicado também usa). Com o
comunicado ainda ativo, ele recusa: retire antes. Pede o id curto como
confirmação (`--sim` pula a pergunta).

Imagens de fora do Supabase não carregam no site (a CSP só libera o
projeto): use o bucket.

## Patrocínio

Quem é membro de uma entidade vê **Configurações > Patrocínio**: renomear, publicar ou tirar do ar e
apagar. Enviar, trocar e baixar um `.ics` precisa de um seletor de arquivos, que o Exact não tem. Até
lá, a equipe envia pela rota `POST /api/patrocinio/arquivos`, descrita nos documentos do backend.

## Login

- **Redirect URLs** do Supabase (Authentication > URL Configuration): `https://uspapo.turingusp.com/**`
  e `uspapofe://**`. Não mude a *Site URL*: o projeto é compartilhado com outros serviços do Turing.
- **Google:** o provedor já está ligado no projeto. O botão some se `/auth/v1/settings` disser que não.
- **Recuperar a senha** termina sempre no site, de qualquer aparelho.
- **Alterar a senha** confere a atual entrando de novo. Conta só do Google cria a primeira ali.

## Desenhos gerados

| Mudou | Rode | Gera |
|---|---|---|
| ícones ou marca (`scripts/graficos/`) | `bun scripts/graficos/gerar.ts && python3 scripts/fonte_dos_desenhos.py && python3 scripts/desenhos.py` | `ui/graficos.contract`, `plataformas/android/desenhos.contract`, `assets/fonts/Desenhos.ttf` (os desenhos como glifos, para o Android) |
| o campus no OpenStreetMap | `node scripts/mapa-campus.mjs && python3 scripts/mapa.py` | `assets/mapa/campus.json`, `ui/campus.contract`, `plataformas/android/campus.contract` |
| o ícone do app | `node scripts/icones.mjs` (ImageMagick 7) | `assets/images/`, `assets/marca/`, `public/` |

O ícone do Android em `plataformas/android/res/` é `assets/images/android-icon-foreground.png` a 432 px.
Os dados do mapa são © OpenStreetMap (ODbL), creditados no desenho.
