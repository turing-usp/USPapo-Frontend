# Interface

Segue o manual de identidade do Turing USP (2021) e o redesenho aprovado em dezembro de 2026: uma
superfície só, dois temas, nada de vidro.

## Onde está cada coisa

| Arquivo | Conteúdo |
|---|---|
| `ui/base.contract` | Textos, botões (principal, de ícone, redondo), linha e grupo de linhas (C9), interruptor, seletor de tema, estado, cartão, erro, o carregamento |
| `ui/plataforma.contract` | O que varia por plataforma: toque, foco, trechos de texto, riscos de mapa, a alça da folha |
| `ui/rico.contract` | O Markdown de uma resposta (tabela só com linhas finas, rolando de lado) |
| `ui/widgets.contract` | O desenho dos widgets e o widget ampliado (`VisualizadorDeWidget`) |
| `ui/desenhos.contract`, `graficos.contract`, `campus.contract` | Ícones, marca e base do mapa (gerados) |
| `telas/inicio`, `chat`, `gaveta`, `ajustes` | T1 início, T2 a T4 conversa, T5 conversas, T6 Você |
| `telas/avisos` | Cartão do aviso, pílula, aviso aberto e o Mural (T7, T8) |
| `telas/folha`, `campo` | A folha de baixo e o que ela mostra (T9 "+"); o campo, a névoa, a brasa e a confirmação |
| `telas/busca`, `entrar`, `patrocinio`, `metricas` | T11 busca, T12 entrada, painel de patrocínio, métricas |

## Princípios

- **Uma superfície só** em cada tela: `folha`, branco ou preto puro. Nada de faixa, moldura, contorno
  ou sombra.
- **A `janela` tingida só aparece atrás de algo aberto**: gaveta, folha de baixo, a moldura do
  computador.
- **Sem vidro e sem desfoque**, também nos controles do widget ampliado (fundo `peca` opaco).
- **Brasa** (luz laranja e amarela) só atrás do campo: fraca em repouso, cheia enquanto pensa.
- **Ícone no lugar de texto** quando o sentido é óbvio, sempre com `aria-label`.
- **Um carregamento só**: as lâminas da marca girando (`Carregando`, `MarcaAnimada`). Nenhum círculo.
- **A frase da resposta é o título do widget**: sem moldura, título, legenda nem rodapé.

## Cores

Só a paleta do manual, variando a opacidade. Os papéis estão em [`app.forma`](../app.forma), cada um
com o seu uso:

| Papel | Claro | Escuro | Uso |
|---|---|---|---|
| `janela` | `#e3e5ee` | `#091017` | atrás do que está aberto; gaveta; moldura do computador |
| `folha` | `#ffffff` | `#000000` | fundo de toda tela |
| `peca` | `#ededf5` | `#202127` | linha, balão, botão tonal, folha de baixo |
| `trilho` | `#d2d7e3` | `#2d2f35` | peça dentro de peça, trilho, toque |
| `campo` | `#f2f2f8` | `#23242b` | fundo do campo de pergunta |
| `texto` / `apoio` | `#272830` / `#5b5c62` | `#ffffff` / `#b2b2b2` | texto e texto secundário |
| `destaque` | `#0660a2` | `#f1863d` | ícone ativo, trajeto, estado |
| `destaque.fraco` | `#e1ecf4` | `#351d0d` | dia com evento no mês |
| `linha` | `#e5e5e6` | `#242424` | só em tabela |
| `marca` / `sobre-marca` | `#f1863d` / `#272830` | igual | ação principal |
| `aviso` / `sobre-aviso` | `#ffbf00` / `#272830` | `#ebb000` / `#272830` | patrocínio e contador do Mural |

- Sem vermelho nem verde: um erro é o ícone de alerta ao lado de uma frase.
- Conteúdo sobre laranja e amarelo é grafite.
- Dois temas, claro e escuro (preto puro). `tema` salvo como `oled`, de versões antigas, vale como
  escuro.

**Contraste se mede, não se olha.** `python3 scripts/contraste.py` compõe cada papel (com a opacidade)
sobre o fundo onde ele aparece e confere 4,5 para texto e 3 para gráfico, inclusive as tintas dos
widgets. Hoje: 28 pares, nenhum abaixo; o mais apertado é `apoio` sobre `trilho` no claro (4,62). Sai
com erro quando um par cai. Um par novo de texto e fundo entra em `PARES`, no próprio script.

### Cor nunca fala sozinha

