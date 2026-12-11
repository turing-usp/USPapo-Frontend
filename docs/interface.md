# Interface (UI)

Camada de interface do app: componentes, tema, vidro, movimento, gestos e
widgets da resposta. Para navegação, fluxo de dados e `lib/`, veja
[`arquitetura.md`](arquitetura.md); para operação (build, OTA, deploy), veja
[`fluxos.md`](fluxos.md); para testes, [`testes.md`](testes.md).

Regra geral: `components/` só desenha; dados e regras ficam em `lib/`. Nomes
de interface e domínio estão em português (`Botao`, `Conversa`).

## Quem usa quem

```mermaid
flowchart TD
  Paleta["theme/paleta.ts"] --> Tema["theme/index.tsx"]
  Tema --> UI["ui/ (index.ts)"]
  Tema --> Glass["Glass.tsx"]
  Mov["Movimento.tsx"] --> Glass
  Mov --> UI
  Cena["Cena.tsx"] --> Glass
  Icons["icons.tsx"] --> UI
  Layout["app/main/_layout"] --> Chrome["Chrome.tsx"]
  Layout --> Glass
  Chrome --> Barra["BarraLateral.tsx"]
  Chrome --> Conv["Conversas.tsx"]
  Chrome --> Com["Comunicados.tsx"]
  Conv --> Menu["MenuAncorado.tsx"]
  Com --> Resp["chat/Resposta.tsx"]
  Tela["app/main/chat/id"] --> Scroll["lib/useScrollDoChat.ts"]
  Tela --> Linhas["chat/Linhas.tsx"]
  Tela --> Andamento["chat/Andamento.tsx"]
  Tela --> Feedback["chat/Feedback.tsx"]
  Tela --> Composer["Composer.tsx"]
  Linhas --> Resp
  Linhas --> Acoes["chat/AcoesDaMensagem.tsx"]
  Andamento --> MarcaAn["MarcaAnimada.tsx"]
  Raiz["app/_layout"] --> Abertura["Abertura.tsx"]
  Abertura --> MarcaAn
  MarcaAn --> Logo["lib/logo.ts"]
  Icons --> Logo
  Resp --> Reg["chat/widgets.tsx: WidgetRegistrado"]
  Resp --> Mat["Matematica e Matematica.web"]
  Reg --> Widgets["Mapa Onibus Calendario Lugar Curriculo Sala Avaliacao"]
  Widgets --> WDD["chat/WidgetDeDados.tsx"]
  WDD --> Moldura["chat/Moldura.tsx"]
  Moldura --> Visual["chat/Visualizador.tsx"]
  Visual --> Glass
  Visual --> BZ["chat/BarraDeZoom.tsx"]
  Visual --> ZH["lib/zoom-hooks.ts"]
```

Rotas e a pasta `app/` estão em [`arquitetura.md`](arquitetura.md). Quem usa
cada componente:

| Componente | Usado por |
|---|---|
| `Chrome` (com `BarraLateral`, `Conversas`, `Comunicados` e `MenuAncorado` dentro dele) | [`app/(main)/_layout.tsx`](../app/(main)/_layout.tsx) (renderiza `Chrome`, `ArrastarParaAbrir` e `useGaveta`); as telas só importam a constante `ALTURA_CHROME` |
| `Composer` | `index.tsx` (sem `desfoque`) e `chat/[id].tsx` (com `desfoque`) |
| `Glass`, `CamadaDeVidro`, `CongelamentoDaTela` | `(main)/_layout.tsx`, `chat/[id].tsx` (camada própria para o blur do composer), `index.tsx`, `(admin)/analytics.tsx`, `Visualizador` |
| `Cena` (`Tela`, `Backdrop`) | `app/_layout.tsx`, `(auth)/_layout.tsx`, `(main)/_layout.tsx`, `(admin)/_layout.tsx` |
| `Linhas`, `Andamento`, `Feedback`, `AcoesDaMensagem` | só `chat/[id].tsx` |
| `Abertura` | só `app/_layout.tsx` (`Raiz`: tela de abertura, enquanto fontes e sessão carregam) |
| `MarcaAnimada` | `Andamento` e `Abertura` |
| `NaFrente` (de `Glass.tsx`) | `MenuAncorado` (menus da conversa e das mensagens) e o menu da conta (`BarraLateral`) |
| `Resposta` | `Linhas`, `Andamento` (constante `CURSOR`) e `Comunicados` (Markdown dos avisos) |
| `Moldura`, `Visualizador` e os widgets | só pelos blocos de código da `Resposta` |
| `charts` | só `(admin)/analytics.tsx` |
| `auth` (`Divisor`, `OlhoDaSenha`, `RegrasDeSenha`) | login, cadastro, redefinição e Configurações |
| `ui/` (importado como `'./ui'`, que resolve para `ui/index.ts`) | quase todas as telas e componentes |
| `LinhaTocavel` | linhas da gaveta (`BarraLateral`), `MenuAncorado` e `ItemDeMenu`, `Interruptor`, `BotaoDeIcone`, ditado do `Composer`, `auth`, `Avaliacao`, `Sala`, analytics e patrocínio; não as linhas de `Conversas` nem a grade do `Curriculo` |
| `BarraDeZoom` e `useZoom`/`useRodaEteclas` (`lib/zoom-hooks.ts`) | só `Visualizador` |

## Componentes compartilhados e contratos

Caminhos relativos a [`components/`](../components/).

### `ui/` (`components/ui/`)

Pasta com `index.ts`, que reexporta tudo: os imports continuam `from './ui'`.
Arquivos: `Texto.tsx`, `Toque.tsx` (`tintaDoToque`, `tintaDoDestaque`,
`LinhaTocavel`, `ItemDeMenu`; reexporta o tipo `EstadoDoToque`, definido em
`Movimento.tsx`), `Botoes.tsx` (`BotaoDeIcone`, `Botao`, `Interruptor`),
`Campos.tsx` (`Campo`, `ANEL_DE_FOCO`, `useTintaDeCampo`), `Marca.tsx` (`Marca`,
`MarcaDagua`, `Assinatura`) e `Layout.tsx` (`Erro`, `Coluna`, `Cartao`, `Estado`,
`ColunaCentral`).

