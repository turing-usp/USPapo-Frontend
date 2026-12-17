# Arquitetura do frontend

O app é um *plano* do Exact: telas, estado e chamadas HTTP declarados em Contract, e funções puras
em TypeScript. Cada plataforma executa o mesmo plano com o próprio motor.

```mermaid
flowchart LR
  SRC["app.contract, nucleo/, telas/, ui/, app.ts"]
  SRC -->|"construir.sh web"| WEB["Site estático (dist/web)"]
  SRC -->|"construir.sh android"| APK["APK: motor em Rust, tela em Canvas"]
  WEB -->|"construir.sh linux"| LIN["Binário: WebKitGTK + servidor local"]
  WEB -->|"/api, mesma origem"| VER["Vercel"] --> BE["Backend (Render)"]
  LIN -->|"/api, mesma origem"| BE
  APK -->|"endereço do backend"| BE
  WEB & LIN & APK -->|"Auth e PostgREST, sob RLS"| SB["Supabase"]
```

## Arquivos

| Onde | O que fica |
|---|---|
| `app.contract` | Todas as fontes HTTP (`source`), as rotas, e a raiz que monta telas e camadas. Requisições, temporizadores e estado só podem existir na raiz: por isso `nucleo/*.contract` são *members* dela |
| `nucleo/sessao` | Entrar, cadastrar, recuperar, renovar, sair; o início sem tela de abertura |
| `nucleo/conversa` | A conversa aberta: enviar (ou pôr na fila), acompanhar, revelar o texto, parar |
| `nucleo/camadas` | O que abre sobre a tela: a folha de baixo, a confirmação com desfazer, o relógio das lâminas |
| `nucleo/entradas` | Entradas por transição: a tela nova, a pergunta enviada, as ações da resposta, a linha do chat temporário |
| `nucleo/hoje` | A saudação e o grupo do dia do início (`/api/hoje`) |
| `nucleo/toque`, `externo` | Vibração; compartilhar e abrir fora. Trocados por plataforma |
| `nucleo/feedback` | Avaliação das respostas e o formulário do motivo |
| `nucleo/historico` | Lista da gaveta: busca, renomear, favoritar, apagar com desfazer |
| `nucleo/widgets` | Fila de leitura dos widgets, escolhas, tela cheia, relógio dos ônibus |
| `nucleo/comunicados`, `ajustes`, `preferencias`, `gestao` | Patrocínio do dia, avisos e Mural; memória; tema, vibração e gaveta; painel de patrocínio e métricas |
| `nucleo/tipos` | Todos os tipos. `app.ts` os recebe por `app.contract.d.ts`, gerado |
| `app.ts` | Um export por chamada `resource`; delega a `nucleo/widgets.ts`, `formulas.ts`, `tabelas.ts`, `metricas.ts`; `nucleo/lista.ts` tem o `item` (índice lido por fatia: o Exact recusa `xs[i]`) |

## Rotas

`/` (início), `/chat/:id`, `/settings` (Você), `/mural`, `/busca`, `/patrocinio`, `/analytics` (só
web, papel `admin`), `/login`, `/register`, `/reset` e `/auth/retorno/:u` (volta do login pelo link
`uspapofe://`). Só a tela do topo é montada. Gaveta, folha de baixo e widget ampliado são camadas
sobre a rota: enquanto uma está aberta, a tela de baixo fica `inert`, e Voltar (Android) e Escape
fecham a camada do topo (`voltar`, em `app.contract`).

A partir de 900 px de largura (`largo`), a tela vira uma folha com raio 30 e margem de 12 sobre a
`janela`: trilho de 72 px no início, gaveta fixa de 296 px nas outras telas, e a folha de baixo e o
widget ampliado viram um painel de 392 px à direita, com a conversa ao lado.

## Sessão

Os tokens ficam em estado `persist`. Não há tela de abertura: o início aparece no primeiro quadro
enquanto o app renova a sessão, e uma pergunta enviada antes disso espera na fila. Depois, renova a
cada 40 min. Só uma recusa do Supabase (400, 401 ou 403) encerra a sessão: sem rede, com limite
estourado ou com o servidor fora do ar, ela continua guardada.

