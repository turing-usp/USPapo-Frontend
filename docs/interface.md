# Interface

Segue o manual de identidade do Turing USP (2021) e reproduz o app em Expo.

## Onde está cada coisa

| Arquivo | Conteúdo |
|---|---|
| `ui/base.contract` | Estilos de texto, vidro, botões, interruptor, cartão, erro, marca |
| `ui/plataforma.contract` | O que varia por plataforma: toque, desfoque, trechos de texto, riscos de mapa |
| `ui/rico.contract` | O Markdown de uma resposta |
| `ui/widgets.contract` | Moldura, desenho e tela cheia dos widgets |
| `ui/desenhos.contract`, `graficos.contract`, `campus.contract` | Ícones, marca e base do mapa (gerados) |
| `telas/*.contract` | abertura, entrar, início, chat, gaveta, chrome, ajustes, comunicados, patrocínio, métricas |

## Cores

Só a paleta do manual, variando a opacidade. Papéis por tema em [`app.forma`](../app.forma).

| Cor | Hex | | Cor | Hex |
|---|---|---|---|---|
| laranja | `#f1863d` | | grafite | `#272830` |
| azul | `#0660a2` | | cinza | `#494c56` |
| amarelo | `#ffbf00` | | cinza claro | `#6d737c` |
| azul escuro | `#2b4e72` | | claro | `#ededf5` |
| branco | `#ffffff` | | preto | só no OLED e em sombras |

- Sem vermelho nem verde: um erro é o ícone de alerta laranja ao lado do texto.
- Conteúdo sobre laranja é grafite. Destaque é azul no claro e laranja nos escuros.
- Temas: sistema, claro, escuro e OLED (escuro com fundo preto; os papéis `oled.*`).

## Fontes

Changa em títulos e botões, M PLUS 1p em texto, Roboto Mono em código e detalhes. A Orbitron é só do
logotipo do Turing, em desenho. `Secao` recebe o texto já em maiúsculas.

## Widgets

A moldura tem título, detalhe, ações, o desenho e o rodapé (fonte dos dados e marca). **Ampliar** abre
o widget em tela cheia, redesenhado para o espaço, com zoom de 100% a 400%; arraste para mover.
**Atualizar** existe só no de ônibus.

`nucleo/widgets.ts` devolve um `QuadroDoWidget`: `pecas` (caixa, contorno, texto, etiqueta, toque) em
posição absoluta e `filas` no fluxo. O comentário de cada componente em `ui/widgets.contract` diz o que
vai em cada campo da fila. As cores de fundo saem prontas de lá; texto e borda citam um papel.

Fórmulas em LaTeX (`\( \)`, `\[ \]`, `$$ $$`) viram texto em Unicode: `x² + √(y)/2`. Um `$` sozinho é
dinheiro.

## Acessibilidade

Todo botão de ícone tem `aria-label`; "reduzir movimento" tira as animações; toda ação por gesto tem um
botão equivalente. Confira contraste com cálculo, não a olho.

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

Também mudaram: conversas não ficam guardadas para ler sem internet; fórmulas são texto, não KaTeX;
no Android não há desfoque, sombra nem as animações de entrada, e um campo de busca não abre o teclado
sozinho. Não há versão para iPhone nem atualização pelo ar (OTA): cada mudança no Android é um APK novo.
