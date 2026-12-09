# Contratos do frontend (lado cliente)

O que o app envia, lê e guarda. Formas de rota, de SSE, de widget e de tabela
estão no [docs/contratos.md do backend](https://github.com/turing-usp/USPapo-Backend/blob/main/docs/contratos.md)
(chamado abaixo de "doc do backend"); aqui ficam só o chamador, a
autenticação e como o app interpreta a resposta. Visão geral:
[arquitetura.md](arquitetura.md).

## Chamadas ao backend

Base: `backendUrl()` em [`lib/api.ts`](../lib/api.ts). Na web devolve `''`
(mesma origem; o Vercel reescreve `/api/*` para o Render e, em dev, o Metro
encaminha); no nativo, `EXPO_PUBLIC_BACKEND_URL` (padrão
`http://127.0.0.1:8000`, barras finais removidas).

**Autenticação, igual para todas:** `Authorization: Bearer <access_token do
Supabase>`, lido na hora por `sessaoAtual()` ([`lib/auth.ts`](../lib/auth.ts)).
Não há cookie nem id de cliente. `streamChat` e `retomarChat` lançam
`ApiError("Sua sessão expirou", 401)` antes do pedido se o token vier vazio; as
demais chamadas enviam `Bearer ` vazio e dependem do 401.

**Erros:** corpo `{erro, retry_after?}`. `erroDaResposta` (`lib/api.ts`) monta
`ApiError(mensagem, status, retryAfter)`; todo 401 vira "Sua sessão expirou",
e o texto padrão é "Não consegui falar com o USPapo agora. Tente de novo em
instantes." `retryAfter` (corpo ou cabeçalho `Retry-After`) é lido, mas
nenhuma tela o mostra. `fetch` do pacote `expo/fetch` só em `lib/api.ts`
(corpo em streaming); os demais módulos usam o `fetch` global.

| Método e caminho | Chamador | Corpo ou query | Resposta no app |
|---|---|---|---|
| `POST /api/chat` | `streamChat` em `lib/api.ts` | JSON `{pergunta, historico?, session_id?, conversa_id?, ordem?}`; `historico` só se houver turnos (`[{pergunta, resposta}]`, até 6); `session_id`, `conversa_id` e `ordem` só fora do chat temporário | SSE, ver abaixo |
| `POST /api/chat/temporario` | `streamChat` com `temporario` | igual, sem `session_id`, `conversa_id` e `ordem` | SSE; 404 vira "O backend deste ambiente ainda não oferece chat temporário." |
| `GET /api/chat/retomar` | `retomarChat` | `conversa`, `ordem` | SSE repetido desde o início do job; 404 = sem job (`sem-job` em `lib/chat.ts`) |
| `POST /api/chat/parar` | `pararChat` | JSON `{conversa_id, ordem}` | ignorada; erros engolidos |
| `GET /api/analytics/resumo` | `carregarResumo` em [`lib/admin.ts`](../lib/admin.ts), via `getAdmin` | `dias` (1, 7, 30 ou 90) | `{data: Resumo}`; guarda o último por janela; 403 vira mensagem na tela |
| `GET /api/mapa` | [`lib/mapa.ts`](../lib/mapa.ts) por `buscarDadosDoWidget` | `linha`, `de`, `ate`, `origem`, `destino` (só os preenchidos) | geometria; 404 = `null` |
| `GET /api/calendario` | [`lib/calendario.ts`](../lib/calendario.ts) | `visao`, `de`, `ate`, `itens` (só os preenchidos) | itens e grupos; 404 = `null` |
| `GET /api/lugar` | [`lib/lugar.ts`](../lib/lugar.ts) | `itens` (sempre enviado) | pontos; 404 = `null` |
| `GET /api/sala` | [`lib/sala.ts`](../lib/sala.ts) | `sigla` | turmas e prédios; 404 = `null` |
| `GET /api/curriculo` | [`lib/curriculo.ts`](../lib/curriculo.ts) | `curso` | grade; 404 = `null` |
| `GET /api/curriculo/requisitos` | `lib/curriculo.ts` | `curso` | lista de requisitos; 404 = `null` |
| `GET /api/avaliacao` | [`lib/avaliacao.ts`](../lib/avaliacao.ts) | `professor` | avaliação; 404 = `null` |
| `GET /api/onibus` | [`lib/onibus.ts`](../lib/onibus.ts), com `AbortSignal` | `linhas`, `paradas` (sempre enviados) | chegadas; 404 = `null`; outro erro lança `Error('/api/onibus <status>')`; **sem cache** |
| `GET /api/patrocinio` | [`lib/patrocinio.ts`](../lib/patrocinio.ts) | nenhum | painel `{admin, limites, entidades}` |
| `POST /api/patrocinio/arquivos` | `lib/patrocinio.ts` | query `entidade`, `nome`; corpo = o arquivo, `Content-Type: text/calendar` | `ArquivoDaEntidade` |
| `POST /api/patrocinio/arquivos/{id}/conteudo` | `lib/patrocinio.ts` | o arquivo, `text/calendar` | `ArquivoDaEntidade` |
| `POST /api/patrocinio/arquivos/{id}` | `lib/patrocinio.ts` | JSON `{nome?, descricao?, ativo?}` | `ArquivoDaEntidade` |
| `POST /api/patrocinio/arquivos/{id}/apagar` | `lib/patrocinio.ts` | nenhum | ignorada |
| `GET /api/patrocinio/arquivos/{id}/conteudo` | `lib/patrocinio.ts` | nenhum | `Blob`; nome do arquivo do `Content-Disposition` (`filename="..."`), padrão `calendario.ics` |

Rotas do backend que o app **não** chama: `/api/grade` (os blocos `grade`
antigos são reescritos para `/api/calendario`), a rota de diagnóstico e a
autenticação por `x-admin-key` (o dev-proxy ainda deixa o cabeçalho passar).

### Widgets: busca comum

`buscarDadosDoWidget` ([`lib/widgets.ts`](../lib/widgets.ts)) monta a URL a
partir da rota e dos campos, guarda a **promessa** por `rota?consulta` pelo
resto da sessão (sem TTL nem limite; o 404 resolve `null` e fica guardado;
uma rejeição apaga a entrada e a próxima abertura tenta de novo) e lança
`Error('<rota> <status>')` para outros erros. Sem `AbortSignal` e sem
timeout. `onibus` é a exceção (estado próprio em `lib/useOnibus.ts`: relógio de
15 s, nova busca a cada 30 s com o app visível, janela automática de 15 min,
depois `pausado`; consultas com as mesmas linhas e paradas, em maiúsculas,
sem repetição e ordenadas, compartilham uma só).

### SSE do chat

- Frames: `: ok` (ping, ignorado) e `data: {json}`. `lerFrames` normaliza
  `\r\n`, separa em `\n\n`, guarda o resto, faz `JSON.parse` de cada linha
  `data:` e aceita só `status`, `text`, `sources`, `error`, `end`. Frame
  malformado ou de tipo desconhecido é descartado; `data:` em várias linhas não
  é suportado.
- Forma dos eventos no app: `{type:'status', text}`, `{type:'text', delta}`,
  `{type:'sources', urls}`, `{type:'error', message}`, `{type:'end'}`. Formato
  e ordem no servidor: doc do backend, seção "Streaming (SSE) do chat".
- `lerEventos`: resposta não-ok vira `ApiError`; sem corpo legível, `ApiError("A resposta chegou vazia.", 502)`;
  um só `TextDecoder` em modo stream; no fim do corpo processa o resto.
- Reducer `reduzir` e linhas (`user`, `assistant`, `erro`, `nota`): ver
  [arquitetura.md](arquitetura.md#uma-pergunta-do-composer-à-resposta).

## Acesso direto ao Supabase

Cliente `supabase-js` em [`lib/supabase.ts`](../lib/supabase.ts), chave anon
pública, JWT do usuário em todo pedido; a proteção é o RLS (definição no doc
do backend, seção "Banco de dados").

| Objeto | Operações do app | Tela ou módulo | RLS em que se apoia |
|---|---|---|---|
| `conversas` | selecionar (por `user_id`, `atualizada_em` desc, limite 30), um, `upsert` (`onConflict id`, ignora duplicata, com plano B de `insert`), atualizar `titulo`/`favorita`/`atualizada_em`, apagar | gaveta, chat, `lib/conversations.ts` | `"conversas proprias"` (`auth.uid() = user_id`); trigger `limitar_favoritas` (máx. 5; o app reconhece o erro por `/favorit/i`) |
| `mensagens` | selecionar `.in('conversa_id', ids)` por `ordem`; `upsert` do turno pendente (`onConflict conversa_id,ordem`); atualizar `resposta` só `WHERE resposta IS NULL` | chat, `lib/conversations.ts` | política por `EXISTS` na conversa do usuário |
| `mensagem_feedbacks` | `upsert` (`onConflict conversa_id,mensagem_ordem,user_id`), apagar, selecionar | `components/chat/Feedback.tsx`, `lib/feedback.ts` | `feedback_owner_all` (`user_id = auth.uid()`) |
| `memorias` | selecionar uma linha, `upsert {user_id, ativa}`, atualizar `{fatos, atualizada_em}` | Configurações, `lib/memoria.ts` | `"memoria propria"`; limite de 8 KB em `fatos` no banco (o app não confere) |
| `comunicados` | selecionar, `inicio` desc, limite 20 | `Comunicados.tsx`, `lib/comunicados.ts` | `"comunicados em vigor"` (ativo e dentro da janela); o app filtra `plataformas` |
| `dispositivos` | apagar por `token` | `lib/notificacoes.ts` (sair, desligar) | `authenticated` só tem `SELECT` e `DELETE` |
| RPC `registrar_dispositivo(p_token, p_plataforma)` | chamar (só nativo) | `lib/notificacoes.ts` | `SECURITY DEFINER`, exige `auth.uid()`; guarda os 10 aparelhos mais novos |
| `Perfis` | selecionar `nome, avatar_url, uspapo_role` pelo `id` | `Chrome.tsx` (menu da conta) | `"perfil proprio"`; trigger impede o usuário de mudar o papel |
| Storage `comunicados` (público) | só leitura por URL `<SUPABASE_URL>/storage/v1/object/public/comunicados/<caminho>` (cada segmento codificado; URL absoluta passa como está) | `urlDaImagem` | bucket público |
| Auth (`supabase.auth`) | `signInWithPassword`, `signUp({data:{nome}, emailRedirectTo})`, `signInWithOAuth` (Google), `exchangeCodeForSession`, `setSession`, `updateUser`, `getSession`, `getUser`, `signOut`, `onAuthStateChange` | `lib/auth.ts`, telas de `(auth)`, Configurações, `Chrome.tsx` | GoTrue |
| Auth, HTTP direto | `POST /auth/v1/recover?redirect_to=<raiz do site com barra final>` com `apikey` e corpo `{email}`, **sem PKCE** (o link traz os tokens no fragmento); `GET /auth/v1/settings` (o botão do Google aparece se `external.google` for verdadeiro, ou se a checagem falhar) | `pedirRedefinicao`, `googleAtivo` em `lib/auth.ts` | n/a |

As tabelas de patrocínio (`entidades`, `arquivos_entidade`, `eventos` etc.) e o
bucket `patrocinio` são só do backend; o app nunca as toca.

### Dados com dois caminhos de escrita

- **Resposta de um turno** (`mensagens.resposta`): o job do backend e o app (no
  `end` do stream) tentam gravar; o filtro `resposta IS NULL` faz o primeiro
  vencer e o segundo não sobrescreve. Fontes ou texto podem divergir se os dois
  terminarem com resultados diferentes.
- **Criação do turno:** o app insere o turno pendente e também manda
  `conversa_id` e `ordem` ao backend, que precisa achar a mesma linha.
- **`memorias.fatos`:** o backend grava os fatos; o app lê, remove um ou apaga
  tudo, regravando o objeto inteiro. Último a gravar vence.
- **`dispositivos`:** o app registra (RPC) e apaga; o backend lê para enviar
  push e apaga tokens inválidos.
- **Papel de admin:** o app lê `Perfis.uspapo_role` só para mostrar o link do
  painel; o backend decide a autorização por conta própria.
- **Lista de conversas:** Supabase (`lerHistorico`) e a cópia no AsyncStorage,
  mantidas em sincronia só pelo app.
- **E-mail de recuperação:** pedido direto ao GoTrue; o backend não participa.

## Armazenamento local

| Onde | Chave | Formato | Quem grava |
|---|---|---|---|
| AsyncStorage | `uspapo:conversas:<userId>` | JSON `Conversa[]`, mais novas primeiro, até 30 | `lib/cache.ts`; limpo em Configurações (prefixo `uspapo:conversas:`) |
| AsyncStorage | `comunicados:vistos` | JSON `string[]` de ids, mais novos primeiro, até 100 | `lib/comunicados.ts` |
| AsyncStorage | `haptics:enabled` | `'on'` ou `'off'` (qualquer valor que não `'off'` liga) | `lib/device.ts` |
| AsyncStorage | `notificacoes:ativas` | `'on'` ou `'off'` | `lib/notificacoes.ts` e `.web.ts` |
| AsyncStorage | `notificacoes:perguntado` | `'1'` (a permissão já foi pedida) | `lib/notificacoes.ts` |
| AsyncStorage | `theme:scheme` | `'system'`, `'light'`, `'dark'` ou `'oled'` | `theme/index.tsx` |
| AsyncStorage | sessão do Supabase (chave padrão `sb-<ref>-auth-token`, inclui o verificador PKCE) | do `supabase-js` | `lib/supabase.ts` |
| `sessionStorage` (web) | `uspapo:pendente:<id>` | a primeira pergunta; só chats que não são temporários | `lib/chat.ts` |
| Memória | pendentes, chat temporário, resumos do admin, promessas de widget, consultas de ônibus | n/a | módulos de `lib/` |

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
  `EXPO_PUBLIC_WEB_URL` / `https://uspapo.turingusp.com` (nativo). O site lê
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
do texto da resposta ([`lib/widgets.ts`](../lib/widgets.ts)). O corpo são pares
`chave=valor` separados por espaço (o valor não leva espaço; corta-se no
primeiro `=`; tokens sem `=` são ignorados). A remoção para copiar ou
compartilhar (`semWidgets`) e para o KaTeX (`separarWidgets`) só reconhece
`` ```uspapo-<minúsculas> `` seguido de quebra de linha, sem crase no corpo e
com o fecho em linha própria. Um tipo desconhecido não é desenhado. Campos e
formas das respostas: doc do backend, seção "Widgets nas respostas".

| Tipo | Campos lidos | Endpoint |
|---|---|---|
| `mapa` | `linha`, `de`, `ate`, `origem`, `destino` | `/api/mapa` |
| `onibus` | `linhas`, `paradas` (listas por vírgula) | `/api/onibus` |
| `calendario` | `visao` (`semana`, `mes`, `agenda`; padrão e fallback `semana`), `de`, `ate` (`YYYY-MM-DD`), `itens` (`a:<SIGLA>:<turma>`, `e:<id>`) | `/api/calendario` |
| `grade` (legado) | `turmas=SIGLA:turma,...`, reescrito como `visao=semana` e `itens=a:SIGLA:turma,...` | `/api/calendario` |
| `lugar` | `itens` (`l:<lugar>`, `e:<evento>`, `a:<SIGLA>:<turma>`) | `/api/lugar` |
| `curriculo` | `curso` | `/api/curriculo` e `/api/curriculo/requisitos` |
| `sala` | `sigla` | `/api/sala` |
| `avaliacao` | `professor`, `ficha` (opcional, ficha inicial) | `/api/avaliacao` |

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
| `EXPO_PUBLIC_WEB_URL` | `lib/auth.ts` (padrão `https://uspapo.turingusp.com`) | só no nativo, para o link de recuperação | não (vale o padrão) |

Não são `EXPO_PUBLIC_*`, mas mudam o build: `EXPO_UPDATES_CHANNEL`,
`GOOGLE_SERVICES_JSON` e `IOS_SEM_PUSH` (em [`app.config.js`](../app.config.js);
uso em [fluxos.md](fluxos.md)). O endereço do site também aparece fixo em
`app/(main)/settings.tsx`, e o Supabase e o Render em `vercel.json`.
