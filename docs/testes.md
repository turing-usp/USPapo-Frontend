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
segredos. O `npm ci` executa o `postinstall` (`scripts/katex.mjs`: copia o KaTeX para
`public/katex` e gera `lib/katex-css.generated.ts`, ignorado pelo git), que só
precisa de rede para instalar os pacotes. Num clone novo rode `npm ci` (ou
`node scripts/katex.mjs`) antes de `typecheck` e `jest`: sem o arquivo gerado,
`lib/katex-nativo.ts` não compila.

Os tipos globais do Expo (o `hovered` do react-native-web no estado do
`Pressable`, o `require` do Metro) entram por
[`tipos-expo.d.ts`](../tipos-expo.d.ts), versionado. O `expo-env.d.ts` traz a
mesma referência, mas é gerado pela CLI do Expo e ignorado pelo git: num clone
novo (o CI) ele não existe, e sem `tipos-expo.d.ts` o typecheck falhava só lá.

## Convenções

- **Configuração** ([`jest.config.js`](../jest.config.js)): preset `jest-expo`, `testMatch: <rootDir>/tests/**/*.test.ts?(x)`, `setupFiles: tests/setup.ts`. Todos os testes ficam planos em [`tests/`](../tests/) (não há pasta por módulo); um arquivo pode cobrir mais de uma `lib/` (`widgets-novos.test.ts` cobre currículo, ônibus, sala e avaliação).
- **`tests/setup.ts`** (vale para todos): mock oficial do AsyncStorage; mock de `expo-notifications` (o módulo registra ouvintes ao carregar, o que o jest não faz); `EXPO_PUBLIC_SUPABASE_URL=http://supabase.test` e `EXPO_PUBLIC_SUPABASE_ANON_KEY=anon` (sem isso `lib/supabase.ts` lança ao importar); mock de `expo-speech-recognition` (reconhecimento indisponível, permissão negada, `start`/`stop` como `jest.fn`); mocks de `react-native-worklets` (`react-native-worklets/src/mock`) e `react-native-reanimated` (`react-native-reanimated/mock`), porque o lado nativo do Reanimated não existe no jest. Como as variáveis são globais, nenhum teste exercita o caminho "sem variável de ambiente".
- **Mocks por módulo:** quase todo arquivo que importa `lib/` faz `jest.mock('../lib/supabase', () => ({ supabase: ... }))` com um objeto mínimo ou uma cadeia de consulta falsa, e `jest.mock('../lib/auth', () => ({ sessaoAtual: async () => ({ token: ... }) }))` quando a função chama o backend. `fetch` é trocado por função falsa dentro do teste; `Platform.OS` é sobrescrito para cobrir web e nativo.
- **Foco em lógica pura:** o que é testado é o que `lib/` guarda (redutor do chat, parser SSE, layouts, geometria, contas de zoom). Componentes só são testados onde há estado visível não trivial.
- **Componentes e hooks:** `react-test-renderer` (`create`, `act`), sem Testing Library. O pacote está em `devDependencies` (`react-test-renderer` 19.2.3). Os componentes de tela substituem `../theme` (e, quando precisam, `../components/ui`) por versões mínimas para não puxar fontes e SVG; o Reanimated já vem do mock do `setup.ts`.
- **Servidores reais:** `dev-proxy.test.ts` sobe servidores `http` do Node de verdade, sem mock.
- **Tipos:** `@types/jest` ^29; o `tests/setup.ts` declara `/// <reference types="jest" />`.
- Nomes de teste em inglês, identificadores do domínio em português.
- Estado atual: 27 arquivos (suites), 155 testes. Não há cobertura configurada nem testes de ponta a ponta neste repositório.

## Arquivos de teste

