# Documentação do frontend

Cada assunto tem um dono; os outros documentos apontam para ele em vez de repetir.

| Documento | É a fonte de verdade para |
|---|---|
| [arquitetura.md](arquitetura.md) | Como o app é montado: arquivos, rotas, sessão, uma pergunta de ponta a ponta, widgets, e o que muda em cada plataforma |
| [contratos.md](contratos.md) | O lado do cliente: chamadas ao backend, acesso ao Supabase, o que fica salvo no aparelho, links de entrada |
| [interface.md](interface.md) | Componentes, tema, widgets na tela, regras visuais e o que falta em relação ao app em Expo |
| [fluxos.md](fluxos.md) | Passo a passo: preparar a máquina, builds, publicar, comunicados, login, mapa e ícones |
| [testes.md](testes.md) | O que rodar, o que cada teste cobre e como conferir em cada plataforma |

As rotas, os eventos e os campos dos widgets são definidos pelo backend: veja o
[docs/contratos.md do backend](https://github.com/turing-usp/USPapo-Backend/blob/main/docs/contratos.md).
Regras para quem altera o código (inclusive agentes) estão em [../AGENTS.md](../AGENTS.md).
