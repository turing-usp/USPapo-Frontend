# USPapo — Frontend

App do USPapo, o assistente de IA da USP feito pelo Turing USP. Um só código
Expo (React Native) gera o app Android, o app iOS e o site
[uspapo.turingusp.com](https://uspapo.turingusp.com).

- **Stack:** Expo SDK 57, `expo-router`, React Native 0.86, React 19, TypeScript,
  Reanimated, `supabase-js`, jest (`jest-expo`).
- **Backend:** repositório `USPapo-Backend` (FastAPI no Render).
- **Login e dados:** Supabase (Auth + tabelas com RLS).

## Estrutura

```
app/                 rotas (expo-router)
  (auth)/            login, cadastro, redefinir senha, auth/callback
  (main)/            início, chat/[id], configurações, patrocínio
  (admin)/           painel de métricas (só web; o backend confere o papel)
components/          interface (ui/, Glass, Movimento, Chrome, Composer, chat/ e widgets)
lib/                 dados e regras: api (SSE), chat (barril: useChat, redutor, pendentes), auth (barril), conversations, cache,
                     widgets e seus dados, notificações, comunicados, memória, patrocínio
theme/               paleta do manual, papéis de cor por tema, fontes
assets/              fontes, imagens do app, base do mapa do campus (campus.json)
public/              favicon, ícones e manifest do site
scripts/             KaTeX (postinstall: public/katex e lib/katex-css.generated.ts), cabeçalho do HTML web, proxy de dev, update.sh, mapa do campus
tests/               jest (lib, hooks e proxy de dev)
docs/                documentação
```

Na raiz: `app.json` e `app.config.js` (Expo), `eas.json`, `fingerprint.config.js`,
`metro.config.js`, `vercel.json`.

## Rodando localmente

Pré-requisitos: Node 22 e o backend rodando (veja o README do backend, que
também sobe o Supabase local e cria as contas de teste).

```bash
npm ci                 # postinstall gera public/katex e lib/katex-css.generated.ts (preciso para typecheck e jest)
cp .env.example .env    # para dev local: Supabase local + EXPO_PUBLIC_BACKEND_URL=http://127.0.0.1:8000
npm run web             # http://localhost:8081
npm run android         # compila e instala num emulador/aparelho (precisa do Android SDK)
```

Entre com `aluno@usp.br` / `Senha#Forte123` (ou `admin@usp.br` para ver o
painel). O `.env` é só para desenvolvimento: builds de release (APK, EAS,
Vercel) usam o `.env.production`, que aponta para produção.

## Verificações

```bash
npm run typecheck && npm run lint && npm test
```

O CI (`.github/workflows/testes.yml`) roda as três em todo push e PR.

## Publicação

| Onde | Como |
|---|---|
| Site | merge em `main` → Vercel roda `npm run export:web` (config em `vercel.json`) |
| APK de teste | `npm run apk:preview` → `android/app/build/outputs/apk/release/app-release.apk` |
| Atualização OTA | `npm run update:preview` (testadores) ou `npm run update:production` |
| Lojas | `eas build --profile production` + `eas submit` |

Mudanças só de JavaScript chegam aos apps por atualização OTA, sem
reinstalar. Mudanças nativas (dependência nativa, plugin, ícone, campos
nativos do `app.json`) mudam o *fingerprint* e exigem um binário novo. Se o
app passa a depender de rota ou campo novo do backend, publique o backend
**antes** do OTA ([docs/fluxos.md](docs/fluxos.md#atualizações-ota-expo-updates)).

Fluxo de branches: pessoal → `dev` → `homolog` → `main`. Commits em inglês,
no padrão *conventional commits*.

## Documentação

| Arquivo | O que explica |
|---|---|
| [docs/arquitetura.md](docs/arquitetura.md) | visão de sistema: contexto, módulos, uma pergunta de ponta a ponta, sessão, cache, notificações, atualizações, web |
| [docs/contratos.md](docs/contratos.md) | lado cliente dos contratos: chamadas ao backend, acesso ao Supabase, armazenamento local, deep links, push, widgets, variáveis `EXPO_PUBLIC_*` |
| [docs/interface.md](docs/interface.md) | camada de UI: componentes, vidro, movimento, gestos, widgets na tela, acessibilidade, tema e identidade visual |
| [docs/fluxos.md](docs/fluxos.md) | operação: ambientes, APK, iPhone, OTA, lojas, Vercel, Firebase, comunicados, patrocínio, Google, ícones, CI |
| [docs/testes.md](docs/testes.md) | como rodar os testes, convenções, o que cada arquivo cobre e lacunas |
