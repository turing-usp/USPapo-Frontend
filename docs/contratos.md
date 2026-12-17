# Contratos do frontend (lado cliente)

O que o app chama, lê e guarda. Formatos e limites das rotas:
[docs/contratos.md do backend](https://github.com/turing-usp/USPapo-Backend/blob/main/docs/contratos.md).
Toda chamada HTTP é uma `source` de [`app.contract`](../app.contract).

## Backend

Na web e no Linux as chamadas são relativas (`origin serving`); no Android, `construir.sh` escreve
o endereço do backend. Todas levam `Authorization: Bearer <token do Supabase>`.

| Fonte | Rota | Quando |
|---|---|---|
| `iniciarTurno` | `POST /api/chat/iniciar` | ao enviar; `conversa_id` e `ordem` são criados no app, também no chat temporário. `pergunta`: o que o aluno digitou (nunca vazia, também com chip). `historico`: os últimos 5 pares {pergunta, resposta}. `anexo` `{tipo, id}`: o chip da pergunta (`assunto` com o id do "+", `aviso` com o id do comunicado, `widget` com a chave do widget ampliado; `{"tipo": "", "id": ""}` sem chip). A bolha mostra `perguntaVisivel`, a mesma regra de `pergunta_visivel` do backend. O backend troca cada fence do histórico por uma nota `[Widget <tipo> mostrado ao aluno: …]` |
| `eventosDoTurno` | `GET /api/chat/eventos?conversa&ordem&desde` | a cada 350 ms enquanto responde. 400, 403, 404 e 410 encerram o turno na hora ("Essa resposta não está mais disponível"); queda de rede, 5xx e 429 seguem tentando por ~21 s e depois mostram "Sem conexão" |
| `pararTurno` | `POST /api/chat/parar` | botão Parar |
| `lerHoje` | `GET /api/hoje` | ao abrir o início e a cada 5 min enquanto ele está aberto |
| `lerWidget` | `GET /api/widget/{tipo}` | uma vez por referência; ônibus de novo a cada 30 s, por 15 min |
| `lerRequisitos` | `GET /api/widget/requisitos?curso` | depois de um `curriculo` |
| `alterarMemoria` | `POST /api/memoria` | Configurações, Memória |
| `lerPatrocinio`, `renomearArquivo`, `ativarArquivo`, `apagarArquivo` | `/api/patrocinio...` | Configurações e tela Patrocínio |
| `lerResumo` | `GET /api/admin/resumo?dias` | painel de métricas (web, papel `admin`) |

Eventos lidos: `status`, `text`, `sources`, `error` e `end`. Qualquer outro é ignorado.

`/api/hoje` devolve `onibus`, `cardapio` e `prazo`, cada um nulo quando a fonte falhou. Sem resposta
(backend antigo, sem rede), o início mostra sugestões no lugar do grupo do dia. O minuto do
ônibus desce a cada 15 s no próprio app. `cardapio.ate` é opcional: sem ele, o app considera o almoço
servido até as 15h e o jantar até o fim do dia. Tocar em uma linha envia a pergunta correspondente.

Uma fonte com `body json` manda **todos** os seus parâmetros no corpo, inclusive `token` e `id`. O
backend ignora os que não conhece; uma RPC do Supabase recusaria (por isso `/api/memoria` existe).

### Widgets

Um bloco ` ```uspapo-<tipo> ` com pares `chave=valor`. O app desenha `mapa`, `onibus`, `calendario`,
`grade` (lido como semana do calendário), `lugar`, `curriculo`, `sala`, `avaliacao` e `cardapio`
(`/api/widget/cardapio?itens=<restaurante>&de=<data>`); outro tipo não aparece. O passo a passo do
`mapa` vem em `passos` (partida, a pé, embarque, desembarque, chegada, com os minutos de cada um).
"Ir até lá", no `lugar`, envia a pergunta do trajeto pelo mesmo caminho de uma pergunta digitada; copiar
usa a área de transferência do sistema. `DadosDoWidget`, em [`nucleo/tipos.contract`](../nucleo/tipos.contract), junta todas as
respostas em um tipo com campos opcionais: um campo novo não pode repetir um nome com outro
significado. 404 tira o widget da resposta; outra falha mostra o aviso dentro da moldura.

Um widget novo: o tipo e os campos em `nucleo/widgets.ts` (`TIPOS`, `pedidosDeWidgets`, `moldura` e a
função de desenho), os dados em `tipos.contract`, e teste em `tests/widgets.test.ts`.

## Supabase

Chave anônima, pública por definição, e o token da pessoa; a proteção é a RLS.

| Objeto | Uso |
|---|---|
| Auth | entrar, cadastrar, renovar, recuperar, trocar a senha, sair; `GET /auth/v1/settings` diz se o botão do Google aparece |
| `conversas` | ler as 30 mais recentes, renomear, favoritar (até 5), apagar. Quem cria é o backend |
| `mensagens` | ler |
| `mensagem_feedbacks` | ler, gravar (uma por pessoa e turno: a nova substitui) e apagar a avaliação de uma resposta |
| `memorias` | ler; alterações só por `/api/memoria` |
| `comunicados` e bucket público | ler a cada 2 min. `tipo` `patrocinio` (com `patrocinador` e `link`), `aviso` ou `novidade`; outro tipo é ignorado |
| `Perfis` | ler nome, foto e papel |

O PostgREST trata todo parâmetro desconhecido da URL como filtro. Por isso uma lista relida leva a
versão em um apelido do `select` (`v3:id`), e as gravações usam `columns=`.

## Guardado no aparelho

Estados `persist` da raiz: `token`, `renovador`, `uid`, `email`, `nomeMeta`, `fotoMeta`,
`provedores`, `tema`, `vibracao`, `comunicadosVistos` (avisos ocultos neste aparelho) e
`comunicadosLidos` (avisos já abertos: o contador do Mural). `tema` é `system`, `light` ou `dark`; `oled`, de
versões antigas, vale como escuro.

- **Web e Linux:** `localStorage`, em `exact:settings:org.turingusp.uspapo:1:<nome>`. Todo `persist`
  novo precisa entrar em `web_settings`, no [`app.json`](../app.json): **fora dessa lista, a chave
  leva um código do build e o valor se perde a cada publicação.**
- Na primeira visita, `token`, `renovador`, `uid` e `email` são importados da sessão que o site em
  Expo deixou (`sb-zgvbnmovongrigjoviyu-auth-token`): quem estava logado continua.
- **Android:** um arquivo por valor na pasta privada do app (remendo do Exact).
- Chat temporário não é salvo em lugar nenhum.

## Links de entrada

| Link | O que acontece |
|---|---|
| `https://uspapo.turingusp.com/#access_token=...` | volta do Google, confirmação de cadastro ou recuperação de senha no site e no Linux |
| `uspapofe://auth/callback#access_token=...` | o mesmo no Android: `protocol_handlers`, no `app.json`, leva a `/auth/retorno?url=<link>` |

O login usa o fluxo implícito: a sessão vem no fragmento. `type=recovery` abre `/reset`.

## Links de saída

Só `http(s)` e `mailto` viram link em uma resposta; qualquer outro destino é texto. Imagens em
Markdown não são desenhadas.