`marca` sobre `folha` clara tem 2,56: o laranja nunca é o único sinal de nada (o script mostra esse par
como informativo). Só laranja e azul continuam distintos em todo tipo de daltonismo, então só esse par
separa dados; laranja com amarelo, e azul com azul-escuro, não separam nada sozinhos. Na grade, cada
disciplina difere por cor, **forma** (canto quadrado ou redondo) e sigla (`matiz`, em
`nucleo/widgets.ts`). O estado de uma conversa é um ícone, não uma cor.

## Fontes e medidas

Changa em títulos e botões, M PLUS 1p em texto, Roboto Mono em dado curto. A Orbitron é só do logotipo
do Turing, em desenho, e a marca do Turing não recebe efeito. Título de tela 36, de folha 28, texto 16
(linha 1,6), apoio 13 a 14; nunca menos de 12. Margem lateral 16; alvo de toque de 44 px no mínimo.

## Camadas

- **Folha de baixo** (C7, `telas/folha.contract`): uma só, para o menu da conversa, o "+", o aviso
  aberto, as fontes e o motivo do "não gostei". No celular sobe sobre a `janela` e a conversa recua
  para 0,95; no computador é um painel de 392 px à direita. Fecha arrastando para baixo
  (no Android a folha inteira, na web pela alça; solta antes do meio, ela volta), tocando fora, na
  alça, com Voltar ou Escape. Sobe e desce por transição, em todos os hosts.
- **Gaveta** (T5): a conversa desliza 300 px à direita e escala 0,92, enquanto a lista entra 48 px da
  esquerda. No celular a tela tem sempre raio 34: o deslizar acompanha o dedo sem avisar o app, e o
  canto não pode virar redondo no meio dele. Só os de baixo ficam retos com o teclado aberto (a tela
  perde altura na mesma largura: `teclado`), pois apoiam nele; redondos, mostrariam a gaveta. O
  visualizador de widget em tela cheia tem os mesmos cantos. Abre no botão da marca (no Android, também deslizando a tela para a
  direita) e fecha deslizando para a esquerda, tocando na conversa recuada, com Voltar ou Escape. No celular ela fica
  montada e opaca embaixo da tela, inerte enquanto fechada: o deslizar a descobre, sem nada surgir ao soltar.
  Some (`gavetaAparente`) quando a tela recua por outro motivo (folha, widget ampliado, entrada de uma
  tela), para não aparecer na margem em volta dela, e sua última linha fica a 24 px do fundo, longe dos
  cantos redondos da tela. No computador é fixa, e no início vira
  um trilho de 72 px.
- **Confirmação com desfazer**: toma o lugar do campo por 5 s (oculto do início) ou 6 s (conversa
  apagada).

## Campo

Uma linha que cresce até seis; "+" à esquerda; o último botão é enviar (quadrado laranja) ou, enquanto
responde, parar (círculo laranja). O ditado não existe no Exact: o microfone fica escondido. O texto da
conversa some em uma névoa antes do campo, e atrás dele fica a brasa: imagens de
`assets/brasa/` a 0,45 de opacidade em repouso e cheias enquanto pensa, respirando em 6 s. A névoa do
topo da conversa é a de baixo girada (`rotate="180deg"`).

**Chip de assunto.** Um assunto do "+" (Ônibus e trajetos, Bandejão, Disciplinas e grade, Prédios e
salas, Cursos e currículo) ou "perguntar ao USPapo" num aviso põe um chip **dentro da barra do campo**,
que cresce um pouco para cima: acima do texto, alinhado com ele (`Etiqueta`, em
`telas/campo.contract`), só com o nome do assunto ou do aviso e um "×". O tom é o da `PilulaDoAviso`
(`trilho`; num patrocínio, `aviso` com "Patrocinado ·" escrito), para não competir com o enviar
laranja. O foco vai ao campo **sem apagar o rascunho** (`focarCampo`), e o placeholder não muda. O chip
vale **só para a próxima pergunta**: some depois do envio, no "×" (alcance de 44 px), com Escape ou
com Backspace no campo vazio (teclado físico e web; o teclado do Android não manda tecla num campo
vazio, por isso o "×"), e ao trocar de conversa. "Tentar de novo" numa resposta que falhou reenvia a
pergunta com o chip com que ela saiu. **Enviar sempre pede texto**, mesmo curto
(`central`, `butantã até poli`): o chip diz ao backend como ler essa pergunta curta, o que consultar e
como montar a resposta completa. O app manda só ids (`anexo` em `POST /api/chat/iniciar`); num aviso,
a bolha mostra `Sobre o aviso "…": <texto>` (`perguntaVisivel`, a mesma regra do backend). O
`padding-bottom` da conversa e do início cresce 44 px com o chip.
Enviar do início foca o campo da conversa. Sem isso, o Chrome mostrava o anel de foco em volta do quadro
da rota, porque o foco anterior estava em um campo de texto.