| Arquivo | O que cobre | Mocks |
|---|---|---|
| `admin.test.ts` | formatadores de `lib/admin` (`numero`, `porcento`, `duracao`, `segundos`, `diaCurto`) | `lib/supabase` |
| `api.test.ts` | `backendUrl` (web x nativo); `lerFrames` (SSE com resto parcial); `streamChat` (acentos divididos entre pedaços, corpo `{pergunta}`, cabeçalho Bearer); `pedir` (Bearer da sessão, base por plataforma, prazo de 60 s vira 408, abortar pelo chamador não é prazo), `getJson` com `nulo404`; erros HTTP viram `ApiError` (429 com "tente de novo em N s", 401 chama `sair()` uma vez, token vazio); chat temporário vai em `POST /api/chat` com `temporario: true` e sem identificadores; eventos desconhecidos são descartados | `expo/fetch`, `lib/auth`, `lib/sessao`, `Platform.OS` |
| `armazenamento.test.ts` | registro de chaves (únicas, com escopo), prefixo do cache, `sair()` apaga os dados do usuário e do `sessionStorage` e mantém as preferências do aparelho, chamadas simultâneas compartilham uma saída, falha no meio ainda limpa | `lib/supabase`, `lib/notificacoes` |
| `auth.test.ts` | (importa o barril `lib/auth`) `mapAuthError`, `senhaValida`, `trocarSenha` (confere a senha atual antes; conta só Google cria a primeira), `googleAtivo` (consulta `/auth/v1/settings` uma vez), `pedirRedefinicao` (destino na raiz com barra, sem PKCE, limite de envio e rede, matriz por origem), `concluirGoogle` (código trocado uma vez; erro vira cancelado) | `lib/supabase`, `fetch`, `Platform` |
| `cache.test.ts` | `lib/cache`: conversas mais novas por usuário, limpar, tamanho | AsyncStorage (do setup) |
| `calendario.test.ts` | `lib/calendario`, `lib/grade` e blocos `grade`: layouts de semana, mês e agenda, divisão por choque, dobra de vãos, rótulos de turma | `lib/supabase`, `lib/auth` |
| `camadas.test.tsx` | Voltar/Escape fecha só a camada aberta por último (`useFecharComVoltar`); link de calendário só `http(s)` e URL malformada não lança (`urlWeb`); renomear confirma uma vez entre Enter e blur (`umaVez`) | `react-test-renderer`, `BackHandler` |
| `chat-salvo.test.tsx` | escritor único em `useChat`: `end` com `salvo: true` não grava nada no app; sem `salvo` ou com `salvo: false`, o app grava o turno (`anexarMensagem`); o app não cria mais o turno pendente antes de enviar (`streamChat` recebe `{conversaId, ordem}`); reabrir um turno que o servidor terminou: `retomarChat` responde pelo banco, sem gravar; 503 com `Retry-After` mostra a mensagem do servidor uma vez, sem nova tentativa | `lib/supabase`, `lib/auth`, `lib/api` (`streamChat`, `pararChat`, `retomarChat`), `lib/cache`, `lib/conversations`, `lib/notificacoes`, `lib/device`; `react-test-renderer` |
| `chat.test.ts` | redutor `reduzir` (turno completo, status de ferramenta, erro terminal, perguntas seguintes, linhas pendentes salvas) e `traduzirFalha` | `lib/supabase` |
| `comunicados.test.ts` | `escolher` (qual novidade/aviso mostrar) e `urlDaImagem` (caminho do bucket via `getPublicUrl`, ou URL) | `lib/supabase` |
| `conversations.test.ts` | `rotuloDa`, `anexarMensagem` (escritor de reserva: conversa e turno pendente idempotentes, nova tentativa sem índice único, conclusão só onde `resposta IS NULL`), erros sobem | `lib/supabase` (cadeia de consulta falsa) |
| `katex-nativo.test.ts` | `lib/katex-nativo`: o CSS do KaTeX do WebView é autossuficiente (sem URL remota; só as fontes que a resposta usa), uma fórmula real sai com as classes do KaTeX, `facesUsadas` segue o HTML, `cssDasFontes` embute os dados e ignora faces vazias | nenhum |
| `linha-tocavel.test.tsx` | `tintaDoToque`/`tintaDoDestaque` (mais leve no mouse, mais forte pressionado, nenhuma em repouso) e `LinhaTocavel` (botão com o raio e a tinta do estado) | `theme`; `react-test-renderer` |
| `dev-proxy.test.ts` | `scripts/dev-proxy.cjs`: encaminha token e query, preserva 200 e 403, não leva cookie nem Origin, `/apiary` não é proxied, corpo de POST e primeiro frame SSE antes do fim, desconexão do cliente fecha o upstream, 502 em JSON | nenhum (servidores `http` reais) |
| `exclusoes.test.ts` | exclusão adiada com desfazer, efetivação ao sair, callback de falha | `lib/conversations`, `lib/cache` |
| `logo.test.ts` | marca de `lib/logo`: o repouso é o símbolo (`MARCA`) e o caminho de `scripts/icones.mjs`; a largura da `Abertura` é a da splash no `app.json`; os tiques somem no laço e voltam; as lâminas trocam de lugar a cada volta; o colapso termina no cursor; toda pose cabe na `CAIXA` | nenhum (lê `app.json` e `scripts/icones.mjs`) |
| `vidro.test.tsx` | `NaFrente`: um popup aberto do `fundo` de uma `CamadaDeVidro` aparece na frente da camada (fora da lista que o abriu) e sai com quem o abriu; fora de uma camada, aparece no lugar. `useAreaDaCamada` devolve o tamanho medido da camada, e `posicaoDoMenu` mantém o menu dentro dela (toque longo na borda da gaveta) | `react-test-renderer` |
| `markdown.test.ts` | blocos, `selar`, `temMatematica`, `htmlDaResposta` (escape, KaTeX, `<br>`, tabelas), medida das colunas | nenhum |
| `memoria.test.ts` | `paraMemoria`, `itensDaMemoria`, `semFatos` (por texto, chaves desconhecidas ficam, sem mutar), `tabelaAusente`, `lerMemoria`, `definirMemoriaAtiva`, `removerFatos` e `limparMemoria` (RPCs `memoria_ativar`, `memoria_esquecer`, `memoria_limpar`; falha devolve `null`) | `lib/supabase` |
| `pendentes.test.ts` | `lib/pendentes`: a primeira pergunta fica guardada até o chat tomá-la, `chatTemporario` reconhece o id, a chave do chat temporário (`definirTemporario`/`useTemporario`) avisa quem lê | `react-test-renderer` |
| `onibus-refresh.test.tsx` | hook `useOnibus`: deduplicação, instantâneo e relógio compartilhados, falha e pausa, aborto ao desmontar, rótulos de fonte | `lib/supabase`, `lib/auth`, `buscarWidget`; `react-test-renderer`; `AppState` |
| `onibus-widget.test.tsx` | componente `Onibus`: estados ao vivo, agendado, falha, atualizando, misto e ampliado | `lib/supabase`, `lib/auth`, `buscarWidget`, `theme`, `components/ui`, `Moldura`; `react-test-renderer` |
| `temporary-chat.test.tsx` | `useChat` em modo temporário: só RAM, sem cache, AsyncStorage nem notificações, aborto ao descartar | `lib/supabase`, `lib/auth`, `lib/api` (`streamChat`), `lib/cache`, `lib/conversations`, `lib/notificacoes`, `lib/device`; `react-test-renderer` |
| `widget-de-dados.test.tsx` | `WidgetDeDados`: carregando, dados desenhados depois da medida, mensagem de falha, referência que sumiu não deixa rastro, bloco incompleto não busca; `WidgetRegistrado` desenha tipos conhecidos e omite os desconhecidos | `buscarWidget`, `Moldura`, `components/ui`, `theme`; `react-test-renderer` |
| `widgets-dados.test.ts` | registro `DADOS_DOS_WIDGETS` (caminhos e campos, `grade` vira semana de turmas, tipo desconhecido lança) e o cache de `buscarWidget` (reuso por 5 min, pedidos compartilhados, 404 e falha nunca guardados, limite de 64, `validadeMs: 0` ignora o cache e repassa o `signal`) | `getJson` de `lib/api` |
| `widgets.test.ts` | parser dos blocos `uspapo-*`, `semWidgets`/`separarWidgets`, polyline, enquadramento e projeção do mapa | `lib/supabase`, `lib/auth` |
| `widgets-novos.test.ts` | layout e setas do currículo (`curva`; o fence pede a grade e os requisitos como duas buscas), ajudantes de horário do ônibus, `prediosDaTurma` da sala, ficha, nota e fragilidade da avaliação | `lib/supabase`, `lib/auth`, `fetch` |
| `zoom.test.ts` | conta pura de `lib/zoom`: limites, pinça preservando o foco, base, mínimo e máximo, degraus | nenhum |