| Export | Contrato |
|---|---|
| `Texto` | `v`: `titulo` (Changa 2xl), `subtitulo` (Changa lg), `secao` (Changa xs, caixa alta, apagado), `corpo` (padrão), `suave` (corpo sm apagado), `legenda` (corpo xs apagado), `detalhe` (Roboto Mono xs apagado), `link` (corpo sm `accent`); `cor`, `centro`. Na web, texto com `onPress` sublinha ao passar o mouse |
| `BotaoDeIcone` | `icone, rotulo` (obrigatório: rótulo de acessibilidade), `onPress, cor, tamanho=17, lado=32, ativo, rente, desabilitado, animar=true`. Papel `button`, `accessibilityState {selected, disabled}`, `hitSlop` 4. Só "salta" (`Surgir` de 0,5) depois que o ícone ou `ativo` muda uma vez |
| `Botao` | `rotulo, onPress, v` (`primario` \| `secundario`), `icone` (`NomeIcone` ou nó), `carregando, desabilitado, compacto, style, accessibilityLabel`. Altura 48 (36 compacto), pílula. Primário: laranja com texto grafite, pulsa (`pulsar` 1,06) ao virar primário; secundário: `Glass semSombra`. Aperto 0,96 (0,94 compacto); desabilitado a 0,55 de opacidade |
| `Campo` | pílula de vidro com `TextInput` (`icone`, `final`). Foco: anel `ANEL_DE_FOCO = 2` na cor da marca nos quatro lados (via `borda`). `useTintaDeCampo`: placeholder apagado; seleção, cursor e alças na marca (Android: marca a 0,35) |
| `Erro` | papel `alert`: ícone de alerta laranja e texto na cor do texto |
| `Interruptor` | papel `switch`, trilho 48x28, mola 20/420/0,7. O botão é grafite (`paleta.grafite`) sobre o trilho laranja ligado e a cor do texto (`foreground`) desligado |
| `ItemDeMenu` (altura mínima 44), `Cartao`, `Estado`, `Coluna` (largura máx. 1024, ou 768 com `chat`), `ColunaCentral` (largura máx. 448, marca em cima, assinatura embaixo; `KeyboardAvoidingView` com padding no iOS) | primitivas de layout |
| `Marca` | `{logo, fonte, coluna}`: símbolo laranja e nome em Changa, no `accent` |
| `MarcaDagua` | logo de 13 px e "USPapo" em Changa 12, cor apagada, escondida de leitores de tela |
| `Assinatura` | imagotipo do Turing (104 px; branco nos escuros) |
| `tintaDoToque`, `tintaDoDestaque`, `ANEL_DE_FOCO` | `tintaDoToque`: tom de mouse/toque da cor do texto (6% sob o mouse, 10% pressionado); `tintaDoDestaque`: o mesmo para uma linha acesa em repouso (6% parada, 10% no mouse, 14% pressionada) |
| `LinhaTocavel` | `{raio='md' (sm, md, lg, full), cor, destaque, acesa, style, onFocus, onBlur, ...PressableProps}`: o `Pressable` de toda linha ou ícone tocável, com o raio do tema e a tinta do estado (mouse, pressionado, foco; `destaque` fixa o tom de uma linha escolhida, `acesa` usa `tintaDoDestaque`). Substitui as cópias locais do par hover/pressed; fica de fora a lista de `Conversas` e a grade do `Curriculo`, que têm estado próprio |

### `Glass.tsx`

- `Glass`: `variante` (`surface` \| `vidro`; padrão `vidro` com `desfoque` ou `opaco`), `desfoque`, `opaco`, `radius`, `semBorda`, `semSombra`, `borda`, `style`, `movimento`, `origem`, `aperto`, `onPress`, `onLongPress`, `disabled`, `accessibilityLabel`, `testID`, `pointerEvents`.
- Três ramos de renderização: `Pressionavel` (quando tocável), `PainelMovel` (quando há `movimento`) e `View` simples. Camadas, todas com `zIndex -1`: blur opcional, fundo da tela (`opaco`), tinta, tom de toque/mouse (cor do texto a 0,10 / 0,06); por cima, o filete de borda e os filhos.
- `CamadaDeVidro {fundo, frente, painel=false}`: no Android, embrulha o `fundo` num `BlurTargetView` que transborda a tela em `MARGEM_ANDROID = 56` dp e entrega o alvo pelo contexto `Alvo`; nas outras plataformas renderiza `Backdrop` + `fundo`. A `frente` fica por cima como irmã, e por cima dela (`zIndex 35`: acima da barra do chrome, 30, abaixo da gaveta, 40, e do vidro gigante, 50) o que as `NaFrente` de dentro da camada mandaram. `painel`: a camada de um painel `opaco` (a gaveta): o alvo tem exatamente o tamanho do painel, pintado como vidro opaco (fundo, tinta `vidro` e filete), e nunca congela.
- `useAreaDaCamada()`: o tamanho (`{largura, altura}`) da `CamadaDeVidro` mais próxima, medido no layout (`null` fora de uma camada ou antes da primeira medida). Um popup na frente da camada fica dentro dela: além da borda (a da gaveta, sobre o véu) o blur do Android não tem o que amostrar e o painel ficaria translúcido.
- `NaFrente {children}`: mostra os filhos na frente da `CamadaDeVidro` mais próxima, nas coordenadas dela (canto superior esquerdo), por cima de tudo o que ela tem; fora de uma camada, renderiza no lugar. É como um popup aberto de dentro do `fundo` (menu de uma mensagem, de uma conversa da gaveta) fica irmão do que borra, como o blur do Android exige. Os filhos levam as props, não os contextos do caminho.
- `Glass desfoque` sem alvo no Android (fora de qualquer `CamadaDeVidro`) pinta a cor de fundo por baixo da tinta, como um `opaco`, em vez de ficar transparente sem blur.
- `CongelamentoDaTela` / `useCongelarTela(motivo, ativo)`: conta motivos; enquanto houver um ativo, a tela do Android vira textura de GPU.

### `Movimento.tsx`

`MOLA`, `Movimento {opacidade?, escala?, y?}` (SharedValues), `useSurgimento(visivel, {de=0,85, atraso=0, animar=true})` devolve `{montado, movimento, conteudo}`, `Surgir {animar, de, atraso, origem, deslocamento, style}`, `Pressionavel {aperto=0,96, desbotar, opacidade, movimento}`, `pulsar(escala, ate=1,06, atraso=0)`, `useEstiloDoMovimento`, `Entrada {animar=true, duracao=280, subida=0, style}` (fade e subida de entrada, uma vez, ao montar; no lugar do `Animated` do React Native) e o tipo `EstadoDoToque {pressed, hovered?}`. O `style` do `Pressionavel` é estático: o estado do toque vai para os filhos por render prop.

### `Cena.tsx`

`Backdrop` (fundo liso na cor do tema) e `Tela` (entrada de tela, Reanimated).

### `Chrome.tsx`, `BarraLateral.tsx`, `Conversas.tsx`, `MenuAncorado.tsx`, `Comunicados.tsx`

| Export | Contrato |
|---|---|
| `Chrome {gaveta}` | botão de menu, botão de chat temporário (só no início), vaga da pílula de aviso, gaveta, degradê da status bar e `useConta` |
| `useGaveta()` | `{progresso, estado{aberta, assentada, fechada}, arrastar, deslizar, rumar, abrir, fechar}` |
| `ArrastarParaAbrir {gaveta}` | gesto de arrastar que envolve todas as telas |
| `ALTURA_CHROME` | 56 |
| `BarraLateral` | `{conta: PerfilDaBarra{nome,email,foto,admin}, aberta, pesquisaAberta, aoAlternarPesquisa, aoMinimizar, aoNavegar('/' \| '/settings' \| '/analytics'), aoSair, children}`. Conteúdo: marca (abre novo chat), lupa e minimizar; Novo chat; Painel de métricas (só admin, só web); histórico; linha do perfil com menu (abre para cima) e Configurações |
| `Conversas` | `{aberta, assentada, aoAbrir(destino), pesquisaAberta, aoFecharPesquisa}`. Grupos por dia (meia-noite local, campo `atualizada_em`), busca, favoritar, renomear, apagar com desfazer de 6 s, cache offline. Só atualiza a lista depois que a gaveta termina de abrir |
| `MenuAncorado` | `{aberto: {itens: {icone,rotulo,acao}[], ancora:{direita,topo,base}} \| null, aoFechar}`; vidro com blur (`radius.lg`, linhas `md`: concêntricas com o recuo de 4), aberto na frente da camada de vidro (`NaFrente`); fecha com Escape/Voltar (`useFecharComVoltar`); largura 220, linha 44. A camada precisa começar na origem da janela (a das telas e a da gaveta aberta começam); o menu fica dentro dela, a 8 da borda (`posicaoDoMenu(ancora, linhas, area)`, com `useAreaDaCamada`), então o menu de toque longo perto da borda da gaveta não passa para o véu. `BotaoAcoes {rotulo, aoAbrir(ancora), aoSobrevoar, aberto}` e `ancoraDoToque(x, y)` |
| `Comunicados` | `useComunicados`, `PilulaAviso` (pílula de vidro com blur, altura 44, só o título; sem ponto; incha a cada 15 s), `VidroGigante` |

### `Composer.tsx`

