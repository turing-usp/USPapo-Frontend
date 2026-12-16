# USPapo Frontend — guide for coding agents

USPapo is Turing USP's assistant for questions about the Universidade de São Paulo. This repo is the
app, one Expo Exact codebase for the website, Android and Linux: Contract (`*.contract`) for screens,
state and HTTP, TypeScript for pure logic. It talks to the backend in the sibling repo
[USPapo-Backend](https://github.com/turing-usp/USPapo-Backend) (checked out as `../USPapo-Backend`)
and to Supabase directly, under RLS.

Read [docs/README.md](docs/README.md) first: it says which doc owns which topic, and
[docs/arquitetura.md](docs/arquitetura.md) lists the Exact rules that already cost time. The
backend's docs/contratos.md owns the HTTP and widget contract.

## Commands

```bash
bun test tests                                               # pure logic (what CI runs)
exact check web                                              # Contract: types and rules
(cd "$(scripts/construir.sh preparar android)" && exact check android)
python3 scripts/contraste.py                                 # contrast of app.forma's roles
scripts/construir.sh <web|android|linux> [--local]           # builds into dist/ (production without --local)
```

Setting up the tools, building and publishing: [docs/fluxos.md](docs/fluxos.md).

## Rules

- **Do not commit, push, publish, sign a release or deploy** unless the person asks for that
  explicitly. Say what to commit. Commits, when asked: conventional commits in English.
- Branch flow: personal branch → `dev` → `homolog` → `main`.
- **Look at the app, not only at the checks.** Exact drops a refused update silently and keeps the
  old screen, and a source that answers an empty 204 counts as a failure. After touching a write, a
  widget or a style computed at run time, run it on web and Android and read the request's status.
- Parity: web, Android and Linux must all work; every gesture has a visible button. What differs goes
  in `ui/plataforma.contract` and `plataformas/<host>/`, declaring the same names.
- Every `persist` state also goes in `web_settings` (app.json), or it is lost at each web deploy.
- Visual identity (Turing manual): only the palette of `app.forma`, variations by opacity; no red or
  green; content on orange is graphite; Changa for titles, M PLUS 1p for text, Roboto Mono for code
  and details. Check contrast with `scripts/contraste.py`, not by eye.
- Language: comments in English, short; identifiers follow the existing vocabulary (Portuguese
  domain names); user-facing text and docs in pt-BR.
- Fix the class of bug, not the example; prefer a general component over a special case.
- Minimum surface: no new endpoint or direct Supabase access without checking whether an existing one
  carries it. Everything in the app is public: no secrets.
- Generated files (`ui/graficos`, `ui/campus`, `plataformas/android/desenhos` and `campus`) are never
  edited by hand: run their script.
- The Exact checkout is patched by `plataformas/android/exact-android.patch`: a change there is only
  real once the patch is regenerated.

## Keep the repository current

| When you change… | Also update |
|---|---|
| Logic in `app.ts` or `nucleo/*.ts` | `tests/` |
| A backend call, a widget, a Supabase access, a stored value, a deep link | [docs/contratos.md](docs/contratos.md), and the backend's code, docs and tests |
| A route, a members file, what a platform swaps | [docs/arquitetura.md](docs/arquitetura.md) |
| A screen, a component, the theme, a gap against the Expo app | [docs/interface.md](docs/interface.md) |
| A build, release or operational step, the Exact patch | [docs/fluxos.md](docs/fluxos.md) |
| Tests or CI | [docs/testes.md](docs/testes.md) |

If a doc says something the code no longer does, fix the doc in the same change.

## Subagents

Definitions live in [.claude/agents/](.claude/agents/). Delegate reading, running checks and bounded
edits with an exact scope and output format; keep decisions, cross-repo contracts and the look of a
screen for yourself. Never two writers on one file.
