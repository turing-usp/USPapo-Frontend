# Contratos do frontend (lado cliente)

O que o app envia, lê e guarda. Formas de rota, de SSE, de widget e de tabela
estão no [docs/contratos.md do backend](https://github.com/turing-usp/USPapo-Backend/blob/main/docs/contratos.md)
(chamado abaixo de "doc do backend"); aqui ficam só o chamador, a
autenticação e como o app interpreta a resposta. Visão geral:
[arquitetura.md](arquitetura.md).

## Chamadas ao backend

`pedir()` em [`lib/api.ts`](../lib/api.ts) é o **único** montador de pedidos
ao backend; nenhum outro módulo chama `fetch` para ele. `getJson(caminho,
{nulo404})` lê JSON por cima dela (com `nulo404`, um 404 vira `null`). O que
`pedir()` faz em toda chamada:

- **Base** (`backendUrl()`): na web `''` (mesma origem; o Vercel reescreve
  `/api/*` para o Render e, em dev, o Metro encaminha); no nativo,
  `EXPO_PUBLIC_BACKEND_URL` (padrão `http://127.0.0.1:8000`, barras finais
  removidas).
- **Autenticação, igual para todas:** `Authorization: Bearer <access_token do
  Supabase>`, lido na hora por `sessaoAtual()` ([`lib/auth-conta.ts`](../lib/auth-conta.ts), reexportada por `lib/auth.ts`).
  Não há cookie nem id de cliente; nenhuma função recebe o token por
  parâmetro (`streamChat`, `retomarChat` e `pararChat` não o recebem). Token
  vazio: `sair()` e `ApiError("Sua sessão expirou", 401)` antes do pedido.
- **Prazo:** 60 s até a resposta **começar** (`prazoMs`; o relógio para ao
  chegar o cabeçalho, então um stream longo não é cortado). Estourou:
  `ApiError("O USPapo demorou demais para responder. Tente de novo.", 408)`.
  Abortar pelo `signal` do chamador continua sendo aborto, não 408.
- **401:** chama `sair()` ([`lib/sessao.ts`](../lib/sessao.ts); limpa o cache
  offline e os dados do usuário, desregistra o aparelho e encerra a sessão do
  Supabase) e lança "Sua sessão expirou"; a porta de sessão leva a `/login`.
- **429:** a mensagem do servidor ganha "Tente de novo em N segundos" (ou
  minutos, hora; `esperaLegivel`) quando o texto ainda não diz quando.
- **Erros:** corpo `{erro, retry_after?}`; `erroDaResposta` monta
  `ApiError(mensagem, status, retryAfter)` (`retryAfter` do corpo ou do
  cabeçalho `Retry-After`); o texto padrão é "Não consegui falar com o USPapo
  agora. Tente de novo em instantes."
- **503** (servidor cheio, com `Retry-After`): vira `ApiError` com a mensagem
  do servidor; o chat a mostra uma vez e não tenta de novo sozinho.
- `fetch` do pacote `expo/fetch` só em `lib/api.ts` (corpo em streaming); o
  restante do app usa o `fetch` global só para o Supabase e o GoTrue.

| Método e caminho | Chamador | Corpo ou query | Resposta no app |
|---|---|---|---|
| `POST /api/chat` | `streamChat` em `lib/api.ts` | JSON `{pergunta, temporario?, historico?, session_id?, conversa_id?, ordem?}`; `temporario: true` só no chat temporário, que não envia `session_id`, `conversa_id` nem `ordem`; `historico` só se houver turnos (`[{pergunta, resposta}]`, até 6) | SSE, ver abaixo |
| `GET /api/chat/retomar` | `retomarChat` | `conversa`, `ordem` | SSE repetido desde o início do job; também devolve um turno que o servidor já terminou, lido do banco; 404 = sem job (`sem-job` em `lib/useChat.ts`) |
| `POST /api/chat/parar` | `pararChat` | JSON `{conversa_id, ordem}` | ignorada; erros engolidos |
| `GET /api/analytics/resumo` | `carregarResumo` em [`lib/admin.ts`](../lib/admin.ts), via `getJson` | `dias` (1, 7, 30 ou 90) | `{data: Resumo}`; guarda o último por janela; 403 vira mensagem na tela |
| `GET /api/widget/{tipo}` | `buscarWidget` em [`lib/widgets.ts`](../lib/widgets.ts) | os campos do fence que o registro `DADOS_DOS_WIDGETS` lista para o `tipo` (só os preenchidos; tabela em "Widgets: busca comum") | dados do widget; 404 = `null` |
| `GET /api/patrocinio` | [`lib/patrocinio.ts`](../lib/patrocinio.ts) | nenhum | painel `{admin, limites, entidades}` |
| `POST /api/patrocinio/arquivos` | `lib/patrocinio.ts` | query `entidade`, `nome`; corpo = o arquivo, `Content-Type: text/calendar` | `ArquivoDaEntidade` |
| `POST /api/patrocinio/arquivos/{id}/conteudo` | `lib/patrocinio.ts` | o arquivo, `text/calendar` | `ArquivoDaEntidade` |
| `POST /api/patrocinio/arquivos/{id}` | `lib/patrocinio.ts` | JSON `{nome?, descricao?, ativo?}` | `ArquivoDaEntidade` |
| `POST /api/patrocinio/arquivos/{id}/apagar` | `lib/patrocinio.ts` | nenhum | ignorada |
| `GET /api/patrocinio/arquivos/{id}/conteudo` | `lib/patrocinio.ts` | nenhum | `Blob`; nome do arquivo do `Content-Disposition` (`filename="..."`), padrão `calendario.ics` |

Rotas do backend que o app **não** chama: `/api/grade` (os blocos `grade`
antigos viram `tipo=calendario` em `/api/widget/calendario`), as rotas
antigas de widget (`/api/mapa`, `/api/onibus`, `/api/calendario`...), a rota
de diagnóstico e a autenticação por `x-admin-key` (o dev-proxy já não repassa
o cabeçalho).

**Ordem de lançamento:** o app depende de `GET /api/widget/{tipo}` (tipos
`onibus`, `mapa`, `calendario`, `curriculo`, `requisitos`, `sala`,
`avaliacao`, `lugar`), de `temporario` no corpo de `POST /api/chat`, de o
backend criar a conversa e o turno pendente e gravar a resposta antes do `end`
(escritor único) e das RPCs de memória. **Primeiro** aplique no Supabase a
migração `20261209130000_memoria_rpc` (do backend) e faça o deploy do backend;
**depois** publique este OTA ([fluxos.md](fluxos.md#atualizações-ota-expo-updates)).
Sem as RPCs, ligar, desligar e esquecer a memória falham no app.

### Widgets: busca comum

`buscarWidget<T>(tipo, campos, {validadeMs, signal})`
([`lib/widgets.ts`](../lib/widgets.ts)) é a única busca de dados de widget.
`DADOS_DOS_WIDGETS` é o registro: nome do fence -> `tipo` de `GET
/api/widget/{tipo}` e os campos do fence que entram na query (o resto do
fence é estado do próprio widget); `adaptar` reescreve um fence antigo (`grade`).
`caminhoDoWidget` monta `/api/widget/<tipo>?campo=valor` na ordem do registro
e lança em `tipo` desconhecido. `requisitos` não é fence: é o que
`curriculo` pede depois da grade.

- **Cache:** a promessa fica por caminho com validade de 5 min
  (`VALIDADE_MS`) contada a partir da resposta, no máximo 64 entradas
  (`LIMITE_DO_CACHE`; sai a mais antiga). Pedidos em andamento são
  compartilhados. **404 e falha nunca são guardados:** a próxima abertura
  pergunta de novo. `validadeMs: 0` ignora o cache e repassa o `signal`.
- 404 resolve `null` (o widget "sumiu" e não deixa rastro); outro erro vira
  `ApiError` (com o 401 de sempre).
- `onibus` usa `validadeMs: 0` com estado próprio em `lib/useOnibus.ts`:
  relógio de 15 s, nova busca a cada 30 s com o app visível, janela
  automática de 15 min, depois `pausado`; consultas com as mesmas linhas e
  paradas, em maiúsculas, sem repetição e ordenadas, compartilham uma só.

### SSE do chat

- Frames: `: ok` (ping, ignorado) e `data: {json}`. `lerFrames` normaliza
  `\r\n`, separa em `\n\n`, guarda o resto, faz `JSON.parse` de cada linha
  `data:` e aceita só `status`, `text`, `sources`, `error`, `end`. Frame
  malformado ou de tipo desconhecido é descartado; `data:` em várias linhas não
  é suportado.
- Forma dos eventos no app: `{type:'status', text}`, `{type:'text', delta}`,
  `{type:'sources', urls}`, `{type:'error', message}`,
  `{type:'end', turno?, salvo?}`. `salvo === true` quer dizer que o servidor
  já gravou o turno (o redutor guarda em `EstadoChat.salvo` e o app não
  escreve); `turno` é o identificador do turno gravado (`null` se a gravação
  falhou); ambos ausentes em servidor antigo. Formato
  e ordem no servidor: doc do backend, seção "Streaming (SSE) do chat".
- `lerEventos`: resposta não-ok vira `ApiError`; sem corpo legível, `ApiError("A resposta chegou vazia.", 502)`;
  um só `TextDecoder` em modo stream; no fim do corpo processa o resto.
- Reducer `reduzir` ([`lib/chat-reducer.ts`](../lib/chat-reducer.ts)) e linhas (`user`, `assistant`, `erro`, `nota`): ver
  [arquitetura.md](arquitetura.md#uma-pergunta-do-composer-à-resposta).

## Acesso direto ao Supabase

Cliente `supabase-js` em [`lib/supabase.ts`](../lib/supabase.ts), chave anon
pública, JWT do usuário em todo pedido; a proteção é o RLS (definição no doc
do backend, seção "Banco de dados"). A renovação automática do token roda só
com o app ativo: `lib/supabase.ts` chama `startAutoRefresh()` e
`stopAutoRefresh()` conforme o `AppState` (ao voltar, renova se estiver
vencido).

| Objeto | Operações do app | Tela ou módulo | RLS em que se apoia |
|---|---|---|---|
| `conversas` | selecionar (por `user_id`, `atualizada_em` desc, limite 30), um, `upsert` só na reserva (`onConflict id`, ignora duplicata, com plano B de `insert`), atualizar `titulo`/`favorita`/`atualizada_em`, apagar | gaveta, chat, `lib/conversations.ts` | `"conversas proprias"` (`auth.uid() = user_id`); trigger `limitar_favoritas` (máx. 5; o app reconhece o erro por `/favorit/i`) |
| `mensagens` | selecionar `.in('conversa_id', ids)` por `ordem`; só na reserva (`anexarMensagem`, `salvo` falso): `upsert` idempotente do turno pendente (`onConflict conversa_id,ordem`) e atualizar `resposta` só `WHERE resposta IS NULL` | chat, `lib/conversations.ts` | política por `EXISTS` na conversa do usuário |
| `mensagem_feedbacks` | `upsert` (`onConflict conversa_id,mensagem_ordem,user_id`), apagar, selecionar | `components/chat/Feedback.tsx`, `lib/feedback.ts` | `feedback_owner_all` (`user_id = auth.uid()`) |
| `memorias` | **leitura direta** de uma linha (`ativa`, `fatos`) | Configurações, `lib/memoria.ts` | `"memoria propria"`; limite de 8 KB em `fatos` no banco (o app não confere) |
| RPC `memoria_ativar(p_ativa)` | liga ou desliga (`definirMemoriaAtiva`); cria a linha se faltar | `lib/memoria.ts` | só mexe na linha do próprio usuário (exige `auth.uid()`) |
| RPC `memoria_esquecer(textos)` | esquece fatos pelo texto (`removerFatos`); devolve os fatos novos | `lib/memoria.ts` | idem; atômica no servidor |
| RPC `memoria_limpar()` | esquece tudo (`limparMemoria`); devolve `{}` | `lib/memoria.ts` | idem |
| `comunicados` | selecionar, `inicio` desc, limite 20 | `Comunicados.tsx`, `lib/comunicados.ts` | `"comunicados em vigor"` (ativo e dentro da janela); o app filtra `plataformas` |
| `dispositivos` | apagar por `token` | `lib/notificacoes.ts` (sair, desligar) | `authenticated` só tem `SELECT` e `DELETE` |
| RPC `registrar_dispositivo(p_token, p_plataforma)` | chamar (só nativo) | `lib/notificacoes.ts` | `SECURITY DEFINER`, exige `auth.uid()`; guarda os 10 aparelhos mais novos |
| `Perfis` | selecionar `nome, avatar_url, uspapo_role` pelo `id` | `Chrome.tsx` (menu da conta) | `"perfil proprio"`; trigger impede o usuário de mudar o papel |
| Storage `comunicados` (público) | só leitura: `supabase.storage.from('comunicados').getPublicUrl(caminho)` (URL absoluta passa como está) | `urlDaImagem` | bucket público |
| Auth (`supabase.auth`) | `signInWithPassword`, `signUp({data:{nome}, emailRedirectTo})`, `signInWithOAuth` (Google), `exchangeCodeForSession`, `setSession`, `updateUser`, `getSession`, `getUser`, `signOut`, `onAuthStateChange` | `lib/auth*.ts` (barril `lib/auth.ts`), telas de `(auth)`, Configurações, `Chrome.tsx` | GoTrue |
| Auth, HTTP direto | `POST /auth/v1/recover?redirect_to=<raiz do site com barra final>` com `apikey` e corpo `{email}`, **sem PKCE** (o link traz os tokens no fragmento); `GET /auth/v1/settings` (o botão do Google aparece se `external.google` for verdadeiro, ou se a checagem falhar) | `pedirRedefinicao` (`lib/auth-recuperacao.ts`), `googleAtivo` (`lib/auth-google.ts`) | n/a |

As tabelas de patrocínio (`entidades`, `arquivos_entidade`, `eventos` etc.) e o
bucket `patrocinio` são só do backend; o app nunca as toca.

### Dados com dois caminhos de escrita

- **Conversa, turno e resposta** (`conversas`, `mensagens`): **um só
  escritor, o backend**. Ao receber `POST /api/chat` com `conversa_id` e
  `ordem`, ele cria a conversa (turno 0) e o turno pendente e grava a resposta
  antes do `end` (`end.salvo`). O app não escreve quando `salvo` é `true`.
  **Reserva:** com `salvo` falso ou ausente o app chama `anexarMensagem`
  (conversa e turno pendente em inserções idempotentes; resposta só onde
  `resposta IS NULL`, então nunca sobrescreve a do servidor), e grava o
  marcador `*Resposta interrompida.*` quando o Parar vem antes de o stream
  começar. Chat temporário não grava nada.
- **`memorias.fatos`:** o backend grava os fatos; o app lê direto e escreve só
  pelas RPCs `memoria_ativar`, `memoria_esquecer` (por texto, nunca pela
  posição) e `memoria_limpar`, atômicas no servidor: um fato que o backend
  gravou depois de a tela abrir sobrevive.
- **`dispositivos`:** o app registra (RPC) e apaga; o backend lê para enviar
  push e apaga tokens inválidos.
- **Papel de admin:** o app lê `Perfis.uspapo_role` só para mostrar o link do
  painel; o backend decide a autorização por conta própria.
- **Lista de conversas:** Supabase (`lerHistorico`) e a cópia no AsyncStorage,
  mantidas em sincronia só pelo app.
- **E-mail de recuperação:** pedido direto ao GoTrue; o backend não participa.

## Armazenamento local

[`lib/armazenamento.ts`](../lib/armazenamento.ts) é o registro de toda chave
que o app guarda no aparelho (`CHAVES`: chave, formato e escopo) e o único
acesso a elas (`ler`, `gravar`, `lerJson`, `tamanhoDoPrefixo`, `limparPrefixo`,
`limparDadosDoUsuario`). Escopo `usuario` = o que a conta deixou no aparelho
(apagado ao sair); `aparelho` = preferência do aparelho (fica).

| Onde | Chave | Escopo | Formato | Quem grava |
|---|---|---|---|---|
| AsyncStorage | `uspapo:conversas:<userId>` | usuário | JSON `Conversa[]`, mais novas primeiro, até 30 | `lib/cache.ts`; limpo em Configurações (prefixo `uspapo:conversas:`) e ao sair |
| `sessionStorage` (web) | `uspapo:pendente:<id>` | usuário | a primeira pergunta; só chats que não são temporários | `lib/pendentes.ts`; limpo ao sair |
| AsyncStorage | `comunicados:vistos` | aparelho | JSON `string[]` de ids, mais novos primeiro, até 100 | `lib/comunicados.ts` |
| AsyncStorage | `haptics:enabled` | aparelho | `'on'` ou `'off'` (qualquer valor que não `'off'` liga) | `lib/device.ts` |
| AsyncStorage | `notificacoes:ativas` | aparelho | `'on'` ou `'off'` (ausente = ligado) | `lib/notificacoes.ts` e `.web.ts` |
| AsyncStorage | `notificacoes:perguntado` | aparelho | `'1'` (a permissão já foi pedida) | `lib/notificacoes.ts` |
| AsyncStorage | `theme:scheme` | aparelho | `'system'`, `'light'`, `'dark'` ou `'oled'` | `theme/index.tsx` |
| AsyncStorage | sessão do Supabase (chave padrão `sb-<ref>-auth-token`, inclui o verificador PKCE) | fora do registro | do `supabase-js` | `lib/supabase.ts`; o `signOut` a remove |
| Memória | pendentes, chat temporário, resumos do admin, promessas de widget, consultas de ônibus | n/a | n/a | módulos de `lib/` |

**Sair da conta** (`sair()` em [`lib/sessao.ts`](../lib/sessao.ts), usada pelo
botão "Sair" e por qualquer 401 do backend), nesta ordem: desregistra o
aparelho no push (`esquecerAparelho`, com a sessão ainda aberta), encerra a
sessão do Supabase e apaga as chaves de escopo `usuario`. Nunca lança;
chamadas simultâneas (uma tela de widgets falhando junto) compartilham uma só.
Depois disso a porta de sessão leva a `/login`.

## Deep links e rotas

Esquema `uspapofe` (`app.json`). Sem `intentFilters` nem links universais.

| Rota | Arquivo | Observação |
|---|---|---|
| `/login`, `/register`, `/reset` | `app/(auth)/` | públicas; `/reset` é o destino da porta de sessão quando há link de recuperação |
| `/auth/callback` | `app/(auth)/auth/callback.tsx` | alvo do deep link `uspapofe://auth/callback?code=...` do Google no nativo; chama `concluirGoogle`, que não faz nada se a tela de login ainda espera o mesmo código |
| `/` | `app/(main)/index.tsx` | novo chat |
| `/chat/<uuid>` e `/chat/temporario-<uuid>` | `app/(main)/chat/[id].tsx` | conversa; a rota temporária só vale em RAM |
| `/settings`, `/patrocinio` | `app/(main)/` | abertas por Configurações; `/patrocinio` é aberta com `as never` (tipos de rota não regenerados) |
| `/analytics` | `app/(admin)/analytics.tsx` | só web (outras plataformas redirecionam para `/`) |
| `uspapofe://login` | `app/(auth)/reset.tsx` | botão "Abrir o app" ao fim da redefinição, em navegador de celular |

Retornos de autenticação:

- **Google, web:** `redirectTo` = `location.origin`; o `supabase-js` troca o
  `?code=` ao iniciar. **Google, nativo:** `skipBrowserRedirect`, abre a URL e
  espera o evento `url` de `Linking`; se o app voltar sem concluir, desiste
  após 1200 ms; se o sistema matou o app, a rota `/auth/callback` conclui.
- **Cadastro:** `emailRedirectTo` = origem do site (web) ou o link do app.
- **Recuperação:** `redirect_to` = raiz do site com barra final (web) ou
  `SITE_URL` (nativo; [`lib/config.ts`](../lib/config.ts), constante
  `https://uspapo.turingusp.com`). O site lê
  `#access_token=...&refresh_token=...&type=recovery` na carga, apaga o
  fragmento com `history.replaceState` e aplica `setSession`; `otp_expired`
  ou `access_denied` viram o estado "expirado".
- A lista de Redirect URLs do Supabase precisa incluir `uspapofe://**` e as
  origens do site (checklist em [fluxos.md](fluxos.md#login-com-google-e-senha)).

## Push

Quem envia é o backend (serviço do Expo); o app só recebe e abre. Conteúdo
lido pelo app: `data.conversa` (id da conversa). Toque na ação padrão abre
`/chat/<conversa>`, uma vez por `request.identifier`. Título e condições de
envio: doc do backend, seção "Job, retomada e parada". Canal Android
`respostas` (importância alta, cor `#f1863d`). Web: notificação local com o
corpo cortado em 120 caracteres, `tag = conversa` e ícone `/icon-192.png`.

## Blocos de widget que o app lê

Um bloco de código cuja primeira palavra do tipo começa com `uspapo-` dentro
do texto da resposta ([`lib/widgets.ts`](../lib/widgets.ts)). Cada tipo busca
o que precisa em `GET /api/widget/{tipo}` (campos lidos abaixo). O corpo são pares
`chave=valor` separados por espaço (o valor não leva espaço; corta-se no
primeiro `=`; tokens sem `=` são ignorados). A remoção para copiar ou
compartilhar (`semWidgets`) e para o KaTeX (`separarWidgets`) só reconhece
`` ```uspapo-<minúsculas> `` seguido de quebra de linha, sem crase no corpo e
com o fecho em linha própria. Um tipo desconhecido não é desenhado. Campos e
formas das respostas: doc do backend, seção "Widgets nas respostas".

| Tipo | Campos lidos | Endpoint |
|---|---|---|
| `mapa` | `linha`, `de`, `ate`, `origem`, `destino` | `/api/widget/mapa` |
| `onibus` | `linhas`, `paradas` (listas por vírgula) | `/api/widget/onibus` |
| `calendario` | `visao` (`semana`, `mes`, `agenda`; padrão e fallback `semana`), `de`, `ate` (`YYYY-MM-DD`), `itens` (`a:<SIGLA>:<turma>`, `e:<id>`) | `/api/widget/calendario` |
| `grade` (legado) | `turmas=SIGLA:turma,...`, reescrito como `visao=semana` e `itens=a:SIGLA:turma,...` | `/api/widget/calendario` |
| `lugar` | `itens` (`l:<lugar>`, `e:<evento>`, `a:<SIGLA>:<turma>`) | `/api/widget/lugar` |
| `curriculo` | `curso` | `/api/widget/curriculo` e `/api/widget/requisitos` |
| `sala` | `sigla` | `/api/widget/sala` |
| `avaliacao` | `professor`, `ficha` (opcional, ficha inicial) | `/api/widget/avaliacao` |

O mapa usa também a base do campus embutida em `assets/mapa/campus.json`
(sem servidor de tiles).

## Variáveis `EXPO_PUBLIC_*`

Lidas em tempo de build (inlinadas no pacote); são públicas por desenho.
`.env` vale só em desenvolvimento; builds de release (APK, EAS, Vercel)
usam `.env.production`, e variáveis reais do ambiente (Vercel) vencem o arquivo.
O `eas update` desliga os arquivos `.env`, por isso `scripts/update.sh` carrega
o `.env.production` antes.

| Variável | Lida em | Necessária em | No `.env.production` |
|---|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | `lib/supabase.ts` (lança no import se faltar), `lib/comunicados.ts`, `scripts/web-head.mjs` | todas | sim |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | `lib/supabase.ts` (lança se faltar) | todas | sim |
| `EXPO_PUBLIC_BACKEND_URL` | `lib/api.ts` (padrão `http://127.0.0.1:8000`), `metro.config.js` (alvo do proxy de dev) | nativo; na web só no dev server (em produção a web usa `/api`) | sim |

Não são `EXPO_PUBLIC_*`, mas mudam o build: `EXPO_UPDATES_CHANNEL`,
`GOOGLE_SERVICES_JSON` e `IOS_SEM_PUSH` (em [`app.config.js`](../app.config.js);
uso em [fluxos.md](fluxos.md)). O endereço do site não é variável: é a
constante `SITE_URL` de [`lib/config.ts`](../lib/config.ts) (o antigo
`EXPO_PUBLIC_WEB_URL` foi removido); o mesmo endereço também aparece fixo em
`app/(main)/settings.tsx`, e o Supabase e o Render em `vercel.json`.
