# Testes

Como rodar, o que cada arquivo cobre e o que ainda não é coberto. Operação
(build, OTA, deploy): [`fluxos.md`](fluxos.md). Interface:
[`interface.md`](interface.md).

## Como rodar

```bash
npm test                 # jest (preset jest-expo)
npm run typecheck        # tsc --noEmit (strict; inclui tests/ e scripts/)
npm run lint             # expo lint (eslint-config-expo, flat config)
npm run typecheck && npm run lint && npm test    # antes de abrir PR
npx jest tests/zoom.test.ts                      # um arquivo
npx jest -t "nome do teste"                      # por nome
```

O CI ([`.github/workflows/testes.yml`](../.github/workflows/testes.yml),
workflow "Checks") roda em push para `main`, `homolog` e `dev` e em todo
pull request, numa job só (ubuntu, Node 22, 20 min): `npm ci`,
`npm run typecheck`, `npm run lint` e `npm test -- --ci`. Não roda
`expo export`, EAS, `expo-doctor` nem compara fingerprint; também não usa
segredos. O `npm ci` executa o `postinstall` (cópia do KaTeX para
`public/katex`), que só precisa de rede para instalar os pacotes.

## Convenções

- **Configuração** ([`jest.config.js`](../jest.config.js)): preset `jest-expo`, `testMatch: <rootDir>/tests/**/*.test.ts?(x)`, `setupFiles: tests/setup.ts`. Todos os testes ficam planos em [`tests/`](../tests/) (não há pasta por módulo); um arquivo pode cobrir mais de uma `lib/` (`widgets-novos.test.ts` cobre currículo, ônibus, sala e avaliação).
- **`tests/setup.ts`** (vale para todos): mock oficial do AsyncStorage; `EXPO_PUBLIC_SUPABASE_URL=http://supabase.test` e `EXPO_PUBLIC_SUPABASE_ANON_KEY=anon` (sem isso `lib/supabase.ts` lança ao importar); mock de `expo-speech-recognition` (reconhecimento indisponível, permissão negada, `start`/`stop` como `jest.fn`). Como as variáveis são globais, nenhum teste exercita o caminho "sem variável de ambiente".
- **Mocks por módulo:** quase todo arquivo que importa `lib/` faz `jest.mock('../lib/supabase', () => ({ supabase: ... }))` com um objeto mínimo ou uma cadeia de consulta falsa, e `jest.mock('../lib/auth', () => ({ sessaoAtual: async () => ({ token: ... }) }))` quando a função chama o backend. `fetch` é trocado por função falsa dentro do teste; `Platform.OS` é sobrescrito para cobrir web e nativo.
- **Foco em lógica pura:** o que é testado é o que `lib/` guarda (redutor do chat, parser SSE, layouts, geometria, contas de zoom). Componentes só são testados onde há estado visível não trivial.
- **Componentes e hooks:** `react-test-renderer` (`create`, `act`), sem Testing Library. O pacote **não está** em `devDependencies`: chega de forma transitiva pelo `jest-expo`. Os componentes de tela substituem `../theme` e `../components/ui` por versões mínimas para não puxar fontes, Reanimated e SVG.
- **Servidores reais:** `dev-proxy.test.ts` sobe servidores `http` do Node de verdade, sem mock.
- **Tipos:** `@types/jest` ^29; o `tests/setup.ts` declara `/// <reference types="jest" />`.
- Nomes de teste em inglês, identificadores do domínio em português.
- Não há cobertura configurada nem testes de ponta a ponta neste repositório.

## Arquivos de teste