## Início, avisos e Mural

O início tem um só desenho, na primeira visita, sem rede ou de volta, para nada trocar enquanto o app
abre. Cabe sem rolar em 390×844: marca de 72 px (abre a gaveta) e a saudação, o cartão do aviso, o
grupo do dia (ônibus, prato do dia, próximo prazo; tocar envia a pergunta), "Volte para" e a
assinatura do Turing. Em tela baixa somem a assinatura e depois a terceira conversa. Enquanto a
sessão é conferida e `/api/hoje` lido, o grupo mostra três fileiras vazias; sem resposta, sugestões.

A saudação é sorteada uma vez por abertura (`nucleo/hoje.contract`), com o primeiro nome guardado:
de manhã (5h–12h) "Bom dia, {nome}", "Café tomado, {nome}?", "Partiu USP?", "Bora pro campus?"; à
tarde (até 18h) "Boa tarde, {nome}", "Já almoçou, {nome}?", "Bandejão hoje?", "Tarde de estudos?";
à noite "Boa noite, {nome}", "Ainda na USP?", "Estudando até tarde?", "Fim de dia, {nome}?"; e a
qualquer hora "E aí, {nome}?", "O que manda hoje?", "Pergunta aí, {nome}". Sem nome (ou com um de
mais de 14 letras) a frase fica sem ele. É um `derive`, não um `resource`: um recurso mostraria
primeiro a frase guardada da abertura anterior.

No máximo um patrocínio por dia, amarelo, com maleta, trilhas discretas e **"patrocinado" sempre
escrito**. Um aviso da equipe tem a mesma forma em `peca`, com sino. O patrocínio ocupa o cartão do
início e a pílula da conversa; sem ele, um aviso. Abrir mostra a folha com o botão principal (link
externo) e "perguntar ao USPapo", que leva ao campo da conversa aberta ou do início (do Mural, volta
ao início) com o chip do aviso (ver "Campo"). O backend lê o aviso pelo id e o entrega ao modelo
rotulado como conteúdo, não instrução; a pergunta fica salva como `Sobre o aviso "…": …`, e é essa nota
que as perguntas seguintes da conversa leem. O
texto em Markdown da equipe aparece como escrito; só a lista de um patrocínio vira fileiras com
ícone. Fechar não oculta: só "Ocultar do início", no fim da folha, tira o aviso do cartão do início
e da pílula, neste aparelho; o Mural (`/mural`) continua mostrando tudo o que está em vigor, e lá o
botão vira "Mostrar no início". A gaveta mostra um contador amarelo dos não lidos. Uma novidade
ainda não vista neste aparelho abre sozinha uma vez, no início, logo depois de o app abrir. Não há
opção para desligar o patrocínio.

## Sem internet

T13: o mesmo início, com a linha "Sem internet: o que você escrever sai quando a rede voltar." sob a
saudação e sugestões no grupo do dia. O campo continua ("Escreva mesmo assim"); uma pergunta enviada aparece na conversa como
"Na fila: sai quando a rede voltar" e sai sozinha quando a rede volta. Funciona na web, no Linux e no
Android.

## Widgets

`nucleo/widgets.ts` devolve um `QuadroDoWidget`: `pecas` (caixa, contorno, texto, etiqueta, toque) em
posição absoluta e `filas` no fluxo. O comentário de cada componente em `ui/widgets.contract` diz o que
vai em cada campo da fila. As cores de fundo saem prontas de lá; texto e borda citam um papel.

| Widget | Como fica |
|---|---|
| Trajeto (`mapa`) | mapa sem moldura; passos em linha vertical, cheia no ônibus e pontilhada a pé, minutos à direita |
| Ônibus (`onibus`) | régua de tempo por sentido: o próximo em laranja, os seguintes em pontos; atualiza sozinha. Horários próximos demais para uma linha descem para a de baixo |
| Semana (`grade`) | só as faixas com aula; com mais de três disciplinas, um dia por vez |
| Mês e agenda (`calendario`) | o dia da resposta quadrado e laranja, outros redondos; data em mono com o título ao lado |
| Lugar (`lugar`) | mapa com pino; "Ir até lá" (envia a pergunta do trajeto), copiar, abrir fora |
| Avaliação (`avaliacao`) | nota grande, votos, barras finas |
| Currículo (`curriculo`) | trilhas com dobras de 45° e ponto redondo; a disciplina da pergunta cheia |
| Sala (`sala`) | lista no formato da agenda e o mapa do lugar |
| Cardápio (`cardapio`) | almoço e jantar em dois ícones; prato, opção vegetal, acompanhamento, sobremesa (pão e refresco ficam de fora) |

