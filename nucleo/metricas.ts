// The admin panel's numbers in words and shares (telas/metricas.contract draws them).
import type { GraficoDeDias, PainelDeMetricas, Resumo } from '../app.contract.d.ts';

const milhar = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const umaCasa = (n: number) => n.toFixed(1).replace('.', ',').replace(',0', '');
// From 999.950 on, "mil" would round to "1000 mil": that is "1 mi".
const numero = (n: number) => (n >= 999_950 ? `${umaCasa(n / 1e6)} mi` : n >= 1e4 ? `${umaCasa(n / 1e3)} mil` : milhar(n));
const porcento = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);
const duracao = (ms: number) => (ms ? (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`) : '—');
const segundos = (ms: number) => `${(ms / 1000).toFixed(ms && ms < 1000 ? 1 : 0)} s`;
const diaCurto = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** The axis step over three lines: 1, 2 or 5 times a power of ten. */
function passoLimpo(maximo: number): number {
  const bruto = Math.max(1, maximo) / 3;
  let base = 1;
  while (base * 10 <= bruto) base *= 10;
  return bruto <= base ? base : bruto <= 2 * base ? 2 * base : bruto <= 5 * base ? 5 * base : 10 * base;
}

function grafico(titulo: string, dias: { data: string; valor: number }[], escrever: (n: number) => string): GraficoDeDias {
  const passo = passoLimpo(Math.max(0, ...dias.map((d) => d.valor)));
  const maior = dias.reduce((m, d) => (d.valor > m.valor ? d : m), dias[0] ?? { data: '', valor: 0 });
  return {
    titulo, resumo: maior.data ? `${diaCurto(maior.data)}: ${escrever(maior.valor)}` : 'Sem dados no período.',
    marcas: [3, 2, 1].map((i) => escrever(passo * i)),
    dias: dias.map((d) => ({ dia: diaCurto(d.data), valor: escrever(d.valor), parte: d.valor / (passo * 3) })),
  };
}

function ranking(titulo: string, itens: { nome: string; valor: number }[]) {
  const maximo = Math.max(1, ...itens.map((i) => i.valor));
  return { titulo, itens: itens.map((i, id) => ({ id, nome: i.nome, valor: milhar(i.valor), parte: i.valor / maximo })) };
}

const tabela = (titulo: string, linhas: string[][]) => ({ titulo, linhas: linhas.map((celulas, id) => ({ id, celulas })) });

export function painelDoResumo(r: Resumo, dataHora: (iso: string) => string): PainelDeMetricas {
  const k = r.kpis;
  return {
    indicadores: [
      { rotulo: 'Perguntas', valor: numero(k.perguntas), detalhe: `${numero(k.respondidas)} respondidas · ${numero(k.pendentes)} pendentes` },
      { rotulo: 'Usuários ativos', valor: numero(k.usuarios), detalhe: `${k.dau} nas últimas 24 h · ${k.wau} em 7 dias` },
      { rotulo: 'Tempo de resposta', valor: duracao(k.latencia_media_ms), detalhe: `p95 ${duracao(k.latencia_p95_ms)}` },
      { rotulo: 'Taxa de sucesso', valor: porcento(k.taxa_sucesso), detalhe: `${numero(k.erros)} falhas de provedor` },
      { rotulo: 'Tokens', valor: numero(k.tokens), detalhe: `${numero(k.conversas)} conversas novas` },
      { rotulo: 'Satisfação', valor: porcento(k.satisfacao), detalhe: `${k.likes} úteis · ${k.dislikes} não úteis · cobertura ${porcento(k.cobertura)}` },
    ],
    graficos: [
      grafico('Perguntas por dia', r.serie.map((d) => ({ data: d.data, valor: d.perguntas })), numero),
      grafico('Usuários ativos por dia', r.serie.map((d) => ({ data: d.data, valor: d.usuarios })), numero),
      grafico('Tempo médio de resposta', r.serie.map((d) => ({ data: d.data, valor: d.latencia_media_ms })), segundos),
    ],
    rankings: [
      ranking('Ferramentas usadas', r.ferramentas.map((f) => ({ nome: f.rotulo ?? f.nome, valor: f.contagem }))),
      ranking('Fontes mais citadas', r.fontes.map((f) => ({ nome: f.fonte, valor: f.contagem }))),
      ranking('Temas frequentes', r.temas.map((t) => ({ nome: t.tema, valor: t.contagem }))),
    ],
    tabelas: [
      tabela('Provedores de LLM', [['Provedor', 'Chamadas', 'Falhas', '% falha', 'Tempo', 'Tokens'],
        ...r.provedores.map((p) => [p.nome, numero(p.chamadas), numero(p.erros), porcento(p.taxa_erro), duracao(p.latencia_media_ms), numero(p.tokens)])]),
      tabela('Quem mais pergunta', [['Usuário', 'Perguntas', 'Tokens', 'Última'],
        ...r.top_usuarios.map((u) => [u.nome ?? u.id, numero(u.perguntas), numero(u.tokens), u.ultima ? diaCurto(u.ultima) : '—'])]),
    ],
    avaliacoes: r.feedback.itens.map((i, id) => ({
      id, tipo: i.tipo, pergunta: i.pergunta ?? i.titulo ?? 'Conversa apagada',
      resposta: i.resposta ?? 'Resposta indisponível (conversa apagada ou pendente).',
      detalhe: [i.created_at ? dataHora(i.created_at) : 'sem data', i.usuario ?? '', i.motivo ?? ''].filter((s) => s !== '').join(' · '),
      comentario: i.comentario ?? '', fontes: i.fontes,
    })),
  };
}