## Uma pergunta, de ponta a ponta

```mermaid
sequenceDiagram
  participant U as Pessoa
  participant A as App
  participant B as Backend
  U->>A: envia
  A->>B: POST /api/chat/iniciar (ids criados no app)
  B-->>A: iniciado
  loop a cada 350 ms
    A->>B: GET /api/chat/eventos?desde=n
    B-->>A: eventos novos, próximo índice, fim
  end
  A->>A: revela o texto em ritmo de leitura
  A->>B: GET /api/widget/{tipo} (bloco completo)
```

O Exact não lê respostas em fluxo em todas as plataformas, então o app consulta em vez de usar SSE.
O backend é o único que grava turnos: uma conversa reaberta vem do Supabase.

## Sem rede

`exactPage().onLine` (o `navigator.onLine` da web) vira `semRede` na raiz. Sem rede, o início ganha
a linha de T13 e uma pergunta enviada fica na fila (`naFila`, "Na fila: sai quando a rede voltar"); a
tarefa `enviarFila` a manda quando a rede volta e a sessão é válida. No Android, o valor vem do remendo
(a rede padrão com capacidade INTERNET).

## Widgets

1. `blocosDaResposta` separa os blocos ` ```uspapo-<tipo>` e marca quando o bloco terminou.
2. `pedidosDeWidgets` transforma os blocos em pedidos, cada referência uma vez.
3. A raiz lê um pedido por vez e guarda até 64 respostas, com estado `pronto`, `sumiu` (404) ou `falhou`.
   Uma leitura sem resposta em 20 s conta como `falhou` (o widget oferece tentar de novo e a fila anda).
4. `nucleo/widgets.ts` calcula o desenho: `pecas` em posição absoluta e `filas` que quebram linha.
5. `ui/widgets.contract` desenha. Em tela cheia, o passo 4 roda de novo na largura e no zoom de lá.

## O que muda por plataforma

`ui/plataforma.contract` é a versão web. `scripts/construir.sh` copia as fontes para
`.construcao/`, troca pelos arquivos de `plataformas/<host>/` e, fora da web, escreve o endereço do
backend nas fontes `/api`. Todo arquivo trocado declara os mesmos nomes.

**Web e Linux.** As páginas saem prontas e com scripts embutidos; `scripts/site.py` gera a CSP com o
hash de cada um. O programa Linux serve esse mesmo build em `127.0.0.1` (primeira porta livre de
47815 a 47818) e encaminha `/api`. A porta é fixa porque o navegador guarda dados por origem.
Um endereço com barra no fim (`/login/`) é redirecionado (308) para o sem barra: nele a página pronta e
o app no navegador discordavam da rota, e a primeira tecla trocava a tela inteira (o campo perdia o
texto e o foco).

**Android.** O que o motor do Exact impõe, e como o app responde:

| Limite | Resposta |
|---|---|
| Uma caixa só aparece e só recebe toque dentro da caixa do pai | Menus ficam dentro do painel que os contém, ou no fluxo (`MenuDaLinha`) |
| Um campo nativo só some sob uma camada que o cubra inteiro | A tela sob uma camada fica `inert` |
| Sem gradiente, desfoque nem sombra | A brasa e a névoa são imagens (`assets/brasa/`), movidas por opacidade e `scale`; a névoa de cima é a de baixo com `rotate="180deg"` |
| Vetores são preparados no build: só desenhos literais | `scripts/desenhos.py` e `mapa.py` geram a variante; rotas e setas viram pontos |
| Um desenho escolhido por condição, ou um caminho calculado, é recusado | Ícones e os quadros das lâminas (`MarcaAnimada`) são glifos de `assets/fonts/Desenhos.ttf`, gerada por `scripts/fonte_dos_desenhos.py`: um nó de texto por uso |
| Animações por quadros-chave não existem | `construir.sh` as remove; o app se move por `transition` (`nucleo/entradas.contract` para o que entra) |
| Gestos só pela linguagem `gesture=` | Gaveta: `swipe` na tela e na lista; folha: `detents(translate, ...)`. O texto do gesto não muda com o app aberto: um nó que perde o gesto perde também a posição. Na web o motor desses gestos não acompanha um nó que o app move e pede WebAssembly na CSP; `construir.sh` os tira e a alça e o fundo da gaveta usam `pan` |
| Um comprimento com fração longa (`11.666666666666666%`) é recusado, e com ele a atualização inteira: o widget ficava carregando para sempre | Toda porcentagem calculada passa por `porcento()` (`ui/base.contract`); `tests/estilos.test.ts` cobra |
| Um nó some no instante em que a opacidade pedida é 0, sem transição | O que desaparece aos poucos vai até 0.01 |
| `text-transform` é ignorado | Quem usa `Secao` passa o texto em maiúsculas |
| Texto não tem trechos com estilos | `Linha` desenha palavra por palavra |
| Só `scroll` rola de lado, um eixo por vez | Tabelas e tela cheia usam `scroll` aninhados |
| `String.normalize`, `Intl` e outros não existem, e o erro derruba a função inteira em silêncio | `app.ts` usa tabelas próprias |

**Remendo do Exact.** O Android precisa de
[`plataformas/android/exact-android.patch`](../plataformas/android/exact-android.patch), que o build
aplica no checkout do Exact: guarda de `persist`, relógio e semente de `exactTime()`, bordas
arredondadas com cores por lado, ícones da barra de status, Voltar com uma camada aberta na tela
raiz, sem realce de foco sobre a tela, emoji com a fonte certa, o tema escuro e "remover animações"
do sistema nas preferências da janela (`prefersColorScheme`, `prefersReducedMotion`) e a rede em
`exactPage().onLine` (o motor passa a reler `onLine`). Para o movimento e o toque: as transições de
opacidade, posição e cor de fundo (o host só animava `scale`); um nó com gesto começa na posição
escrita; o campo nativo acompanha a tela que o contém e passa o teclado à próxima; `haptic`, `focus`,
`blur` e `scrollIntoView`, que o host descartava; a onda do toque some quando o botão se move; um filho que um gesto ou uma transição move deixa de
encobrir o fundo do pai (sem isso, a faixa que a tela deslizada descobre guardava os quadros
anteriores); um nó arredondado com `overflow: hidden` recorta os filhos pela curva (o recorte era
retangular, e um filho opaco pintava cantos quadrados sobre a tela recuada); a
rolagem não estica a tela no fim; e o Voltar preditivo é mais lento e desacelerado. Uma mudança é do
compilador da web, então o comando `exact` tem de ser instalado com o remendo aplicado: transições de
`translate`. Cada item é candidato a ir para o projeto do Exact.

Falta no Android: o tamanho de fonte do sistema não chega ao texto desenhado no canvas (o Exact só o
passa ao texto nativo). Na web, o zoom do navegador amplia tudo.

## Regras do Exact que já custaram tempo

- Um valor recusado **descarta a mudança inteira em silêncio** e a tela fica como estava. Na web, o
  motivo está em `turn.error`.
- Na web, só fundo, posição, tamanho e texto aceitam valor calculado. Cor de texto, borda, opacidade,
  fonte e altura de linha precisam ser escolhidas entre literais. Um fundo calculado é `#RRGGBB`.
- `app.ts` não tem objeto nem lista mutável no nível do módulo, nem `obj[chave]`; todo export precisa
  ser chamado por um `resource`.
- `navigationBack` é o **id de um controle**, não o nome de uma ação.
- Num `url` de `source`, cada `{parâmetro}` é codificado por inteiro (RFC 6570, expansão simples:
  tudo fora de `A–Z a–z 0–9 - . _ ~` vira `%XX`; `engine/core-fetch` e `data/seam/fetch_template.rs`).
  Um `&` ou `,` num id não cria outro filtro do PostgREST; não codifique de novo no `.contract`.
- `exact check android` não compila o `app.ts`: só o build mostra esses erros.