**Ampliar** abre o widget na tela toda (no computador, no painel à direita), redesenhado para o espaço,
com zoom de 100% a 400%; arraste para mover. O crédito © OpenStreetMap fica no canto do mapa.

Fórmulas em LaTeX (`\( \)`, `\[ \]`, `$$ $$`) viram texto em Unicode: `x² + √(y)/2`. Um `$` sozinho é
dinheiro.

## Movimento

Só `transform` e opacidade, sempre por `transition`, que o Android também desenha. Folha e gaveta:
`cubic-bezier(.2,0,0,1)`, 320 a 380 ms, interrompíveis. Entradas (`nucleo/entradas.contract`): o que
acabou de montar fica escondido por um instante e entra por transição. No celular, a tela nova cresce
de 0,95, a mesma pose da tela recuada (e a que o Voltar do Android deixa), ou vem de onde a gaveta a
deixou: nunca começa invisível, então não há quadro em branco. No início a marca e o campo já estão no
lugar e o resto sobe 16 px, um bloco depois do outro; a pergunta enviada sobe e a conversa rola até
ela; as ações embaixo da resposta aparecem quando ela termina; o widget ampliado cresce da conversa e
volta a ela. No interruptor a bolinha desliza, e no tema uma pílula laranja corre entre os ícones. O status do pensamento troca
com fade e fica ao menos 0,9 s; um brilho passa por ele a cada segundo. A brasa cresce e diminui em
1,2 s. As lâminas giram, dobram e viram o cursor laranja, que anda com o texto e some no fim. O toque
tinge o botão (`trilho`) e vibra no Android (`tocar`, desligável em Ajustes); o botão não estica,
porque o host web do Exact recusa uma escala de toque ao lado dos valores calculados que esses botões
levam. O Voltar preditivo do Android assenta em 300 ms (cancelar) e 280 ms (sair), com desaceleração,
e a rolagem não estica a tela no fim (o campo nativo ficava para trás).

"Reduzir movimento" (`prefersReducedMotion`; no Android, "Remover animações") troca deslize por troca
direta, para a brasa, deixa as lâminas paradas e mostra a resposta inteira de uma vez. O Android não
anima por quadros-chave (o build os tira): lá o movimento é `transition` ou um passo por temporizador,
e por isso o app não depende deles; só o painel do computador e a respiração da brasa na web usam.

## Acessibilidade

Todo botão de ícone tem `aria-label`, e todo desenho decorativo tem `alt=""` ou `aria-hidden`; a imagem de um aviso não é decorativa e leva o título do comunicado como `alt`; o widget
tem um rótulo no contêiner. Um `aria-label` num `column`/`row` sempre vem com um papel (`group`, `img`, `region`, `navigation`): num contêiner genérico o leitor de tela o ignora (a régua de ônibus é uma `img` cujo texto é o horário inteiro). Regiões vivas: uma por assunto, nunca uma por linha de um `for` (o currículo tem uma para a lista; o andamento da resposta, só o texto do status, lido inteiro). Uma confirmação cuja forma visível não é anunciada sozinha (a legenda "Senha salva", o título que muda na recuperação) sai por `Anuncio` (ui/base), região sempre montada de 1 px. Foco visível: contorno laranja de 2 px nos botões e azul (`destaque`) de 2 px no campo de texto, no computador. `aria-pressed` só em quem liga e desliga (`BotaoDeAlternar`, as avaliações); `aria-busy` marca o botão que atualiza. Toda ação por gesto
tem um botão equivalente. Conferido em 360×640 sem cortes (início, conversa, régua de ônibus, mês,
lugar, gaveta). No Android, o tamanho de fonte do sistema ainda não chega ao texto desenhado
([arquitetura.md](arquitetura.md)).

## O que falta em relação ao app em Expo

Limites do Exact hoje, sem contorno no código do app:

| Recurso | Web | Linux | Android |
|---|---|---|---|
| Ditado pelo microfone do app | não | não | não (o do teclado funciona) |
| Aviso de resposta pronta | não | não | não |
| Baixar ou compartilhar um widget como imagem | não | não | não |
| Enviar e baixar o `.ics` de uma entidade | não | não | não havia |
| Compartilhar o texto de uma mensagem | sim | depende do sistema | não |
| Pinça para zoom | não | não | não (use + e −) |
| Tamanho de fonte do sistema | zoom do navegador | zoom | não |

Também mudaram: conversas não ficam guardadas para ler sem internet; fórmulas são texto, não KaTeX; e
um campo de busca não abre o teclado sozinho no Android. Não há versão para iPhone nem atualização
pelo ar (OTA): cada mudança no Android é um APK novo.