`{value, onChange, onSubmit, placeholder='Pergunte sobre a USP', respondendo, onStop, desfoque}`. Pílula com raio concêntrico ao disco de enviar (`RAIO = ALVO/2 + RECUO` = 22 + 8). Limites: `maxLength` 4000, altura máxima de 6 linhas, guarda de 800 ms contra envio duplo. Na web, Enter envia e Shift+Enter quebra linha. Ditado por `useDitado` (`lib/device.ts`); o botão de ditado some enquanto `respondendo`. Rótulos: "Pergunta", "Ditar pergunta" / "Parar ditado", "Enviar pergunta" / "Parar".

### `icons.tsx`

`Icone {nome: NomeIcone, cor, tamanho=20, traco=1,8}` com 42 ícones de traço (`kebab` são três círculos; `dislike` é `like` espelhado), `LogoUSPapo {size=40, cor=laranja}` (o símbolo parado, `MARCA` de `lib/logo.ts`, preenchido), `TuringWordmark`, `GoogleG`.

### Marca do USPapo: `lib/logo.ts`, `MarcaAnimada.tsx`, `Abertura.tsx`

- O símbolo são as duas lâminas da Torre do Relógio na malha isométrica do manual do Turing (conceito "Lâminas", desenhado com `data-manual/malha`; assets em `data-manual/assets/uspapo/`). [`lib/logo.ts`](../lib/logo.ts) monta tudo no plano das lâminas com retângulos e projeta na tela: um caminho só, preenchido. `MARCA {d, caixa}` é o símbolo parado (ícone, `LogoUSPapo`, `scripts/icones.mjs`); `quadro(fase, repouso, colapso, cursor)` é uma pose (worklet); `CAIXA` contém todas as poses; `cursorNaMarca(escala, cursor)` leva o cursor da resposta para as coordenadas da marca.
- O laço: as lâminas dão a volta num quadrado (na tela), a partir de cantos opostos, um passo de cada vez, e trocam de lugar (a torre girando). Os tiques são do símbolo parado: entram sob o vão quando o laço sai do repouso e voltam quando ele assenta. De qualquer ponto do laço a marca assenta (`repouso`) ou colapsa até o cursor (`colapso`), misturando-se ao laço que continua; no colapso a projeção endireita e as lâminas terminam como a barra do cursor.
- [`MarcaAnimada.tsx`](../components/MarcaAnimada.tsx) `{altura, pose: {fase, repouso, colapso}, cursor, tom?, cor?}`: a marca em SVG com `d` e cor animados (`interpolateColor(tom, [laranja, cor])`). O preenchimento é `currentColor`: o react-native-svg na web descarta um `fill` animado em string. `larguraDaMarca(altura)`.
- [`Abertura.tsx`](../components/Abertura.tsx) `{pronta, aoAparecer?, aoSair}`: a tela de abertura, montada pela `Raiz` antes das fontes e do tema. Continua a splash nativa sem emenda: mesma marca, mesmo lugar, mesmo tamanho (`LADO_DA_ABERTURA = 120` dp = `imageWidth` do `app.json`, porque o `expo-splash-screen` encaixa a imagem num quadrado desse lado) e as mesmas cores, as do **sistema** (claro `#ededf5`, escuro `#272830`), não as do tema do app, que a splash não conhece. No primeiro layout chama `aoAparecer` (a `Raiz` esconde a splash, que some em `SAIDA_DA_SPLASH_MS = 200`); aí o laço começa (passo de 520 ms) e roda pelo menos dois passos (`MINIMO_MS`), para a abertura sempre mostrar a torre girando. Com `pronta` (fontes e sessão) e o mínimo cumprido, assenta no símbolo em 480 ms, some em 220 ms sobre a primeira tela e chama `aoSair`. Com movimento reduzido: o símbolo parado e o fade, sem mínimo. `testID="abertura"`.


### `charts.tsx` e `auth.tsx`

- `Colunas {titulo, dados[{chave,valor}], formatar, rotuloX}`: gráfico de colunas com botão "Ver tabela". `Ranking {titulo, itens[{nome,valor}], vazio}`. Só o painel de métricas usa.
- `Divisor`, `OlhoDaSenha`, `RegrasDeSenha`.

## Resposta na tela (`components/chat/`)

- [`Resposta.tsx`](../components/chat/Resposta.tsx) `{texto, streaming, revelar=streaming, aoRevelar}` revela o texto num ritmo constante (`useRevelacao`: `max(30, resto/0,25 s)` caracteres por segundo enquanto chega, `resto/0,08` depois; re-renderiza a cada 50 ms no máximo) em vez de despejar cada pedaço. O markdown é dividido em blocos; cada bloco é memorizado e entra com fade de 280 ms e subida de 6 px. Enquanto chega, `selar` (`lib/markdown.ts`) fecha marcações abertas (`**`, crases). Respostas salvas (`revelar=false`) aparecem inteiras, sem cursor.
- O cursor (`CURSOR = {x:0, y:4, largura:2, altura:18}`) desliza em 120 ms, pisca depois de 600 ms parado e some em 200 ms. É também o ponto de chegada do loader (`Andamento`).
- Links só abrem com `http(s)`/`mailto`; imagens do markdown são ignoradas; as fontes consultadas (`Linhas`) só mostram `http(s)`.
- **Tabelas:** cada coluna recebe uma largura pelo conteúdo, como o layout automático de um navegador (`distribuirColunas` em [`lib/markdown.ts`](../lib/markdown.ts); estimativa de 0,6 em da fonte sm). Se couber, ocupa a largura toda; senão, as colunas de texto quebram linha até um piso confortável; se nem assim couber, rola na horizontal, com nenhuma coluna acima de 60% da caixa. Tem cabeçalho, listras e alinhamento por coluna. Uma tabela que cabe é uma `View` comum: um `ScrollView` desligado vira `touch-action: none` na web e o dedo que começava na tabela não rolava a conversa.
- `<br>`, `<br/>` e `</br>` viram quebra de linha (`quebras`), exceto dentro de código. Os estilos de texto vêm do ancestral mais próximo; `text` e `textgroup` ficam vazios de propósito, senão negrito e títulos saíam como texto comum.
- **LaTeX:** quando a resposta termina e tem fórmula (`\(`, `\[`, `$$`), `Matematica` a renderiza com KaTeX. **Web** (`Matematica.web.tsx`): HTML direto, CSS de `/katex/katex.min.css`, copiado para `public/katex/` no `postinstall` (a CSP do site não permite CDN). **Nativo** (`Matematica.tsx`): um `WebView` de altura automática, **offline e sem terceiros**: `lib/katex-nativo.ts` (`cssDoKatex`) monta o CSS do KaTeX a partir de `lib/katex-css.generated.ts` (gerado pelo `postinstall` em `scripts/katex.mjs`, com as fontes `.woff2` como data URI; ignorado pelo git) e inclui só as faces que o HTML da resposta usa; `lib/fontes-nativas.ts` (`lerFontes`) lê do pacote do app, com `expo-asset` e `expo-file-system`, as fontes da marca que a resposta usa (`facesUsadas`: M PLUS 1p, Changa, Roboto Mono) e `cssDasFontes` as embute em base64. O HTML de cada resposta com fórmula cresce uns 270 a 600 KB; nada é buscado no jsDelivr nem no Google Fonts. Com fórmula, o KaTeX recebe só a prosa e os widgets são desenhados nativos embaixo.
- `Linhas.tsx`: `BolhaUsuario` (a pergunta nova sobe do canto do composer, `Surgir` de 0,8 e subida de 24), `BolhaAssistente` (fontes surgem com `de 0,6`, escalonadas 60 + 45·i ms; rodapé com Copiar, Compartilhar e Feedback entra em 220 ms depois que a resposta termina de ser revelada) e `Fontes`.
- `Feedback.tsx` `{userId, conversaId, ordem, inicial?, acoes?}`: útil / não útil, com motivo (chips) e comentário (até 2000 caracteres), gravados em `mensagem_feedbacks`; atualização otimista.
- `AcoesDaMensagem.tsx`: Copiar (`expo-clipboard`; o ícone vira check por um instante) e Compartilhar (folha do sistema; na web só onde há `navigator.share`) sob cada pergunta e resposta; `MenuDasMensagens` (provedor), `Segurar {texto|null}` e `BotoesDaMensagem {texto, style}`. Copiar e Compartilhar tiram os blocos de widget (`semWidgets`). No app as mensagens não são selecionáveis, para a seleção não disputar o toque longo; na web são.
- **Rolagem da conversa:** a lógica do `ScrollView` de `chat/[id].tsx` está em [`lib/useScrollDoChat.ts`](../lib/useScrollDoChat.ts) (`useScrollDoChat(topo)`): cada turno é um grupo e o último tem ao menos a altura da sala, então o fim da lista é a última pergunta no topo com espaço embaixo; a pergunta recém-enviada sobe até lá e a resposta é escrita nesse espaço; a lista só segue o fim ao abrir a conversa e depois que o usuário rolou até ele (ou tocou a seta que aparece quando há mais abaixo).

