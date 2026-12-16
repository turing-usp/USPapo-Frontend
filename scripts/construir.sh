#!/bin/sh
# Builds the app for one host from a staged copy of the sources (docs/fluxos.md).
#
#   scripts/construir.sh web [--local]       -> dist/web (static site)
#   scripts/construir.sh android [--local]   -> dist/android/uspapo.apk (arm64)
#   scripts/construir.sh linux [--local]     -> dist/linux/uspapo (the shell around the web build)
#   scripts/construir.sh preparar <host>     -> only stage .construcao/<host> (for `exact check`)
#
# PACOTE overrides the Android package (a test build beside the store app).
#
# The checked-in sources are the web variant with the production endpoints. Staging copies them,
# swaps in plataformas/<host>/ and, for a native host, turns the same-origin `/api` sources into the
# backend's absolute URL. With --local the endpoints come from .env (SUPABASE_URL,
# SUPABASE_ANON_KEY, BACKEND_URL; see .env.example) instead.
#
# Needs: the exact CLI on PATH; for Android, EXACT_SRC pointing at an Exact checkout (its
# android/hybrid/build.sh) and the Android SDK; for Linux, cargo and WebKitGTK 4.1.
set -eu

raiz=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$raiz"

so_preparar=0
if [ "${1-}" = "preparar" ]; then
    so_preparar=1
    shift
fi
host=${1-}
shift || true
local=0
for a in "$@"; do
    case "$a" in
        --local) local=1 ;;
        *) echo "argumento desconhecido: $a" >&2; exit 2 ;;
    esac
done
case "$host" in
    web|android|linux) ;;
    *) echo "uso: $0 [preparar] <web|android|linux> [--local]" >&2; exit 2 ;;
esac

# Production endpoints, as app.contract spells them.
SUPABASE_PROD="https://zgvbnmovongrigjoviyu.supabase.co"
BACKEND_PROD="https://uspapo-backend.onrender.com"
CHAVE_PROD=$(sed -n 's/^ *header "apikey" "\(.*\)"$/\1/p' app.contract | head -n 1)

supabase=$SUPABASE_PROD
backend=$BACKEND_PROD
chave=$CHAVE_PROD
if [ "$local" = 1 ]; then
    # Values already in the environment win over .env; the old EXPO_PUBLIC_* names still work.
    antes_supabase=${SUPABASE_URL-} antes_chave=${SUPABASE_ANON_KEY-} antes_backend=${BACKEND_URL-}
    if [ -f .env ]; then
        # shellcheck disable=SC1091
        . ./.env
    fi
    supabase=${antes_supabase:-${SUPABASE_URL:-${EXPO_PUBLIC_SUPABASE_URL:-}}}
    chave=${antes_chave:-${SUPABASE_ANON_KEY:-${EXPO_PUBLIC_SUPABASE_ANON_KEY:-}}}
    backend=${antes_backend:-${BACKEND_URL:-${EXPO_PUBLIC_BACKEND_URL:-}}}
    : "${supabase:?defina SUPABASE_URL (ambiente ou .env)}" "${chave:?defina SUPABASE_ANON_KEY}" "${backend:?defina BACKEND_URL}"
fi

# The web shell (browser or Linux) is the web build.
variante=$host
[ "$host" = linux ] && variante=web

# `preparar` leaves its stage at a fixed path for `exact check`; a build stages in a folder of its
# own, so a check (or another build) running meanwhile cannot restage it with other endpoints.
mkdir -p "$raiz/.construcao"
if [ "$so_preparar" = 1 ]; then
    palco="$raiz/.construcao/$host"
    rm -rf "$palco"
    mkdir -p "$palco"
else
    palco=$(mktemp -d "$raiz/.construcao/$host.XXXXXX")
    trap 'rm -rf "$palco"' EXIT
fi
for f in app.json app.contract app.forma app.ts; do
    [ -f "$f" ] && cp "$f" "$palco/"
