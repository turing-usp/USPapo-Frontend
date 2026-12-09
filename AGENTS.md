# USPapo Frontend — guide for coding agents

USPapo is Turing USP's assistant for questions about the Universidade de São Paulo. This repo is the
app: one Expo codebase (expo-router) for Android, iOS and the website (Vercel). It talks to the
backend in the sibling repo [USPapo-Backend](https://github.com/turing-usp/USPapo-Backend) (checked
out next to this one as `../USPapo-Backend`) and, for a few tables, to Supabase directly.

Read [docs/README.md](docs/README.md) first: it says which doc owns which topic. The backend's
docs/contratos.md owns the HTTP/SSE/widget contract; this repo's
[docs/contratos.md](docs/contratos.md) covers the client side.

## Commands

```bash
npm ci
npm run typecheck && npm run lint && npm test          # what CI runs
npx jest --findRelatedTests <files> --ci               # tests for the files you touched
npm run web                                            # local web (backend + Supabase local: README.md)
npm run icones                                         # redraw every icon from scripts/icones.mjs (ImageMagick)
```

Never run without being asked: `npm run update:*` (OTA to testers or users), `eas build`/`eas
submit`, `npm run apk:preview`, or anything that publishes the site.

## Rules

- **Do not commit, push, publish OTA updates, build binaries or deploy** unless the person asks for
  that explicitly. Leave changes in the working tree and say what to commit and whether the change
  ships by OTA or needs a new binary. Commits, when asked: conventional commits in English, one per
  repo per task.
- Branch flow: personal branch → `dev` → `homolog` → `main`.
- Release impact: JS-only changes ship by OTA. Native changes (a dependency with native code,
  `app.json`/`app.config.js`, config plugins, icons, splash) change the fingerprint (runtime
  version) and need a new binary; installed apps on the old runtime stop receiving OTA updates.
  Say which one every change is.
- Parity: Android, iOS and web must all work; every gesture has a visible button equivalent; use
  `*.web.ts` or `Platform.OS` branches only where a platform truly differs.
- Visual identity (Turing manual): only palette colors from `theme/paleta.ts`, variations only by
  opacity (`alfa()`); no red or green; content on orange is graphite `#272830`; fonts: Changa
  (titles), M PLUS 1p (body), Roboto Mono (code/details); check contrast with a script, not by eye.
  The app icon is the white mark on orange `#f1863d` (assets/marca/).
- Language: comments in English, short; identifiers follow the existing vocabulary (mostly
  Portuguese domain names); user-facing text in pt-BR; docs in pt-BR.
- Fix the class of bug, not the example; prefer a general component or interface over a special
  case.
- Minimum surface: no new `EXPO_PUBLIC_*` variable, direct Supabase access or backend endpoint
  without checking whether an existing one carries it; anything in `EXPO_PUBLIC_*` is public.

## Keep the repository current

A task is done only when everything below that the change touches is updated in the same change:

| When you change… | Also update |
|---|---|
| Logic in `lib/` or a component's behavior | jest tests in `tests/`; run related tests, typecheck and lint |
| A backend call, the SSE parsing, a widget fence, direct Supabase access | [docs/contratos.md](docs/contratos.md), the backend (`../USPapo-Backend`: code, docs/contratos.md, tests) — run `contract-check` |
| A screen, route, component or the theme | [docs/interface.md](docs/interface.md) (UI) or [docs/arquitetura.md](docs/arquitetura.md) (routes, data), and their Mermaid charts |
| An `EXPO_PUBLIC_*` variable | `.env.example`, `.env.production` (no secrets: these are public), [docs/contratos.md](docs/contratos.md) |
| Build, release, EAS, Vercel, icons, an operational step | [docs/fluxos.md](docs/fluxos.md) |
| Test layout, mocks, CI | [docs/testes.md](docs/testes.md) |
| A dependency | `package.json` with an exact or `~` version for native packages (a caret can move the fingerprint) |

If a doc says something the code no longer does, fix the doc in the same change.

## Subagents (cost and speed)

Definitions live in [.claude/agents/](.claude/agents/) (Claude Code; other harnesses: use the same
roles with your own mechanism). The main agent plans, decides, handles cross-repo contracts and
reviews; it delegates reading, running and well-specified edits to cheaper models so its context
stays small.

| Agent | Model | Use it to |
|---|---|---|
| `explorer` | haiku | Find components, callers, tests or how a response is parsed (read-only) |
| `test-runner` | haiku | Run related jest tests, typecheck and lint, and summarize failures (never edits) |
| `docs-sync` | sonnet | Update docs/ after a change, from the diff |
| `contract-check` | sonnet | Audit both repos when a contract changes (read-only checklist) |
| `implementer` | sonnet | Make one bounded, fully specified change with its tests |

How to delegate well:
- Run independent subagents in parallel (one message, several calls); never two writers on the
  same file.
- Give each one an exact scope (files, components), the expected output format, and what not to
  touch. Ask for `path:line` facts, not file dumps.
- Do it yourself when it is one or two files: a subagent re-reads context and costs more.
- Visual changes still need a human look (web screenshot, emulator or device): subagents can run
  checks, not judge the design.
- End every task with `test-runner` on the touched files and `docs-sync` on the diff.