### Andamento (loader)

[`Andamento.tsx`](../components/chat/Andamento.tsx) `{estado: pensando | escrevendo | erro | parado, texto, aoTentar?, aoConcluir?}`. Substitui o "digitando": a marca do USPapo (altura 28 px da `CAIXA`) em `MarcaAnimada`, com a pose calculada em worklets no UI thread a cada quadro, e a linha de status ao lado.

| Estado | O que acontece |
|---|---|
| `pensando` | relógio ligado, tom laranja; as lâminas giram (o laço da marca) |
| `escrevendo` | a marca colapsa em 380 ms até o cursor da resposta (`cursorNaMarca(ALTURA / CAIXA.altura, CURSOR)`); o status some deslizando 10 px; depois de 380 ms (0 com movimento reduzido) o relógio para e chama `aoConcluir()` |
| `erro` / `parado` | assenta na marca em 480 ms; tom na cor do texto (erro) ou apagado; "Tentar de novo" só em `erro` com `aoTentar` |

- Ritmo: passo do laço 400 ms (uma volta = 1,6 s), a "respiração" percorre 0,78 da volta; troca do texto de status com saída de 110 ms e entrada de 160 ms.
- O texto de status vem do backend (evento `status` do SSE; o app guarda só o último, até 60 caracteres). Não há tabela de rótulos de ferramentas no app.
- A "respiração" é uma cópia laranja do status cortada em fatias de 8 px sobre o texto apagado (um único layout de texto, glifos alinhados): o número de `Animated.View` cresce com o comprimento do status.
- A cor vem de `MarcaAnimada` (`currentColor`, veja a seção da marca).
- Acessibilidade: o contêiner é `accessibilityLiveRegion="polite"` com `testID="andamento"`; a marca é `aria-hidden`. Com "reduzir movimento", lê `useReducedMotion`: o relógio para e o colapso é imediato.

## Widgets da resposta

Um bloco de código com a linguagem `uspapo-<tipo>` não é impresso, é desenhado. Ele vem no próprio texto da resposta (o contrato do stream não mudou) e fica salvo com ela: a conversa reaberta desenha de novo. O corpo é só uma referência curta de pares `chave=valor` separados por espaço (valor sem espaços), e o widget busca o que precisa. A leitura fica em [`lib/widgets.ts`](../lib/widgets.ts) (`lerWidget`, `separarWidgets`, `semWidgets`) e o que cada fence busca no registro `DADOS_DOS_WIDGETS` do mesmo arquivo; o despacho por `tipo` é o registro de componentes de [`components/chat/widgets.tsx`](../components/chat/widgets.tsx) (`WidgetRegistrado`), sem sequência de `if` em `Resposta.tsx`. Um widget novo é uma linha em cada registro (o TypeScript acusa se faltar uma). Um `tipo` desconhecido (widget de uma versão mais nova) não aparece.