done
for d in ui telas nucleo assets; do
    [ -d "$d" ] && cp -R "$d" "$palco/"
done
if [ -d "plataformas/$variante" ]; then
    # Top-level overrides replace ui/ files; plataformas/<host>/nucleo/ replaces nucleo/ files.
    cp "plataformas/$variante/"*.contract "$palco/ui/"
    if [ -d "plataformas/$variante/nucleo" ]; then
        cp "plataformas/$variante/nucleo/"*.contract "$palco/nucleo/"
    fi
fi

python3 - "$palco" "$variante" "$SUPABASE_PROD" "$supabase" "$CHAVE_PROD" "$chave" "$backend" <<'PY'
import pathlib, re, sys
palco, variante, sup_prod, sup, chave_prod, chave, backend = sys.argv[1:]


def valor(texto, i):
    """End of the attribute value starting at texto[i]: a string, a template, a (...) or a word."""
    if texto[i] in "\"`":
        return texto.index(texto[i], i + 1) + 1
    if texto[i] == "(":
        fundo, j, aspas = 0, i, None
        while True:
            c = texto[j]
            if aspas:
                aspas = None if c == aspas else aspas
            elif c in "\"`":
                aspas = c
            elif c == "(":
                fundo += 1
            elif c == ")":
                fundo -= 1
                if fundo == 0:
                    return j + 1
            j += 1
    return re.match(r"[^\s:]+", texto[i:]).end() + i


def sem_animacoes(texto):
    """Android has no CSS keyframe animations (Exact's core link refuses them): drop every
    `animation=` attribute and `keyframes` block. Entrances and layers move by transitions
    (nucleo/entradas.contract), so only web-only flourishes go (the large screen's panel)."""
    saida, i = [], 0
    for m in re.finditer(r" animation=", texto):
        if m.start() < i:
            continue
        saida.append(texto[i:m.start()])
        i = valor(texto, m.end())
    texto = "".join(saida) + texto[i:]
    return re.sub(r"(?m)^(?://[^\n]*\n)*keyframes [^\n]*\n(?:[ \t]+[^\n]*\n?)*", "", texto)


def sem_gestos(texto):
    """The `gesture=` programs are Android's. On the web Exact's engine for them loses a node whose
    place the app also moves (the sheet jumps away and stays), and needs WebAssembly in the CSP:
    there the sheet's handle and the drawer's backdrop use the browser's `pan` (ui/plataforma)."""
    saida, i = [], 0
    for m in re.finditer(r" (?:gesture|swipeleft|swiperight|detentrelease)=", texto):
        if m.start() < i:
            continue
        saida.append(texto[i:m.start()])
        i = valor(texto, m.end())
    return "".join(saida) + texto[i:]


for caminho in pathlib.Path(palco).rglob("*.contract"):
    texto = original = caminho.read_text(encoding="utf-8")
    texto = texto.replace(sup_prod, sup)
    if chave_prod:
        texto = texto.replace(chave_prod, chave)
    if variante != "web":
        # A native host has no serving origin: the backend's own URL.
        linhas = [l for l in texto.split("\n") if l.strip() != "origin serving"]
        texto = "\n".join(linhas).replace('url "/api/', f'url "{backend}/api/')
    if variante == "android":
        texto = sem_animacoes(texto)
    else:
        texto = sem_gestos(texto)
    if texto != original:
        caminho.write_text(texto, encoding="utf-8")
PY

if [ "$so_preparar" = 1 ]; then
    echo "$palco"
    exit 0
fi

# Exact's TypeScript tools (app.ts on native hosts and the web's type check): esbuild 0.28.2,
# TypeScript 7.0.2 and exact-ts-build in one folder (docs/fluxos.md).
if [ -z "${EXACT_TS_TOOLS_DIR-}" ] && [ -x "$HOME/.cache/exact/ts-tools/esbuild-0.28.2-tsc-7.0.2/bin/exact-ts-build" ]; then
    export EXACT_TS_TOOLS_DIR="$HOME/.cache/exact/ts-tools/esbuild-0.28.2-tsc-7.0.2"