## Lacunas

- Sem teste: `lib/device`, `lib/notificacoes(.web)`, `lib/patrocinio`, `lib/feedback`, `lib/imagem(.web)`, `lib/lugar`, `lib/foco` (foco e `inert` são só da web), `lib/config` e `lib/supabase` (só mockado; a renovação por `AppState` não é testada).
- Telas e rotas: nenhuma. Porta de sessão, leitura do link de recuperação (`lerLinkDeRecuperacao`), fluxo do Google (`entrarComGoogle`), rolagem do chat, telas de administração e de patrocínio.
- Componentes: `Onibus`, `WidgetDeDados` (com `Moldura` substituída por mock), `LinhaTocavel` e as camadas de `camadas.test.tsx` (só a lógica de `useFecharComVoltar`, `urlWeb` e `umaVez`, não os componentes). Sem teste para `Glass` (só `NaFrente` e `useAreaDaCamada`, em `vidro.test.tsx`), `Movimento`, `Chrome`/gaveta (`useGaveta`), `BarraLateral`, `Conversas`, `MenuAncorado`, `Composer`, `Comunicados`, `Andamento`, `Visualizador`/`BarraDeZoom`/`useZoom`, `Matematica`, `useScrollDoChat`, `Resposta`/`useRevelacao`, `Feedback`, `charts`, `theme/index` (persistência do tema). Todo ramo `Platform.OS` de componentes está sem cobertura.
- `useChat`: coberto o modo temporário, o redutor, o escritor único (`chat-salvo.test.tsx`, inclusive retomar do banco e o 503); parar e a nova tentativa do mesmo `ordem` não têm teste.
- Garantias de contraste citadas em comentários do código não têm teste.
- Sem teste para `scripts/web-head.mjs` (trava da CSP), `scripts/update.sh`, `scripts/mapa-campus.mjs`, `scripts/icones.mjs` (só o caminho e a caixa, em `logo.test.ts`), `app.config.js` (canal, `IOS_SEM_PUSH`) nem para a consistência entre `vercel.json` e a trava.
- Sem E2E e sem cobertura medida; o CI não roda `expo export`, então uma quebra do build web só aparece no Vercel.