Enquanto o bloco ainda chega, o bloco é selado e `pronto=false`: nada é buscado e a caixa aparece vazia na altura final. Todo widget exporta um componente `memo` com `PropsDoWidget` (`{tipo, campos, pronto}`) e delega a [`WidgetDeDados`](../components/chat/WidgetDeDados.tsx), que cuida do que é comum: busca (`useDadosDoWidget(tipo, campos, ativo)` devolve `carregando | pronto{dados} | sumiu | falhou`), medida da largura, carregando e falha (mensagem `falha` do widget), fade de entrada de 280 ms e a `Moldura`. O widget só informa `quadro(dados)` (título, detalhe, fonte, nome da imagem), `desenhar(dados, largura)`, e opcionalmente `ampliar`, `altura` reservada e `vazio(dados)`. `sumiu` (404) ou `vazio` não desenham nada (`Calendario` some quando vazio, `Avaliacao` quando não há disciplinas). Links vindos de texto que o app não escreveu passam por [`lib/links.ts`](../lib/links.ts): `urlWeb` aceita só `http(s)` e nunca lança (o item de calendário com URL malformada do `.ics` fica sem link) e `abrirLink` só abre `http(s)` e `mailto` (também nos links do markdown da resposta). Não há busca por widget: todas passam por `buscarWidget` (5 min de validade, 64 entradas, 404 e falhas nunca guardados; regras em [contratos.md](contratos.md#widgets-busca-comum)). `Onibus` mantém estado próprio (`lib/useOnibus.ts`) e busca sem cache.

| Fence | Componente / lib | Campos | Endpoint | O que desenha | Interação | Nome da imagem | Fonte no rodapé |
|---|---|---|---|---|---|---|---|
| `mapa` | `Mapa.tsx`, `lib/mapa.ts` | `linha de ate origem destino` | `GET /api/widget/mapa` | SVG: base do campus, trecho do ônibus em `accent` com halo da cor do fundo, paradas, caminhadas pontilhadas (estimativas em linha reta), legenda | nenhuma (estático) | `uspapo-mapa[-linha]` | "Mapa © OpenStreetMap" |
| `onibus` | `Onibus.tsx`, `lib/onibus.ts`, `lib/useOnibus.ts` | `linhas`, `paradas` | `GET /api/widget/onibus` | linhas por sentido com contagem regressiva em Changa; ponto pulsando em `accent` nas passagens ao vivo | botão Atualizar (`extra`); atualização automática a cada 30 s por 15 min, contagem a cada 15 s | `uspapo-onibus-<linha>` | "Consultando a SPTrans..." ou a fonte de cada passagem; cartão misto diz "Ao vivo e agendados" |
| `calendario` (e `grade`, bloco antigo) | `Calendario.tsx`, `lib/calendario.ts` | `visao` (`semana`\|`mes`\|`agenda`), `de`, `ate`, `itens` (`a:<SIGLA>:<turma>`, `e:<id>`); `grade` usa `turmas=` e vira `visao=semana` | `GET /api/widget/calendario` | semana, mês ou agenda, com legenda e avisos de choque | nenhuma dentro do chat | `uspapo-<visao>-<de>` ou `uspapo-grade` | `fontes` do dado, separadas por " · " |
| `lugar` | `Lugar.tsx`, `lib/lugar.ts` | `itens` (`l:`, `e:`, `a:<SIGLA>:<turma>`) | `GET /api/widget/lugar` | alfinetes no `accent` sobre a base do campus (numerados quando há vários; dois eventos no mesmo prédio dividem o alfinete) e lista embaixo | nenhuma | `uspapo-lugar` | `fontes` |
| `curriculo` | `Curriculo.tsx`, `lib/curriculo.ts` | `curso` | `GET /api/widget/curriculo`, depois `GET /api/widget/requisitos` | obrigatórias por semestre ideal em cartões e setas (`curva`) | tocar num cartão acende o que ele pede (borda cheia) e o que libera (tracejada), apaga o resto e mostra um painel de texto | `uspapo-curriculo-<curso>` | "JupiterWeb · currículo desde X" |
| `sala` | `Sala.tsx`, `lib/sala.ts` | `sigla` | `GET /api/widget/sala` | aulas da disciplina (sala e prédio) e prédios da turma sobre a base do campus (`BaseDoCampus`, de `Mapa.tsx`) | chips de turma (botões) | `uspapo-sala-<sigla>` | "USPolis · período" |
| `avaliacao` | `Avaliacao.tsx`, `lib/avaliacao.ts` | `professor`, `ficha` (opcional) | `GET /api/widget/avaliacao` | médias por disciplina e os cinco quesitos da escolhida; Dificuldade na cor do texto (alta é matéria puxada, não defeito); aviso de que é opinião de alunos | escolher a disciplina; link para o USP Avalia (`abrirLink`, só http(s) e mailto) | `uspapo-avaliacao-<professor>` | "USP Avalia · opinião de alunos" |

Notas por widget:

- **Mapa e base do campus:** a base (contorno, prédios, ruas, água, trilhos) vem com o app em [`assets/mapa/campus.json`](../assets/mapa/campus.json) (gerada do OpenStreetMap; veja [`fluxos.md`](fluxos.md)): não há servidor de tiles nem chave. Cores da paleta, variando só a opacidade; legenda e crédito em Roboto Mono.
- **Calendário, semana** (`montarSemana`): dias nas colunas (com a data quando há; sábado e domingo só se usados), tempo em proporção (0,7 px/min), vãos de 90 min ou mais dobrados numa faixa fina, horários exatos no eixo sem sobrepor rótulos, turmas da mesma disciplina no mesmo horário numa caixa ("T2 e T3"), itens de dia inteiro numa faixa em cima, e a coluna dividida quando há choque (contorno tracejado e uma linha de alerta, sem vermelho). Sem `de`, é a grade horária de um conjunto de turmas. **Mês:** grade dos dias com os primeiros itens e "+n". **Agenda:** lista por dia (evento de vários dias é uma linha, "até 07/12"). Cada grupo tem uma cor da paleta com opacidade (texto na cor do texto, contraste >= 7:1 na sigla e >= 4,5:1 na turma); códigos em Roboto Mono; o dia de hoje fica no `accent`. Uma fonte fora do ar vira um aviso e o resto aparece.
- **Ônibus:** cartões com as mesmas linhas e paradas compartilham consulta, relógio e atualizações; consultas em andamento são deduplicadas, sem reaproveitar respostas concluídas. Durante a consulta o cartão diz que está atualizando; em falha, os valores antigos deixam de ser apresentados como atuais; fim da janela automática pede Atualizar. O texto original da resposta continua sendo um registro histórico.

### Moldura, ampliar, baixar e marca d'água

[`Moldura.tsx`](../components/chat/Moldura.tsx) `{titulo, detalhe?, fonte?, extra?, arquivo, pronto, ampliado(largura, altura), children}` é a caixa comum: filete, título em Changa e detalhe em Roboto Mono. Os botões **Ampliar**, **Baixar**, **Compartilhar** (quando `PODE_COMPARTILHAR_IMAGEM`) e o `extra` do widget ficam no canto superior direito, fora da imagem, desabilitados até `pronto`.

- A área quadrada opaca (título, widget e rodapé) é o que vira imagem. `lib/imagem.ts` captura com `react-native-view-shot`, salva na galeria com `expo-media-library` (iOS pede só para adicionar fotos; Android 10+ não pede nada; em versões anteriores ou se a galeria falhar cai na folha de compartilhar) ou compartilha com `expo-sharing`. `lib/imagem.web.ts` baixa o PNG (html2canvas) e compartilha onde o navegador compartilha arquivos.
- Resultado: salvo mostra um check por 1,8 s com háptica e a mensagem ("Imagem baixada." na web, "Imagem salva na galeria."); negado ou falha mostra a mensagem com háptica de erro. A mensagem some em 3 s e é anunciada por `AccessibilityInfo` no app.
- **Marca d'água:** o rodapé (`RodapeDoWidget`, em `Visualizador.tsx`) é uma linha só: a fonte dos dados em Roboto Mono (até 2 linhas) à esquerda e `MarcaDagua` (logo e nome) à direita, igual no chat, em tela cheia e na imagem salva.
- [`Visualizador.tsx`](../components/chat/Visualizador.tsx) (a conta de zoom está em [`lib/zoom-hooks.ts`](../lib/zoom-hooks.ts): `useZoom`, `useRodaEteclas`, `MAXIMO`, `MARGEM`, `PASSO_DO_MOVER`; a barra de −, % e + e as setas de mover, em [`BarraDeZoom.tsx`](../components/chat/BarraDeZoom.tsx)) `{aberto, aoFechar, titulo, detalhe, fonte, acoes, aviso, children(largura, altura)}`: `Modal` em tela cheia. O widget é redesenhado na folha (não é uma imagem esticada), com a folha no `fundo` de uma `CamadaDeVidro` e as barras de controle em pílulas de vidro na `frente`. A folha tem largura máxima por widget (calendário 768, currículo 1024, lugar e sala 640, ônibus 520, avaliação 560).
- **Zoom**, regra única aplicada a cada movimento e nunca corrigida depois (a folha não sai da área entre as barras); cada evento move a folha pela mudança desde o anterior. Pinça com zoom em volta dos dedos (um dedo que pousa ou sai no meio da pinça só registra o novo centro), arrastar com inércia, toque duplo (2,5x e volta), e na web roda do mouse (Ctrl ou pinça do trackpad dá zoom no cursor; fator `exp(-clamp(dy, ±50)·0,01)`) e as teclas `+`, `-` e `0`. Com zoom acima de 100%, uma pílula de vidro com quatro botões de seta (`setaEsquerda`, `enviar`, `descer`, `seta`: "Ver mais à esquerda/acima/abaixo/à direita") move a folha em passos de 96 px (`PASSO_DO_MOVER`, via `mover`), e as setas do teclado fazem o mesmo na web. Botões −, % (volta a 100%, restaurando a vista da abertura) e + em degraus fixos `NIVEIS = [1, 1,25, 1,5, 2, 3, 4]` (`lib/zoom.ts`, testada); "ver tudo" abaixo de 100% numa folha mais alta que a tela. Zoom máximo 4. A medida, o encaixe e os botões rodam no UI thread (`runOnUI`): lido do JS no Android, um valor recém-escrito ainda vinha zerado. Ao fechar, `esquecer()` zera o estado.

## Vidro fosco (`components/Glass.tsx`)

Os controles flutuantes pequenos (botão de menu, botão de chat temporário, pílula de aviso, composer do chat, barras do visualizador e, na web, a faixa da status bar) e todos os popups (menus de ações da conversa, Copiar/Compartilhar das mensagens, menu da conta) usam o mesmo vidro com blur (tinta `vidro`, um pouco mais densa que a dos cartões, para o texto passar no AA do WCAG no ponto mais movimentado de cada tema). O composer do início não tem blur (só tinta). Os painéis grandes (gaveta, vidro gigante) são `opaco`: a mesma tinta e as mesmas bordas sobre a cor de fundo, sem blur. O composer tem só a borda laranja a mais.

Raios: o que flutua sobre a tela e tem uma linha só é pílula (botão de menu, chat temporário, pílula de aviso, seta "ir para o fim", botões); o composer é pílula concêntrica ao disco de enviar; menus `radius.lg` com linhas `md` (16 − recuo 4 = 12); cartões e balões seguem a escala do tema. Raios menores dentro dos widgets (barras, rótulos, blocos do calendário) são do desenho do conteúdo.

As tintas são cores da paleta com opacidade: branco no claro (0,55 `surface` / 0,60 `vidro`), o cinza `#494c56` no escuro (0,40 / 0,50) e no OLED (0,25 / 0,30). O blur é puro, sem saturação, igual nas plataformas: saturar o que está atrás tiraria as cores da paleta. Uma cor de borda passada em `borda` (a laranja do composer, o anel de foco) vai para os quatro lados, porque a cor por lado do filete venceria um `borderColor`. Superfícies dentro do conteúdo (balões, cartões) usam só tinta translúcida, que é barata.

| Plataforma | Painel com `desfoque` | Painel grande (`opaco`) | Status bar | Sombra |
|---|---|---|---|---|
| Web | `backdrop-filter: blur(18px)` no próprio painel; a entrada vai no `movimento` do próprio vidro | cor de fundo + tinta | `Glass desfoque` com a altura de `insets.top` (só quando é diferente de zero) | `shadow*` do RN vira `box-shadow` |
| iOS | `BlurView` do `expo-blur`, `intensity 36`, tint claro/escuro pelo tema | idem | degradê da cor de fundo (0,94 a 0 em `top + 12`), `experimental_backgroundImage` | props `shadow*` |
| Android | `BlurView` com `blurTarget` de `CamadaDeVidro`, método `dimezisBlurViewSdk31Plus`, `intensity 1`, `blurReductionFactor = 4 / raio`; sem alvo no contexto não desenha nada | idem | degradê, como no iOS | `boxShadow` (o tema converte, `comSombra`) |

- **Web:** nunca embrulhe um vidro com blur num elemento com `opacity < 1`: isola o painel do que está atrás e o Chrome mantém o painel sem blur mesmo depois do fade. Use o `movimento` do próprio vidro.
- **Android 12+:** `RenderEffect` (acelerado por hardware). Abaixo disso, o comportamento é o da biblioteca (a documentação do projeto diz: só translúcido; não verificado no código).
- Um `BlurView` não borra o que está dentro dele; por isso `CamadaDeVidro` separa o `fundo` (conteúdo que rola, dentro do `BlurTargetView`) da `frente` (menu, composer). O chat tem a própria camada para o composer. Um popup aberto de dentro do `fundo` vai para a frente com `NaFrente`; a gaveta é uma camada `painel`, então o menu da conta e o das conversas borram a própria gaveta. Um `Glass desfoque` fora de qualquer `CamadaDeVidro` não tem o que borrar no Android: fica opaco (cor de fundo + tinta).
- **Raio igual ao do web:** o CSS usa `blur(σ)`; o `RenderEffect` usa raio com σ = 0,57735·raio + 0,5 em pixels do aparelho, e a BlurView da Dimezis ainda multiplica o raio por 4. `Desfoque` compensa as duas coisas (σ = 18 · `PixelRatio`).
- **Borda do alvo:** o desfoque replica os pixels da borda (`CLAMP`); se o alvo terminasse na borda da tela, o texto que passa ali pulsaria na status bar e no composer ao rolar. Por isso o alvo transborda a tela em 56 dp (pouco mais de 3σ), preenchido pela cor de fundo (`Backdrop`).
- **Custo (Android):** cada vidro com blur renderiza o alvo inteiro (a tela mais a sobra) numa camada fora da tela e refaz o blur a cada quadro, seja qual for o tamanho do vidro (medido: camadas de 1530x2790 px no Galaxy S22). O custo cresce com o número de vidros, não com a área: mantenha poucos. Por isso a faixa da status bar é um degradê do fundo (no iOS também: lá era um vidro de borda dura, visível como faixa sobre o fundo vazio).
- Escalar um bloco grande de texto também custa caro (glifos rasterizados de novo a cada quadro): enquanto o vidro gigante cresce, ele é desenhado de uma textura de GPU (`renderToHardwareTextureAndroid`, com folga para a sombra), e só a textura escala.
- Um `filter` (saturação, contraste) sobre o blur criava uma camada re-rasterizada a cada quadro e derrubava a rolagem para ~12 fps: não use. A BlurView aplica um ruído leve por cima (não configurável sem mexer na biblioteca).
- **Tela congelada:** enquanto um painel grande está em cena (gaveta ou vidro gigante, via `useCongelarTela`), a tela por baixo fica parada sob o véu e vira textura de GPU, e a gaveta também enquanto desliza. Sem isso o Android redesenhava cada ícone, texto e sombra por quadro, e cada blur re-renderizava tudo (medido no S22: GPU de ~10,6 para ~5 ms por quadro). Desligar o blur durante a gaveta também baixava o custo, mas fazia os vidros piscarem ao trocar de aparência: não faça.
- **Sombras:** no Android, a elevação pinta uma caixa escura sob o vidro translúcido; por isso o tema converte a sombra em `boxShadow`. Todo painel `Glass` com `zIndex 0` é um contexto de empilhamento na web; as camadas internas usam `zIndex -1`.

## Movimento (`components/Movimento.tsx`)

As animações "bubbly" rodam no Reanimated, no UI thread, a cada quadro, desde o próprio toque, com uma mola rápida que passa um pouco do tamanho final e volta. A animação começa um quadro depois de montar (os primeiros quadros de uma montagem são longos e engoliriam o começo).

| Item | Especificação |
|---|---|
| `MOLA` (entrada) | amortecimento 14, rigidez 420, massa 0,7 (~0,35 s; 0,85 a ~1,04 a 1) |
| `SOLTURA` | 12 / 520 / 0,6 |
| `APERTO` | 90 ms, out-quad |
| `SAIDA` | 120 ms, in-quad; escala até `1-(1-de)/2` |
| `FADE` | 140 ms, out-quad; o conteúdo aparece depois de a opacidade passar de 0,4 |
| `pulsar` | 150 ms até `ate`, depois `MOLA` |
| `Interruptor` | mola 20 / 420 / 0,7 |
| Gaveta | abrir 280 ms, fechar 220 ms, bezier(0,3; 0,7; 0,4; 1); ao soltar o arrasto, duração `max(120, 2330·resto/|v|)` limitada à do toque. Largura: >= 768 px, 320; senão `min(304, largura-56)` |
| Vidro gigante | opacidade 200 ms out-cubic e escala em mola 16/380/0,8 a partir de 0,94 com subida de 12 pt; saída 180 ms in-cubic até 0,97; começa um quadro depois do primeiro layout |
| Pílula de aviso | surge `de 0,7`; a cada 15 s (`ENTRE_INCHACOS_MS`) incha 1,06 e volta com a mola (`pulsar`); parada entre um e outro |
| Abertura | veja "Marca do USPapo" (splash some em 200 ms, passo de 520 ms, ao menos 2 passos, assentar 480 ms, saída 220 ms) |
| `Tela` (entrada de tela) | Reanimated, 220 ms out-cubic, subida de 10 px, repete a cada foco; a primeira entrada espera o primeiro layout |
| Blocos da resposta, cursor | veja "Resposta na tela" |
| Botões da barra lateral | engrenagem gira 90° em 500 ms; Novo chat amplia a 1,1x; os demais 180 ms in-out-quad (mouse, foco e toque), adaptado do frontend legado para Reanimated |
| Visualizador | assentar 240 ms out-cubic |
| Andamento | veja "Andamento" |
| Ponto "ao vivo" do ônibus | opacidade 1 a 0,35, 700 ms, em laço |

- **Surgir:** menus (ações da conversa, Copiar/Compartilhar, conta), a seta "ir para o fim", a pílula de aviso e o vidro gigante crescem a partir de onde nasceram (o ⋮, o dedo, o avatar): o vidro primeiro, o conteúdo um instante depois, e saem mais rápido. A pergunta enviada, as fontes, o formulário de feedback, o "Conversa apagada", as perguntas frequentes e o botão de enviar/parar surgem com a mesma mola; o check de Copiar e o polegar escolhido saltam. `useSurgimento` controla mostrar/esconder; `Surgir` anima uma vez, ao montar.
- **Pressionar:** todo vidro tocável, o botão laranja, o disco de enviar e o avatar cedem sob o dedo (aperto entre 0,86 e 0,98 conforme o controle) e voltam com a mola (`Pressionavel`); o laranja também perde um pouco de opacidade, porque a paleta não tem laranja mais claro.
- **Laços:** nada deveria ficar em laço com a tela parada, porque cada quadro redesenha os blurs no Android. Exceções hoje: o relógio do `Andamento` enquanto `pensando`, o da `Abertura` enquanto a sessão carrega e o ponto "ao vivo" do widget de ônibus enquanto montado.
- **Movimento reduzido:** o Reanimated pula direto para o fim de cada animação; `Andamento` e `Abertura` leem `useReducedMotion`.
- Não resta `Animated` do React Native no app: tudo roda no Reanimated (`Cena.Tela`, o cursor e os blocos de `Resposta` e de `Linhas` pela `Entrada`, `Calendario`, `Mapa` e o ponto de `Onibus`).

## Gestos e botões equivalentes

Todo gesto tem um botão equivalente; a web usa só os botões (e teclado).

| Gesto | Onde | Equivalente |
|---|---|---|
| Arrastar para a direita abre a gaveta acompanhando o dedo (`activeOffsetX 20`, `failOffsetX -10`, `failOffsetY` ±15; solta por velocidade > 400 px/s ou posição > 50%) | `ArrastarParaAbrir` envolve todas as telas; no iOS a borda esquerda de 24 px fica para o "voltar" do sistema (e o "voltar" por tela inteira do iOS 26 fica desligado, `fullScreenGestureEnabled`); não existe na web | botão de menu "Abrir barra lateral" |
| Arrastar para a esquerda fecha a gaveta | gaveta, painel e véu | toque no véu ("Fechar menu lateral") e "Minimizar barra lateral" |
| Segurar uma mensagem (400 ms) abre Copiar/Compartilhar | `AcoesDaMensagem`; só no app | `BotoesDaMensagem` sob cada mensagem |
| Segurar uma conversa (400 ms) abre o menu dela | `Conversas`; só no app | botão ⋮ "Ações da conversa" |
| Pinça, arrastar com inércia e toque duplo no visualizador | `Visualizador` | barra de zoom (−, %, +), roda e teclas `+ - 0` na web; com zoom, quatro botões de seta e as setas do teclado movem a folha |
| Passar o mouse, pressionar ou focar uma coluna do gráfico | `charts.tsx` | alternar "Ver tabela" |
| Escape / Voltar do Android | gaveta, menu do perfil (`BarraLateral`), `MenuAncorado`, `Visualizador`, `VidroGigante`: todos por `useFecharComVoltar`, que fecha só a camada aberta por último (um menu dentro da gaveta fecha antes dela) | botões de fechar em todos |

A gaveta continua montada e escondida por `pointerEvents` e translação. O arrasto usa o Reanimated e começa no próprio toque: o `Animated.timing` do RN amostra a curva a 60 fps e, numa tela de 120 Hz, metade dos quadros repetia a posição. Só arrastos quase horizontais contam, então listas rolam e tabelas largas continuam rolando de lado.

## Acessibilidade

- Todo botão de ícone tem `rotulo`; papéis `button`, `link`, `switch`, `image`, `alert`; `accessibilityState` (`selected`, `checked`, `disabled`); `aria-expanded` no ⋮ e na linha do perfil.
- `accessibilityLiveRegion` em `Andamento`, na mensagem da `Moldura`, no painel do `Curriculo` e na mensagem do visualizador; `AccessibilityInfo.announceForAccessibility` para "Copiado" e "Imagem salva".
- Marcas decorativas escondidas (`MarcaDagua`, marca do `Andamento`). Widgets têm `accessibilityRole="image"` com descrição gerada (ex.: `descreverSemana`); a folha do visualizador tem `accessibilityHint` para os gestos.
- Foco: `ANEL_DE_FOCO` nos campos; os botões da barra lateral acendem em `onFocus`; na web o ⋮ de cada conversa aparece com foco de teclado (CSS global de [`app/_layout.tsx`](../app/_layout.tsx)). Camadas ([`lib/voltar.ts`](../lib/voltar.ts), [`lib/foco.ts`](../lib/foco.ts)): `useFecharComVoltar(ativo, fechar)` registra a camada aberta e um único ouvinte (Escape na web, Voltar no Android) fecha a última; na web, `useFocoNaCamada` leva o foco para o primeiro controle da gaveta e do comunicado ao abrir e o devolve a quem abriu ao fechar; a gaveta fechada fica `inert` na web (`useInerte`: sem foco, sem clique, fora da leitura de tela) e `accessibilityElementsHidden`/`importantForAccessibility="no-hide-descendants"` no nativo. O visualizador tem os botões de seta para mover a folha com zoom (acima).
- Edição de nome na gaveta: Enter e perder o foco confirmam uma só vez (`umaVez`); Escape descarta.
- Contraste (dos comentários do código): texto laranja sobre o claro 2,2:1 (evitado com `accent`), grafite sobre laranja 5,7:1, branco sobre laranja 2,6:1 (evitado), texto secundário a 0,72 passa no AA, sigla do calendário >= 7:1 e turma >= 4,5:1. Não há teste automatizado para isso.
- Movimento reduzido: veja "Movimento".

## Identidade visual e tema (`theme/`)

O app segue o manual de identidade visual do Turing USP (2021).

- **Cores:** só as da paleta do manual ([`theme/paleta.ts`](../theme/paleta.ts)) e, para variar, só a opacidade (`alfa(#rrggbb, a)` devolve `rgba()`; o módulo não importa React Native e serve também para `lib/`). Fora da paleta, só o preto puro (`PRETO #000000`: fundo do OLED, sombras dos escuros e a versão monocromática dos ícones) e o "G" do botão do Google (quatro cores da marca do provedor, em `GoogleG`: exceção por exigência da marca do Google). Não há vermelho nem verde na interface: erros têm o ícone de alerta laranja ao lado do texto (`Erro`), "Parar" é um disco na cor do texto, e os checks da senha usam o destaque.

| Cor | Hex |
|---|---|
| laranja | `#f1863d` |
| azul | `#0660a2` |
| amarelo | `#ffbf00` |
| azulEscuro | `#2b4e72` |
| claro | `#ededf5` |
| grafite | `#272830` |
| cinza | `#494c56` |
| cinzaClaro | `#6d737c` |
| branco | `#ffffff` |

- **Papéis por tema** (`colors` em [`theme/index.tsx`](../theme/index.tsx)):

| Papel | Claro | Escuro | OLED |
|---|---|---|---|
| `brand` | laranja | laranja | laranja |
| `brandForeground` | grafite | grafite | grafite |
| `accent` | azul | laranja | laranja |
| `canvas` | claro | grafite | `PRETO` |
| `foreground` | grafite | branco | branco |
| `mutedForeground` | `foreground` a 0,72 | idem | idem |
| `scrim` | grafite | `PRETO` | `PRETO` |

- **Grafite sobre o laranja:** todo conteúdo de interface sobre o laranja (texto e ícones de `Botao`, disco de enviar do `Composer`, iniciais do avatar) é `brandForeground` (grafite, 5,7:1; branco daria 2,6:1). Texto e gráficos que precisam de cor usam o `accent` (azul no claro, laranja nos escuros; laranja sobre o claro daria 2,2:1). Exceção conhecida: o botão do `Interruptor` é branco sobre o trilho laranja.
- **Vidro** (`glass` no tema): `tint.surface` / `tint.vidro` (valores na seção "Vidro fosco"), `hairline` de quatro lados (claro: topo branco 0,95 e lados grafite 0,12; escuro: topo branco 0,30; OLED: topo laranja 0,34), `shadow` (deslocamento 0,6, raio 10, opacidade 0,18 / 0,5 / 0,6).
- **Escalas:** `spacing` 4/8/12/16/20/24/32; `radius` 8/12/16/24/full; `typography` de `xs` a `3xl`, todas com `lineHeight` explícito; `layout`: `containerMax` 1024, `chatMax` 768, `gutter` `clamp(16, 10vw, 64)`.
- **Fontes** ([`assets/fonts/LEIAME.md`](../assets/fonts/LEIAME.md)): Changa Medium (`Changa-Medium`) em títulos, botões e navegação; M PLUS 1p (`MPLUS1p-Regular`, `MPLUS1p-Bold`) em texto; Roboto Mono (`RobotoMono-Regular`) em código e detalhes (endereços, versão, "pendente", fonte dos widgets). Changa nunca em texto corrido, M PLUS 1p e Roboto Mono nunca em títulos; Changa precisa de `lineHeight` explícito. A Orbitron é só do logotipo do Turing, desenhado em SVG. O iOS usa `Changa-Medium-iOS.ttf`, cópia com métricas verticais latinas (ascent 927, descent 313): com as originais (altas, do árabe), o iOS subia ~0,3 em todo texto em Changa. As fontes são carregadas em [`app/_layout.tsx`](../app/_layout.tsx) e vão por OTA. Valores numéricos dos widgets (minutos do ônibus, notas) usam Changa no código atual.
- **API do tema:** `Theme = {scheme, escuro, colors, glass, spacing, radius, typography, fonts, layout}`; `escuro` vale para escuro e OLED. `useTheme()` lança erro fora do `ThemeProvider`. A preferência (`system`, `light`, `dark`, `oled`) fica no AsyncStorage em `theme:scheme` (`readScheme()`, `setScheme(pref)`: notifica os ouvintes e depois grava); `system` vira só claro ou escuro (nunca OLED). Na web, o provedor também escreve o fundo e o `color-scheme` do documento, as variáveis `--uspapo-scroll-thumb(-hover)` e todo `meta[name=theme-color]`.
- **Fundo:** liso, só a cor do tema (`Backdrop`), como os fundos dos padrões do manual.
- **Marcas na interface:** `Marca` abre a tela inicial, a gaveta e as telas de entrada; `Assinatura` ("Desenvolvido por" e o imagotipo do Turing: nas cores do manual no claro, na forma branca nos escuros) fecha a tela inicial, as telas de entrada e Configurações.
- **Mouse (web):** tudo que é tocável reage ao passar o mouse, como ao toque, só que mais leve ([`components/ui/Toque.tsx`](../components/ui/Toque.tsx)): linhas e ícones ganham um tom da cor do texto, pela `LinhaTocavel` (`tintaDoToque`: 6% sob o mouse, 10% pressionado; `BotaoDeIcone` para os ícones), o vidro tocável ganha o mesmo tom por cima, o laranja só perde opacidade (`Pressionavel` com `desbotar`) e os links se sublinham. Uma conversa da gaveta fica acesa inteira enquanto o mouse está nela ou no ⋮. No app, onde não há mouse, os tons aparecem só ao pressionar. No desktop, o ⋮ de cada conversa aparece e some com fade de 180 ms (CSS global em `app/_layout.tsx`); também aparece com foco de teclado e fica visível com o menu aberto. Em telas de toque e no app, permanece visível; com movimento reduzido, o fade é desativado.
- **Barras de rolagem (web com mouse):** trilho transparente e puxador fino, na cor do texto do tema a 32% (50% ao passar o mouse ou focar). O CSS global de `app/_layout.tsx` atende também a lista de conversas, com fallback WebKit; dispositivos de toque e o modo de cores forçadas mantêm os indicadores do sistema.

### Ícone do app e marca

O ícone do app é a marca branca sobre o laranja da paleta `#f1863d` (arte da marca, não conteúdo de interface). Tudo é desenhado por `npm run icones` ([`scripts/icones.mjs`](../scripts/icones.mjs); precisa do ImageMagick 7 com librsvg, comando `magick`) a partir do caminho único da marca (o mesmo de `LogoUSPapo` e de `lib/logo.ts`). Rode depois de mudar a marca ou as cores e versione os arquivos gerados.

| Saída | Arquivo | Desenho |
|---|---|---|
| Ícone do app e iOS claro | `assets/images/icon.png` (1024x1024, `app.json` `icon` e `ios.icon.light`) | marca branca em ladrilho laranja, altura da marca 0,64 do lado |
| iOS 18 escuro | `assets/images/ios-icon-dark.png` (`ios.icon.dark`) | marca laranja sobre fundo transparente (o iOS desenha o fundo) |
| iOS 18 colorido (tinted) | `assets/images/ios-icon-tinted.png` (`ios.icon.tinted`) | marca branca sobre preto (o iOS aplica a cor) |
| Android adaptativo | `assets/images/android-icon-foreground.png`; fundo `#f1863d` em `app.json` `android.adaptiveIcon.backgroundColor` | marca branca, altura 0,53 (zona segura de 66 dp) |
| Android ícone temático | `assets/images/android-icon-monochrome.png` (`monochromeImage`) | marca branca em camada própria; o sistema aplica a cor |
| Web | `public/apple-touch-icon.png` (180), `public/icon-192.png`, `public/icon-512.png` (também `maskable` no manifesto), `public/favicon.svg`, `public/favicon.ico` (16, 32, 48), `assets/images/favicon.png` (48) | ícones de tela inicial sem recorte; os de aba são um ladrilho laranja de cantos arredondados (raio 0,18) com a marca a 0,8 |
| SVGs da marca | `assets/marca/uspapo-icone.svg` (ladrilho laranja), `uspapo-icone-mono-preto.svg` (ladrilho preto, marca branca), `uspapo-icone-mono-branco.svg` (ladrilho branco, marca preta), `uspapo-marca-laranja.svg`, `uspapo-marca-branca.svg`, `uspapo-marca-preta.svg` (só a marca, recortada) | para documentos, apresentações e o site |

| Splash | `assets/images/splash-icon.png` (480x480; `expo-splash-screen` com `imageWidth` 120 e fundo do sistema, claro `#ededf5` / escuro `#272830`) | marca laranja parada, com a caixa de todas as poses animadas (`CAIXA_ANIMADA` = `CAIXA` de `lib/logo.ts`) centrada num quadrado: a `Abertura` desenha a marca animada exatamente por cima |
| Notificação (Android) | `assets/images/notificacao.png` (96x96) | silhueta branca da marca, altura 0,84 |

- `tests/logo.test.ts` confere que o caminho do script é o `MARCA.d` de `lib/logo.ts`, que `CAIXA_ANIMADA` é a `CAIXA` e que o `imageWidth` da splash no `app.json` é o `LADO_DA_ABERTURA`.
- Trocar ícone, splash ou o bloco `ios.icon`/`adaptiveIcon` muda o fingerprint nativo: exige binário novo, não vai por OTA (veja [`fluxos.md`](fluxos.md)).

## Limitações conhecidas

- Não há armadilha de foco (Tab pode sair de uma camada aberta): o foco só entra e volta (gaveta e comunicado); o `Modal` do visualizador e os menus não movem o foco.
- Cada resposta com fórmula carrega o CSS e as fontes do KaTeX dentro do HTML do `WebView` (uns 270 a 600 KB), em vez de um arquivo compartilhado.
