# Arquitetura do frontend

Visão de sistema do app: o que existe, como as partes se falam e por onde uma
pergunta passa. A interface (componentes, vidro, movimento, widgets na tela,
tema) está em [interface.md](interface.md); procedimentos (APK, OTA, deploy,
Firebase) em [fluxos.md](fluxos.md); o lado cliente de cada contrato em
[contratos.md](contratos.md); testes em [testes.md](testes.md). Formatos de
rota, SSE e widgets: [docs/contratos.md do backend](https://github.com/turing-usp/USPapo-Backend/blob/main/docs/contratos.md).

Um só código Expo (SDK 57, `expo-router`, React Native 0.86, React 19, React
Compiler ligado) gera Android, iOS e o site estático (`web.output: single`).
Regra geral: `app/` monta telas, `components/` desenha, `lib/` guarda dados e
regras (é o que os testes cobrem). Não há biblioteca de estado global: o
estado compartilhado são singletons de módulo (`Map`s e flags) lidos com
`useSyncExternalStore` ou hooks. Nomes de domínio e interface em português.

## Contexto do sistema

```mermaid
flowchart LR
  subgraph Clientes
    AND["App Android"]
    IOS["App iOS"]
    WEB["Navegador (web)"]
  end
  VER["Vercel: site estatico + rewrite /api"]
  BE["Backend FastAPI no Render"]
  SB["Supabase: Auth, tabelas, RPC, bucket comunicados"]
  EXPO["Expo: EAS Update e servico de push"]
  GOO["Google (login OAuth)"]
  WEB -->|"carrega o site"| VER
  VER -->|"/api/* reescrito"| BE
  AND -->|"EXPO_PUBLIC_BACKEND_URL"| BE
  IOS -->|"EXPO_PUBLIC_BACKEND_URL"| BE
  WEB -->|"/api relativo"| VER
  AND & IOS & WEB -->|"supabase-js: Auth, PostgREST, RPC, Storage"| SB
  BE -->|"service key e JWKS"| SB
  BE -->|"envia push"| EXPO
  EXPO -->|"push"| AND
  EXPO -->|"push"| IOS
  AND & IOS -->|"busca OTA"| EXPO
  AND & IOS & WEB -->|"OAuth via Supabase"| GOO
```

- O backend é a única porta para o modelo, as ferramentas e os dados de
  patrocínio; o app chama o backend com `Authorization: Bearer <access_token
  do Supabase>`. Tudo o mais que é do usuário (conversas, feedback, memória,
  dispositivos, perfil) o app lê e grava direto no Supabase, sob RLS.
- O projeto Supabase é compartilhado com outros serviços do Turing (o
  `Perfis` e o Auth são comuns). O frontend não depende de nada fora do
  projeto além do que o diagrama mostra.
- Web: a CSP do `vercel.json` só aceita o próprio site e o host do Supabase;
  por isso o KaTeX da web vem de `public/katex/` (copiado no `postinstall`).
  O `Matematica.tsx` nativo, que roda num WebView, não chama nenhum serviço de
  fora: o CSS do KaTeX com as fontes embutidas (`lib/katex-css.generated.ts`,
  gerado no `postinstall`) e as fontes da marca (lidas do pacote do app) vão
  dentro do HTML de cada resposta. Detalhes em [interface.md](interface.md#resposta-na-tela-componentschat).

## Módulos

```mermaid
flowchart TD
  subgraph app["app/ (expo-router)"]
    ROOT["_layout.tsx: fontes, tema, PortaDeSessao"]
    AUTH["(auth): login, register, reset, auth/callback"]
    MAIN["(main): index, chat/[id], settings, patrocinio"]
    ADM["(admin): analytics, so web"]
  end
  subgraph lib["lib/"]
    API["api.ts: pedir, SSE, retomar, parar"]
    SESS["sessao, armazenamento, config, links"]
    CHAT["chat.ts (barril): useChat, chat-reducer, pendentes"]
    AUTHL["auth.ts (barril: erros, google, recuperacao, conta) + supabase.ts"]
    CONV["conversations, feedback, exclusoes, cache"]
    WID["widgets (registro e busca) + calendario, lugar, mapa, sala, curriculo, avaliacao, onibus"]
    A11Y["voltar, foco, umaVez"]
    NOT["notificacoes (.web), comunicados, memoria, patrocinio, admin"]
    DEV["device, imagem (.web), zoom, logo, markdown"]
  end
  subgraph comp["components/ (ver interface.md)"]
    UI["ui/, Glass, Movimento, Cena, icons, charts, auth"]
    SHELL["Chrome, BarraLateral, Conversas, Comunicados, Composer"]
    CH["chat/: Resposta, Linhas, Andamento, widgets.tsx, WidgetDeDados e os widgets"]
  end
  TH["theme/: paleta, papeis por tema, fontes"]
  ROOT --> AUTH
  ROOT --> MAIN
  ROOT --> ADM
  MAIN --> CHAT
  MAIN --> SHELL
  MAIN --> CH
  AUTH --> AUTHL
  CHAT --> API
  CHAT --> CONV
  CHAT --> NOT
  CH --> WID
  WID --> API
  API --> SESS
  SESS --> AUTHL
  SHELL --> A11Y
  ADM --> NOT
  CONV --> AUTHL
  NOT --> AUTHL
  comp --> TH
  comp --> DEV
```

`lib/chat.ts` e `lib/auth.ts` são barris: `chat` reexporta `chat-reducer`
(`reduzir`, `traduzirFalha`, linhas), `pendentes` (primeira pergunta, chave do
chat temporário, `novoId`) e `useChat` (de `useChat.ts`); `auth` reexporta
`auth-erros`, `auth-google`, `auth-recuperacao` e `auth-conta` (`sessaoAtual`,
`contaDeLogin`, `trocarSenha`). Os imports `'./chat'` e `'./auth'` não mudam.

Dependências entre `lib/`: `api` (`pedir()`, o único montador de pedidos ao
backend) é usado por `chat`, `widgets`, `patrocinio` e `admin`; `api` pega o
token com `auth.sessaoAtual()` e, num 401, chama `sessao.sair()`; `sessao`
usa `armazenamento` (registro das chaves locais), `notificacoes` e
`supabase`; `cache`, `comunicados`, `device`, `notificacoes` e `chat` guardam
dados só pelo `armazenamento`; `chat` usa `api`, `auth`, `cache`,
`conversations`, `device` e `notificacoes`; `exclusoes` usa `cache` e
`conversations`. Os dados dos widgets passam todos por `buscarWidget`
(`widgets.ts`): `calendario`, `curriculo`, `sala`, `lugar`, `mapa` e
`avaliacao` guardam só tipos e contas (sem busca própria); `onibus` e
`useOnibus` têm estado próprio e usam `buscarWidget` sem cache.
`config` (`SITE_URL`), `links` (`urlWeb`, `abrirLink`), `umaVez`, `voltar` e
`foco` são folhas sem dependência de `lib/` (acessibilidade e camadas em
[interface.md](interface.md#acessibilidade)).

## Uma pergunta, do composer à resposta

```mermaid
sequenceDiagram
  participant U as Composer
  participant C as useChat (lib/useChat.ts)
  participant DB as Supabase (mensagens)
  participant A as lib/api.ts
  participant B as Backend
  participant X as Expo push
  U->>C: send(texto)
  C->>A: streamChat(pergunta, historico, session_id, conversa_id, ordem)
  A->>B: POST /api/chat com Bearer
  B->>DB: cria a conversa (turno 0) e o turno pendente
  B-->>A: SSE ping, depois eventos
  loop eventos
    B-->>A: status, text, sources
    A-->>C: reduzir() atualiza as Linhas
  end
  B->>DB: grava a resposta antes do end
  B-->>A: end com turno e salvo
  alt end sem salvo verdadeiro
    C->>DB: anexarMensagem, so onde resposta IS NULL
  end
  C->>C: guardarConversa no cache local
  alt app em segundo plano ou fechado
    B->>DB: o job grava a resposta sozinho
    B->>X: push com conversa
    X-->>U: toque abre /chat/id
  end
  alt usuario volta com turno pendente
    C->>A: retomarChat(conversa, ordem)
    A->>B: GET /api/chat/retomar
    B-->>A: repete os eventos desde o inicio
    Note over C,B: 404 sem job: relê o banco, turno ja terminado vem de la, e so reenvia se ainda pendente
  end
  alt usuario toca Parar
    C->>B: POST /api/chat/parar (sem esperar)
    C->>A: aborta o fetch
    B->>DB: grava o texto parcial com a marca Resposta interrompida
  end
```

Passos e regras (código em [`lib/useChat.ts`](../lib/useChat.ts),
[`lib/chat-reducer.ts`](../lib/chat-reducer.ts), [`lib/pendentes.ts`](../lib/pendentes.ts)
e [`lib/api.ts`](../lib/api.ts)). **O backend é o único escritor** do turno:
cria a conversa (turno 0, título = pergunta, até 80 caracteres) e o turno
pendente ao receber `POST /api/chat`, e grava a resposta antes de mandar o
`end`. O app só escreve como reserva (passo 6).

1. A home gera o id (`novoId()`: `<uuid>` ou `temporario-<uuid>`), guarda a
   pergunta como pendente (`guardarPendente`) e navega para `/chat/<id>`. A tela já nasce
   em `respondendo` com a pergunta na lista.
2. `useChat` lê a conversa (Supabase, com o cache local como reserva) e
   escolhe: turno salvo pendente, retoma (`retomarTurno`); pergunta nova sem
   turnos, `responder(…, 0)`; senão só mostra os turnos salvos.
3. O app não grava nada antes do stream: `streamChat` leva `conversa_id` e
   `ordem` e o servidor cria a conversa e o turno pendente. (Não existe mais
   `enviarTurno`.)
4. `responder` manda `historico` (últimos `CONTEXTO_TURNOS = 6` turnos
   respondidos), `session_id` (id da conversa), `conversa_id` e `ordem` por
   `streamChat`, que usa `expo/fetch` (o `fetch` do React Native não tem corpo
   em streaming). Com `conversa_id` e `ordem`, o backend responde num **job**
   que não depende da conexão: fechar o app ou a aba não interrompe nada.
5. `lerFrames` descarta o que não é `status`, `text`, `sources`, `error`,
   `end`. O redutor puro `reduzir` guarda só o último `status` como etapa
   (cortado em 60 caracteres), acumula `text` na linha `assistant:<ordem>` e
   fecha a linha no `end`. Depois de um `error`, os eventos seguintes são
   ignorados. Fim sem texto vira "A resposta chegou vazia".
6. O `end` pode trazer `turno` e `salvo`. Com `salvo: true` o servidor já
   gravou a resposta e o app **não escreve nada**. Com `salvo` falso ou ausente
   (servidor antigo, ou a gravação falhou) entra o escritor de reserva
   `anexarMensagem` ([`lib/conversations.ts`](../lib/conversations.ts)): insere
   a conversa (turno 0) e o turno pendente de forma idempotente e completa a
   resposta só onde `resposta IS NULL`; falha só é ignorada (o turno fica
   pendente e é reenviado na próxima abertura). Em seguida atualiza o cache
   (`guardarConversa`) e, na web, avisa a aba em segundo plano.
7. Sair da tela só aborta o fetch local; o servidor continua e grava. Ao
   reabrir, o turno pendente é retomado (`GET /api/chat/retomar` repete os
   eventos do começo). Sem job (404, backend reiniciado), o app relê o banco: se
   o turno já terminou, a resposta vem de lá (nada é escrito ou reenviado); só
   reenvia a mesma pergunta (mesma `ordem`, inserção idempotente) se ela
   ainda estiver pendente. Uma queda de rede no meio vira uma linha de erro
   com "Tentar de novo"; não há reconexão automática.
8. **Parar** chama `pararChat` sem esperar e aborta o fetch. A linha aberta é
   fechada com a nota "A resposta foi interrompida."; se o Parar veio antes do
   stream começar (o servidor ainda não tem o que parar), o próprio app grava o
   turno com `*Resposta interrompida.*` (a mesma marca do backend) por
   `anexarMensagem`.
9. **Chat temporário** (`temporario-<uuid>`): `POST /api/chat` com
   `temporario: true` no corpo, sem `session_id`, `conversa_id` nem `ordem`. Nada é lido ou gravado no
   Supabase nem no cache, não há feedback, push ou notificação, e a pergunta
   inicial só existe em RAM. Sem job no servidor, sair da tela no meio perde a
   resposta; `descartar()` apaga a conversa quando o foco sai. O servidor não
   guarda o turno nem usa a memória, mas provedores de IA e ferramentas ainda
   recebem o conteúdo: temporário não é anonimato.
10. Erros viram linhas em português (`traduzirFalha`): sessão (401: `pedir()`
    já chamou `sair()` e a porta de sessão leva a `/login`), limite (429, com
    "Tente de novo em N segundos"), prazo (408, 60 s sem começar a responder),
    rede (`TypeError`), outro. Um 503 com `Retry-After` (servidor cheio) mostra
    a mensagem do servidor uma vez, como erro "outro", sem laço de nova
    tentativa; o usuário reenvia pelo "Tentar de novo".

## Navegação e porta de sessão

Rotas: grupos `(auth)` (público), `(main)` e `(admin)` (com sessão). Tabela
de rotas e deep links em [contratos.md](contratos.md#deep-links-e-rotas).

- `PortaDeSessao` em [`app/_layout.tsx`](../app/_layout.tsx): aplica o link de
  recuperação (lido do fragmento da URL na carga do módulo, só web), consulta
  `supabase.auth.getSession()` e acompanha `onAuthStateChange`. Estados:
  carregando (nada; a `Raiz` mostra por cima a tela de abertura, `Abertura`:
  a marca animada que continua a splash nativa, antes mesmo das fontes, e
  assenta no símbolo quando fontes e sessão chegam; a porta avisa com
  `aoCarregar`), falhou (botão de tentar de novo, que volta a mostrar a
  abertura), recuperação
  pendente (redireciona para `/reset`), sem sessão fora de `(auth)`
  (redireciona para `/login`), senão renderiza as rotas.
- A porta não tira um usuário logado das rotas de `(auth)`; só o login faz
  `router.replace('/')` ao receber uma sessão nova.
- **Papéis:** o app não decide quem é admin nem quem gerencia entidades. O
  grupo `(admin)` só confere `Platform.OS === 'web'`; o link do painel na
  gaveta aparece quando `Perfis.uspapo_role = 'admin'`, mas `/analytics` e
  `/patrocinio` abrem para qualquer conta logada, e quem autoriza é o backend
  (403 vira "Esta conta não tem acesso ao painel."; `GET /api/patrocinio` sem
  entidades vira "Esta conta não gerencia nenhuma entidade").
- Um 401 do backend (e o botão "Sair") passa por `sair()` em
  [`lib/sessao.ts`](../lib/sessao.ts): apaga o cache offline e os dados do
  usuário, desregistra o aparelho e encerra a sessão do Supabase; a porta
  então leva a `/login`.
- `(main)/_layout.tsx` monta o `Chrome` (gaveta, comunicados), registra o
  aparelho para push e trata o toque em notificação.

## Dados e cache offline

- **Dois destinos:** backend (HTTPS, `backendUrl()`: `''` na web, que usa o
  `/api` relativo; no nativo, `EXPO_PUBLIC_BACKEND_URL`, padrão
  `http://127.0.0.1:8000`) e Supabase direto (PostgREST, GoTrue, RPC, Storage).
  O que o app toca no Supabase, com o RLS de que depende, está em
  [contratos.md](contratos.md#acesso-direto-ao-supabase).
- **Sessão:** `lib/supabase.ts` cria o cliente (PKCE, sessão no AsyncStorage,
  `detectSessionInUrl` desligado para fragmentos), que liga e desliga a
  renovação automática do token conforme o `AppState` (só com o app ativo).
  Todo pedido ao backend pega o token na hora com `sessaoAtual()`, dentro de
  `pedir()`.
- **Conversas:** `lib/conversations.ts` (`conversas`, `mensagens`): o app lê
  (`lerHistorico`, `lerConversa`), renomeia, favorita e apaga; quem cria
  conversa e turno é o backend. `anexarMensagem` é só a reserva (inserções
  idempotentes e conclusão que nunca sobrescreve). Favoritas: no máximo
  5, regra no banco.
- **Cache offline** ([`lib/cache.ts`](../lib/cache.ts)): só leitura, 30
  conversas por usuário em `uspapo:conversas:<userId>`. A gaveta grava a
  lista a cada leitura bem-sucedida e a usa se a leitura falha; `useChat` cai
  nele se o Supabase falha. Não há fila de escrita: offline, dá para abrir o
  histórico mas não perguntar (o `fetch` falha com "Sem conexão"). O cache é
  limpo em Configurações e ao sair da conta (`sair()`).
- **Chaves locais** ([`lib/armazenamento.ts`](../lib/armazenamento.ts)):
  registro de todas as chaves do AsyncStorage (e a `sessionStorage` da
  primeira pergunta na web) com formato e escopo (`usuario` ou `aparelho`);
  ao sair só as do usuário são apagadas. Tabela em
  [contratos.md](contratos.md#armazenamento-local).
- **Exclusão com desfazer** (`lib/exclusoes.ts`): a exclusão fica pendente no
  módulo por 6 s; efetiva ao fechar a gaveta, ao agendar outra ou quando o app
  vai para segundo plano.
- **Widgets:** `buscarWidget` guarda a promessa por caminho por 5 min, até
  64 entradas; 404 e falhas não são guardados; `onibus` busca sem cache
  (`validadeMs: 0`). Registro e regras em
  [contratos.md](contratos.md#widgets-busca-comum).

## Notificações

Mesma API, dois arquivos: [`lib/notificacoes.ts`](../lib/notificacoes.ts)
(nativo) e [`lib/notificacoes.web.ts`](../lib/notificacoes.web.ts).

| | Nativo | Web |
|---|---|---|
| Mecanismo | push do Expo (token do `expo-notifications`; o backend envia) | `Notification` do navegador, local |
| Quando | resposta termina com o app fora; o backend manda push | só com a aba fora de foco (`document.visibilityState`); aba fechada não recebe nada |
| Registro | RPC `registrar_dispositivo` (token + plataforma); canal Android `respostas` | nenhum |
| Permissão | pedida uma vez na primeira pergunta (`notificacoes:perguntado`) ou em Configurações | pedida dentro do clique de enviar (`aoPerguntar`) |
| Foco | banner escondido se a conversa do push está na tela | não notifica com a aba visível |
| Toque | abre `/chat/<conversa>` (`useLastNotificationResponse`, uma vez por notificação) | foca a janela e navega |
| Sair | `sair()` chama `esquecerAparelho` (apaga a linha de `dispositivos`) antes do `signOut` | nada |

Chat temporário nunca notifica. Configurações liga e desliga
(`notificacoes:ativas`); desligar no nativo apaga o token. Firebase e o
arquivo do FCM: [fluxos.md](fluxos.md#notificações-push-firebase).

## Comunicados

[`lib/comunicados.ts`](../lib/comunicados.ts) lê a tabela `comunicados`
(RLS só devolve o que está ativo e dentro de `inicio`/`fim`), filtra por
`plataformas` e `Platform.OS`, e escolhe o que mostrar: a **novidade** mais
nova ainda não vista abre sozinha, e o **aviso** mais novo com `pilula` (e não
ocultado) vira a pílula. Os ids vistos ficam no aparelho (`comunicados:vistos`,
até 100). `components/Comunicados.tsx` relê a cada 2 minutos enquanto o app
está ativo. Imagens vêm do bucket público `comunicados`. Falha de leitura
mantém o que está na tela. Como publicar: [fluxos.md](fluxos.md#comunicados-novidades-e-avisos);
o desenho do vidro e da pílula: [interface.md](interface.md).

## Memória

[`lib/memoria.ts`](../lib/memoria.ts) lê e edita a linha do aluno em `memorias`
(`ativa`, `fatos`). O backend grava os fatos (hoje só `observacoes`, lista de
frases; as outras chaves são legado). O app **lê direto** a tabela e **escreve
só por RPC**, atômicas no servidor: `memoria_ativar(p_ativa)`
(`definirMemoriaAtiva`), `memoria_esquecer(textos)` (`removerFatos`, por texto,
nunca por posição: um fato que o backend gravou depois de a tela abrir
sobrevive) e `memoria_limpar()` (`limparMemoria`). As RPCs devolvem os fatos
novos; falha devolve `null`. O cartão em Configurações
some se a tabela não existe ou a leitura falha.

## Patrocínio

[`app/(main)/patrocinio.tsx`](../app/(main)/patrocinio.tsx) e
[`lib/patrocinio.ts`](../lib/patrocinio.ts) falam só com `/api/patrocinio*`;
as tabelas de patrocínio e o bucket são exclusivos do backend. O cartão em
Configurações aparece se `GET /api/patrocinio` devolve alguma entidade. Enviar
`.ics`, trocar versão e baixar usam o seletor de arquivos do navegador (só
web); renomear, publicar/tirar do ar e apagar valem em todas as plataformas.
Como cadastrar entidades: [fluxos.md](fluxos.md#publicar-calendários-de-uma-entidade-patrocínio).

## Atualizações (`expo-updates`)

- Canais: `preview` e `production`, definidos no build (`eas.json`) e no
  cabeçalho `expo-channel-name` posto por [`app.config.js`](../app.config.js)
  a partir de `EXPO_UPDATES_CHANNEL` (padrão `production`).
- `runtimeVersion` com política `fingerprint`: um update só chega a binários
  com o mesmo hash da parte nativa. `fingerprint.config.js` ignora
  `PackageJsonScriptsAll` e `GitIgnore`; `.fingerprintignore` ignora
  `**/.kotlin/**/*`.
- `checkAutomatically: ON_LOAD` e `fallbackToCacheTimeout: 0`: o app abre com
  o pacote em cache, baixa o novo em segundo plano e o aplica na abertura
  seguinte.
- Mudou JavaScript, imagens importadas por JS, `assets/mapa/campus.json` ou
  fontes (carregadas por `require`): OTA. Mudou plugin, ícone, splash,
  campo nativo do `app.json`, `eas.json` ou dependência nativa: novo
  fingerprint, binário novo. Receitas: [fluxos.md](fluxos.md#atualizações-ota-expo-updates).

## Web

- `vercel.json`: build `npm run export:web`, rewrite de `/api/*` para o
  Render, fallback de SPA para `/index.html`, cabeçalhos de segurança (CSP
  com `connect-src 'self'` + Supabase, `img-src` com o Supabase e
  `lh3.googleusercontent.com` para o avatar do Google, HSTS,
  `Permissions-Policy` com só o microfone) e cache imutável em `/_expo/*`.
- `scripts/web-head.mjs`: roda depois do `expo export`. Como a saída é
  `single`, `app/+html.tsx` não vale, então o script troca `lang` para
  `pt-BR`, injeta favicon, ícones, manifest, `theme-color`, descrição e o
  fundo do modo escuro, e **falha o build** se `EXPO_PUBLIC_SUPABASE_URL` não
  estiver em `connect-src`.
- `/api` é sempre relativo; em desenvolvimento o Metro o encaminha ao backend
  ([`scripts/dev-proxy.cjs`](../scripts/dev-proxy.cjs), repassa só
  `authorization`, `content-type`, `content-length`, `accept`).
- O código do painel admin vai no bundle web para todos; a barreira é o
  backend.
- Recuperação de senha termina sempre no site (o link traz os tokens no
  fragmento da URL); o app nativo só pede o e-mail. Fluxo completo em
  [fluxos.md](fluxos.md#login-com-google-e-senha).
- Ouvintes de rolagem e `<style id="uspapo-foco">` globais ficam em
  `app/_layout.tsx` (foco, barras de rolagem, trava do deslocamento do
  viewport sem teclado).

## Limitações conhecidas

- Sem reconexão automática do stream; a retomada acontece ao reabrir a conversa.
- O cache de widgets é por sessão do app (5 min por referência, 64 entradas);
  não há cache em disco.
