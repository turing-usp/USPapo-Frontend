# USPapo — Frontend

App do USPapo, o assistente de IA da USP feito pelo Turing USP. Um só código em
[Expo Exact](https://github.com/expo/exact) gera o site, o app Android e o app Linux.

- **Interface e estado:** Contract (`*.contract`), a linguagem do Exact.
- **Lógica pura:** TypeScript (`app.ts` e `nucleo/*.ts`), sem E/S.
- **Backend:** repositório `USPapo-Backend` (FastAPI no Render).
- **Login e dados:** Supabase (Auth e tabelas com RLS).

## Estrutura

```
app.contract         raiz: fontes HTTP, rotas, estado e telas
app.forma            cores por papel e por tema
app.ts               o que o Contract chama em TypeScript (um export por chamada)
app.json             nome, id, permissões e as chaves do que fica salvo no navegador
nucleo/              estado e ações por assunto (*.contract) e lógica pura (*.ts)
telas/               uma tela ou camada por arquivo
ui/                  sistema visual: base, textos, widgets, desenhos e o que varia por plataforma
plataformas/android/ o que o Android troca, e o remendo do Exact
linux/               o programa Linux: janela WebKitGTK em volta do build web
scripts/             builds, site da Vercel e geradores de desenhos
assets/, public/     fontes, base do mapa; ícones e manifesto do site
tests/               testes da lógica pura (bun)
docs/                documentação
```

## Começar

Instale as ferramentas uma vez ([docs/fluxos.md](docs/fluxos.md#preparar-a-máquina)) e suba o
backend e o Supabase locais (README do backend). Depois:

```bash
cp .env.example .env                        # endereços locais
bun test tests                              # lógica pura
exact check web                             # tipos e regras do Contract
scripts/construir.sh web --local            # dist/web
scripts/construir.sh android --local        # dist/android/uspapo.apk (arm64)
scripts/construir.sh linux --local          # dist/linux/uspapo
```

Sem `--local`, o build aponta para produção. Entre com `aluno@usp.br` / `Senha#Forte123` (ou
`admin@usp.br` para ver o painel de métricas).

Fluxo de branches: pessoal → `dev` → `homolog` → `main`. Commits em inglês, no padrão
*conventional commits*.

## Documentação

[docs/README.md](docs/README.md) diz qual documento é dono de cada assunto. O que esta versão ainda
não faz em relação ao app em Expo está em
[docs/interface.md](docs/interface.md#o-que-falta-em-relação-ao-app-em-expo).
