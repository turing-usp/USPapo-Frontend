# Documentação do frontend

Cada assunto tem um dono; os outros documentos apontam para ele em vez de repetir.

| Documento | É a fonte de verdade para |
|---|---|
| [arquitetura.md](arquitetura.md) | Visão do app (gráficos de contexto, rotas e módulos, uma pergunta de ponta a ponta), sessão, camada de dados e cache, notificações, comunicados, memória, patrocínio, atualizações e particularidades da web |
| [contratos.md](contratos.md) | O lado do cliente de cada contrato: chamadas ao backend, acesso direto ao Supabase, dados escritos por dois caminhos, chaves de armazenamento local, deep links, push, widgets e variáveis `EXPO_PUBLIC_*` |
| [interface.md](interface.md) | Camada de interface: árvore de componentes, widgets das respostas, vidro, movimento, gestos e seus botões, acessibilidade, tema, identidade visual e ícones |
| [fluxos.md](fluxos.md) | Passo a passo operacional: ambientes, rodar local, APK, OTA, lojas, site na Vercel, push, comunicados, login, mapa, ícones e CI |
| [testes.md](testes.md) | Como rodar, o que o CI roda, convenções de mocks e lacunas de cobertura |

As rotas, os eventos SSE e os campos dos widgets são definidos pelo backend: veja o
[docs/contratos.md do backend](https://github.com/turing-usp/USPapo-Backend/blob/main/docs/contratos.md).
Regras para quem altera o código (inclusive agentes) estão em [../AGENTS.md](../AGENTS.md).