fi

mkdir -p dist
case "$host" in
    web)
        rm -rf dist/web
        exact --static-web build "$palco" --out dist/web
        python3 scripts/site.py dist/web "$supabase" "$backend"
        ;;
    android)
        # A failed build must not leave the previous APK where the new one would be.
        rm -f dist/android/uspapo.apk
        mkdir -p dist/android
        : "${EXACT_SRC:?defina EXACT_SRC com o caminho de um checkout do Exact}"
        extra=""
        case "$supabase$backend" in
            http://*) extra="--allow-cleartext" ;;
        esac
        # Exact's Android host lacks what the app needs: a store for `state ... persist` (the session,
        # the theme), rounded borders whose sides differ in color, and a canvas without the system's
        # focus highlight (which tints the whole screen after a hardware key), and text runs that
        # mix the app's font with a fallback one (an emoji) drawn each with its own font. The
        # patch adds them; it goes into the checkout once (docs/fluxos.md).
        remendo="$raiz/plataformas/android/exact-android.patch"
        if git -C "$EXACT_SRC" apply --check "$remendo" 2>/dev/null; then
            git -C "$EXACT_SRC" apply "$remendo"
            echo "remendo aplicado em $EXACT_SRC: $(basename "$remendo")"
        elif ! git -C "$EXACT_SRC" apply --reverse --check "$remendo" 2>/dev/null; then
            echo "o remendo $remendo não se aplica a $EXACT_SRC (base: $(sed -n 's/^Base: //p' "$remendo"))." >&2
            echo "Se o checkout tem uma versão anterior do remendo, desfaça-a e rode de novo (docs/fluxos.md)." >&2
            exit 1
        fi
        # Exact pins its Rust toolchain in its own checkout; outside it rustup would pick the default.
        canal=$(sed -n 's/^channel = "\(.*\)"$/\1/p' "$EXACT_SRC/rust-toolchain.toml")
        # The build stages beside its output: on a local disk, as a mounted one may keep a file busy
        # and fail the cleanup after a good build.
        saida=$(mktemp -d)
        trap 'rm -rf "$palco" "$saida"' EXIT
        # The launcher icon and the version the settings show. The system refuses an update whose
        # code is not higher: the hour of the build, unless VERSION_CODE says otherwise.
        versao=$(sed -n 's/^fn versao() -> string = "\([^"]*\)".*/\1/p' telas/ajustes.contract)
        : "${versao:?telas/ajustes.contract sem a linha da versão}"
        export EXACT_ANDROID_RES="$raiz/plataformas/android/res"
        export EXACT_ANDROID_THEME="@style/Abertura"
        export EXACT_ANDROID_VERSION="$versao:${VERSION_CODE:-$(date +%y%m%d%H)}"
        # `release` is optimized for speed; the default profile is the small one of the web's wasm.
        # shellcheck disable=SC2086
        RUSTUP_TOOLCHAIN=${RUSTUP_TOOLCHAIN:-$canal} "$EXACT_SRC/android/hybrid/build.sh" "$palco" --out "$saida/uspapo.apk" \
            --pkg "${PACOTE:-org.turingusp.uspapo}" --name USPapo --profile release $extra
        cp "$saida/uspapo.apk" dist/android/uspapo.apk
        ;;
    linux)
        rm -rf dist/web-linux dist/linux
        exact --static-web build "$palco" --out dist/web-linux
        USPAPO_WEB="$raiz/dist/web-linux" USPAPO_BACKEND="$backend" USPAPO_SUPABASE="$supabase" \
            cargo build --release --manifest-path linux/Cargo.toml
        mkdir -p dist/linux
        cp linux/target/release/uspapo dist/linux/uspapo
        cp linux/uspapo.desktop dist/linux/
        cp public/icon-512.png dist/linux/uspapo.png
        ;;
esac
echo "pronto: dist/$host"
