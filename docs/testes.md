# Testes

```bash
bun test tests                                              # lógica pura, menos de um segundo
exact check web                                             # tipos e regras do Contract
(cd "$(scripts/construir.sh preparar android)" && exact check android)
```

O CI roda os testes e confere se os arquivos gerados estão em dia. Ele não roda o `exact check`: a
ferramenta é compilada de um checkout próprio e fica na máquina de quem desenvolve.

| Arquivo | Cobre |
|---|---|
| `tests/resposta.test.ts` | Markdown: links permitidos, imagens, `<br>`, qualquer prefixo de uma resposta, fórmulas, largura das colunas |
| `tests/widgets.test.ts` | Referências dos widgets, cores e papéis aceitos na web, semana, mês, agenda, mapas, currículo, ônibus, avaliação, sala |

## O que só aparece com o app aberto

`exact check` não vê um valor recusado em execução, e a tela simplesmente não muda. Antes de publicar,
abra o app em cada plataforma que mudou e passe por:

1. Entrar, fechar, abrir de novo: a sessão continua.
2. Perguntar, parar, reabrir a conversa pela gaveta.
3. Uma resposta com tabela larga, link e widget; ampliar e mover o widget.
4. Voltar (Android) e Escape (web) com a gaveta e o widget abertos.
5. Os quatro temas, e o teclado aberto no início e no chat.

Para ver por que a web recusou uma mudança, leia `turn.error` no console; no Linux, rode com
`USPAPO_DEPURAR=1`; no Android, use `adb logcat`.

## Lacunas

Não há teste automático de interface. Login com o Google de ponta a ponta, vibração e desempenho em um
aparelho de verdade precisam de conferência manual.
