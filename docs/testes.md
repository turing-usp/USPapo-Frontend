# Testes

```bash
bun test tests                                              # lógica pura, menos de um segundo
exact check web                                             # tipos e regras do Contract
(cd "$(scripts/construir.sh preparar android)" && exact check android)
python3 scripts/contraste.py                                # contraste dos papéis de app.forma
```

O CI roda os testes e confere se os arquivos gerados estão em dia. Ele não roda o `exact check`: a
ferramenta é compilada de um checkout próprio e fica na máquina de quem desenvolve.

| Arquivo | Cobre |
|---|---|
| `tests/resposta.test.ts` | Markdown: links permitidos, imagens, `<br>`, qualquer prefixo de uma resposta, fórmulas, largura das colunas |
| `tests/estilos.test.ts` | Nenhum estilo calcula porcentagem ou medida em texto fora de `porcento()`: o Android recusa uma fração longa e descarta a tela |
| `tests/acessibilidade.test.ts` | Nos `.contract`: `aria-label` em contêiner só com `role`; nenhum `aria-live` dentro de um `for`; as regras da senha dizem "atendido"/"falta" em palavras; o `valor` de `FileiraDeToque` entra no rótulo; a busca anuncia quantas conversas achou (região viva fora do `if`) e lê o trecho; todo formulário de senha tem o olho e ele alterna todos os campos de senha; o cartão do aviso diz "Patrocinado" e o que o toque faz (`rotuloDoAviso`, executado como JS); o nome do botão da versão contém o texto que ele mostra; a lixeira do patrocínio é `BotaoDeAlternar` (aria-pressed), 44 de lado; "Senha salva" (ajustes e recuperação) sai por `Anuncio`, região viva sempre montada fora de `if`; a imagem de um aviso tem `alt` (`altDaImagem`: o título, numerado quando há mais de uma) |
| `tests/conta.test.ts` | `sair` zera rascunho, anexo, fila e conversa da conta (seguindo as ações que chama); leitura que falhou mostra "Tentar de novo", não "não encontrei"; "Tentar de novo" numa resposta que falhou reenvia a pergunta com o anexo original; `emailValido` (executado como JS a partir do `.contract`) é o único critério de e-mail de entrar, cadastrar e recuperar; `Redefinir` recebe `verSenha`/`alternarSenha` e o link de recuperação abre com o formulário limpo e a senha oculta |
| `tests/inicio.test.ts` | Histórico da gaveta (grupos pelo dia local, favoritas primeiro, pendente, ocultas, busca sem acentos que ignora cercas de widget e destaca o termo), datas dos arquivos, linhas do "Hoje na USP", sugestões e perguntas prontas |
| `tests/metricas.test.ts` | Painel de métricas: números por extenso (nunca "1000 mil"), traço para fração e duração vazias, gráficos com passo limpo, rankings e avaliação de conversa apagada |
| `tests/lista.test.ts` | `item`: dentro da lista, depois do fim e índice negativo (nunca conta do fim) |
| `tests/widgets.test.ts` | Referências dos widgets, cores e papéis aceitos na web, semana (e um dia por vez), mês, evento que vira a madrugada (um bloco com hora em cada dia, nunca "dia inteiro"), agenda, mapas e passos, currículo, ônibus, avaliação, sala, cardápio (a refeição servida, com e sem horário) |
| `scripts/contraste.py` | 4,5 para texto e 3 para gráfico em cada par de papéis, nos dois temas, inclusive as tintas dos widgets |

## O que só aparece com o app aberto

`exact check` não vê um valor recusado em execução, e a tela simplesmente não muda. Antes de publicar,
abra o app em cada plataforma que mudou e passe por:

1. Entrar, fechar, abrir de novo: a sessão continua.
2. Perguntar, parar, reabrir a conversa pela gaveta.
3. Uma resposta com tabela larga, link e widget; ampliar e mover o widget.
4. Voltar (Android) e Escape (web) com a gaveta, a folha de baixo e o widget abertos.
5. Os dois temas, e o teclado aberto no início e no chat.
6. Sem rede: o início vira "Sem internet", uma pergunta fica na fila e sai quando a rede volta
   (`adb shell svc wifi disable` e `svc data disable` no emulador).
7. "Reduzir movimento" (no Android, "Remover animações"): as lâminas param e a resposta aparece
   inteira.
8. Tela de 360×640: nada cortado no início, na conversa, na gaveta e nos widgets.

Para ver por que a web recusou uma mudança, leia `turn.error` no console; no Linux, rode com
`USPAPO_DEPURAR=1`; no Android, use `adb logcat`.

## Lacunas

Não há teste automático de interface. Login com o Google de ponta a ponta, vibração e desempenho em um
aparelho de verdade precisam de conferência manual.