| Arquivo | O que cobre | Mocks |
|---|---|---|
| `admin.test.ts` | formatadores de `lib/admin` (`numero`, `porcento`, `duracao`, `segundos`, `diaCurto`) | `lib/supabase` |
| `api.test.ts` | `backendUrl` (web x nativo); `lerFrames` (SSE com resto parcial); `streamChat` (acentos divididos entre pedaços, corpo `{pergunta}`, cabeçalho Bearer); erros HTTP viram `ApiError` (429 com `retryAfter`, 401 `SESSAO_EXPIRADA`, token vazio); chat temporário vai a `/api/chat/temporario` e um 404 nunca cai no chat salvo; eventos desconhecidos são descartados | `expo/fetch`, `Platform.OS` |
| `auth.test.ts` | `mapAuthError`, `senhaValida`, `trocarSenha` (confere a senha atual antes; conta só Google cria a primeira), `googleAtivo` (consulta `/auth/v1/settings` uma vez), `pedirRedefinicao` (destino na raiz com barra, sem PKCE, limite de envio e rede, matriz por origem), `concluirGoogle` (código trocado uma vez; erro vira cancelado) | `lib/supabase`, `fetch`, `Platform` |
| `cache.test.ts` | `lib/cache`: conversas mais novas por usuário, limpar, tamanho | AsyncStorage (do setup) |
| `calendario.test.ts` | `lib/calendario`, `lib/grade` e blocos `grade`: layouts de semana, mês e agenda, divisão por choque, dobra de vãos, rótulos de turma | `lib/supabase`, `lib/auth` |
| `chat.test.ts` | redutor `reduzir` (turno completo, status de ferramenta, erro terminal, perguntas seguintes, linhas pendentes salvas) e `traduzirFalha` | `lib/supabase` |
| `comunicados.test.ts` | `escolher` (qual novidade/aviso mostrar) e `urlDaImagem` (caminho do bucket ou URL) | `lib/supabase` |
| `conversations.test.ts` | `rotuloDa`, turno 0 idempotente, nova tentativa sem índice único, conclusão só toca o pendente, erros sobem | `lib/supabase` (cadeia de consulta falsa) |
| `dev-proxy.test.ts` | `scripts/dev-proxy.cjs`: encaminha token e query, preserva 200 e 403, não leva cookie nem Origin, `/apiary` não é proxied, corpo de POST e primeiro frame SSE antes do fim, desconexão do cliente fecha o upstream, 502 em JSON | nenhum (servidores `http` reais) |
| `exclusoes.test.ts` | exclusão adiada com desfazer, efetivação ao sair, callback de falha | `lib/conversations`, `lib/cache` |
| `logo.test.ts` | geometria da marca animada de `lib/logo` (usada pelo `Andamento`) | nenhum |
| `markdown.test.ts` | blocos, `selar`, `temMatematica`, `htmlDaResposta` (escape, KaTeX, `<br>`, tabelas), medida das colunas | nenhum |
| `memoria.test.ts` | `paraMemoria`, `itensDaMemoria`, `semFato`, `tabelaAusente`, `lerMemoria` | `lib/supabase` |
| `onibus-refresh.test.tsx` | hook `useOnibus`: deduplicação, instantâneo e relógio compartilhados, falha e pausa, aborto ao desmontar, rótulos de fonte | `lib/supabase`, `lib/auth`, `buscarOnibus`; `react-test-renderer`; `AppState` |
| `onibus-widget.test.tsx` | componente `Onibus`: estados ao vivo, agendado, falha, atualizando, misto e ampliado | `lib/supabase`, `lib/auth`, `buscarOnibus`, `theme`, `components/ui`, `Moldura`; `react-test-renderer` |
| `temporary-chat.test.tsx` | `useChat` em modo temporário: só RAM, sem cache, AsyncStorage nem notificações, aborto ao descartar | `lib/supabase`, `lib/auth`, `lib/api` (`streamChat`), `lib/cache`, `lib/conversations`, `lib/notificacoes`, `lib/device`; `react-test-renderer` |
| `widgets.test.ts` | parser dos blocos `uspapo-*`, `semWidgets`/`separarWidgets`, polyline, enquadramento e projeção do mapa, `buscarMapa` (cache; falha é esquecida) | `lib/supabase`, `lib/auth`, `fetch` |
| `widgets-novos.test.ts` | layout e setas do currículo (`curva`), ajudantes de horário e busca de ônibus, `prediosDaTurma` da sala, ficha, nota e fragilidade da avaliação | `lib/supabase`, `lib/auth`, `fetch` |
| `zoom.test.ts` | conta pura de `lib/zoom`: limites, pinça preservando o foco, base, mínimo e máximo, degraus | nenhum |

## Lacunas

- Sem teste: `lib/device`, `lib/notificacoes(.web)`, `lib/patrocinio`, `lib/feedback`, `lib/imagem(.web)`, `lib/lugar` e `lib/supabase` (só mockado).
- Telas e rotas: nenhuma. Porta de sessão, leitura do link de recuperação (`lerLinkDeRecuperacao`), fluxo do Google (`entrarComGoogle`), rolagem do chat, telas de administração e de patrocínio.
- Componentes: só `Onibus` (e `Moldura` substituída por mock). Sem teste para `Glass`, `Movimento`, `Chrome`/gaveta (`useGaveta`), `BarraLateral`, `Conversas`, `MenuAncorado`, `Composer`, `Comunicados`, `Andamento`, `Visualizador`, `Resposta`/`useRevelacao`, `Feedback`, `charts`, `theme/index` (persistência do tema). Todo ramo `Platform.OS` de componentes está sem cobertura.
- `useChat`: só o modo temporário e o redutor; retomada de job (`retomar`), parar e a nova tentativa do mesmo `ordem` não têm teste.
- Garantias de contraste citadas em comentários do código não têm teste.
- Sem teste para `scripts/web-head.mjs` (trava da CSP), `scripts/update.sh`, `scripts/mapa-campus.mjs`, `scripts/icones.mjs`, `app.config.js` (canal, `IOS_SEM_PUSH`) nem para a consistência entre `vercel.json` e a trava.
- Sem E2E e sem cobertura medida; o CI não roda `expo export`, então uma quebra do build web só aparece no Vercel.
- `react-test-renderer` depende do `jest-expo` e não está declarado em `package.json`.
