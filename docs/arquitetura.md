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
| `nucleo/sessao` | Entrar, cadastrar, recuperar, renovar, sair; a abertura |
| `nucleo/conversa` | A conversa aberta: enviar, acompanhar, revelar o texto, parar |
| `nucleo/feedback` | Avaliação das respostas e o formulário do motivo |
| `nucleo/historico` | Lista da gaveta: busca, renomear, favoritar, apagar com desfazer |
| `nucleo/widgets` | Fila de leitura dos widgets, escolhas, tela cheia, relógio dos ônibus |
| `nucleo/comunicados`, `ajustes`, `preferencias`, `gestao` | Avisos; memória; tema, vibração e gaveta; patrocínio e métricas |
| `nucleo/tipos` | Todos os tipos. `app.ts` os recebe por `app.contract.d.ts`, gerado |
| `app.ts` | Um export por chamada `resource`; delega a `nucleo/widgets.ts`, `formulas.ts`, `tabelas.ts`, `metricas.ts` |

## Rotas

`/` (início), `/chat/:id`, `/settings`, `/patrocinio`, `/analytics` (só web, papel `admin`),
`/login`, `/register`, `/reset` e `/auth/retorno/:u` (volta do login pelo link `uspapofe://`).
Só a tela do topo é montada. Gaveta, comunicado e widget em tela cheia são camadas sobre a rota:
enquanto uma está aberta, a tela de baixo fica `inert`, e Voltar (Android) e Escape fecham a camada
do topo (`voltar`, em `app.contract`).

## Sessão

Os tokens ficam em estado `persist`. Ao abrir, o app renova a sessão enquanto a marca gira; depois,
a cada 40 min. Só uma recusa do Supabase (400, 401 ou 403) encerra a sessão: sem rede, com limite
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

## Widgets

1. `blocosDaResposta` separa os blocos ` ```uspapo-<tipo>` e marca quando o bloco terminou.
2. `pedidosDeWidgets` transforma os blocos em pedidos, cada referência uma vez.
3. A raiz lê um pedido por vez e guarda até 64 respostas, com estado `pronto`, `sumiu` (404) ou `falhou`.
4. `nucleo/widgets.ts` calcula o desenho: `pecas` em posição absoluta e `filas` que quebram linha.
5. `ui/widgets.contract` desenha. Em tela cheia, o passo 4 roda de novo na largura e no zoom de lá.

## O que muda por plataforma

`ui/plataforma.contract` é a versão web. `scripts/construir.sh` copia as fontes para
`.construcao/`, troca pelos arquivos de `plataformas/<host>/` e, fora da web, escreve o endereço do
backend nas fontes `/api`. Todo arquivo trocado declara os mesmos nomes.

**Web e Linux.** As páginas saem prontas e com scripts embutidos; `scripts/site.py` gera a CSP com o
hash de cada um. O programa Linux serve esse mesmo build em `127.0.0.1` (primeira porta livre de
47815 a 47818) e encaminha `/api`. A porta é fixa porque o navegador guarda dados por origem.

**Android.** O que o motor do Exact impõe, e como o app responde:

| Limite | Resposta |
|---|---|
| Uma caixa só aparece e só recebe toque dentro da caixa do pai | Menus ficam dentro do painel que os contém, ou no fluxo (`MenuDaLinha`) |
| Um campo nativo só some sob uma camada que o cubra inteiro | A tela sob uma camada fica `inert` |
| Sem desfoque nem sombra | `fundoDoDesfoque` põe uma cor opaca atrás do vidro |
| Vetores são preparados no build: só desenhos literais | `scripts/desenhos.py` e `mapa.py` geram a variante; rotas e setas viram pontos |
| Animações por quadros-chave não existem | `construir.sh` as remove |
| `text-transform` é ignorado | Quem usa `Secao` passa o texto em maiúsculas |
| Texto não tem trechos com estilos | `Linha` desenha palavra por palavra |
| Só `scroll` rola de lado, um eixo por vez | Tabelas e tela cheia usam `scroll` aninhados |
| `String.normalize`, `Intl` e outros não existem, e o erro derruba a função inteira em silêncio | `app.ts` usa tabelas próprias |

**Remendo do Exact.** O Android precisa de
[`plataformas/android/exact-android.patch`](../plataformas/android/exact-android.patch), que o build
aplica no checkout do Exact: guarda de `persist`, relógio e semente de `exactTime()`, bordas
arredondadas com cores por lado, ícones da barra de status, Voltar com uma camada aberta na tela
raiz, sem realce de foco sobre a tela e emoji com a fonte certa. Cada item é candidato a ir para o
projeto do Exact.

## Regras do Exact que já custaram tempo

- Um valor recusado **descarta a mudança inteira em silêncio** e a tela fica como estava. Na web, o
  motivo está em `turn.error`.
- Na web, só fundo, posição, tamanho e texto aceitam valor calculado. Cor de texto, borda, opacidade,
  fonte e altura de linha precisam ser escolhidas entre literais. Um fundo calculado é `#RRGGBB`.
- `app.ts` não tem objeto nem lista mutável no nível do módulo, nem `obj[chave]`; todo export precisa
  ser chamado por um `resource`.
- `navigationBack` é o **id de um controle**, não o nome de uma ação.
- `exact check android` não compila o `app.ts`: só o build mostra esses erros.
