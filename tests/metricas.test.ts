// The admin panel's numbers (nucleo/metricas.ts through app.ts). `bun test tests`.
import { describe, expect, test } from 'bun:test';
import { painelDeMetricas } from '../app.ts';

const kpis = { perguntas: 0, respondidas: 0, pendentes: 0, usuarios: 0, dau: 0, wau: 0, latencia_media_ms: 0, latencia_p95_ms: 0,
  taxa_sucesso: null, erros: 0, tokens: 0, conversas: 0, satisfacao: null, likes: 0, dislikes: 0, cobertura: null };
const resumo = (o: Record<string, unknown> = {}) => ({ kpis: { ...kpis, ...(o.kpis as object) }, serie: [], provedores: [], ferramentas: [], fontes: [], temas: [],
  top_usuarios: [], feedback: { itens: [] }, ...o, ...(o.kpis ? { kpis: { ...kpis, ...(o.kpis as object) } } : {}) });
const painel = (o: Record<string, unknown> = {}) => painelDeMetricas(resumo(o) as never, -180);
const valor = (o: Record<string, unknown>, rotulo: string) => painel(o).indicadores.find((i) => i.rotulo === rotulo)?.valor;

describe('numbers in words', () => {
  test('thousands with dots, "mil" and "mi" with one decimal, never "1000 mil"', () => {
    const perguntas = (n: number) => valor({ kpis: { perguntas: n } }, 'Perguntas');
    expect(perguntas(0)).toBe('0');
    expect(perguntas(9999)).toBe('9.999');
    expect(perguntas(12_340)).toBe('12,3 mil');
    expect(perguntas(15_000)).toBe('15 mil');
    expect(perguntas(999_940)).toBe('999,9 mil');
    expect(perguntas(999_960)).toBe('1 mi');
    expect(perguntas(2_500_000)).toBe('2,5 mi');
  });

  test('empty shares and durations are a dash, not 0% or NaN', () => {
    const p = painel();
    expect(p.indicadores.find((i) => i.rotulo === 'Taxa de sucesso')?.valor).toBe('—');
    expect(p.indicadores.find((i) => i.rotulo === 'Tempo de resposta')).toMatchObject({ valor: '—', detalhe: 'p95 —' });
    expect(valor({ kpis: { taxa_sucesso: 0.987, latencia_media_ms: 1234 } }, 'Taxa de sucesso')).toBe('99%');
    expect(valor({ kpis: { latencia_media_ms: 1234 } }, 'Tempo de resposta')).toBe('1.2 s');
    expect(valor({ kpis: { latencia_media_ms: 640.4 } }, 'Tempo de resposta')).toBe('640 ms');
  });
});

describe('charts, rankings and feedback', () => {
  test('a chart scales to a clean step and names its peak day; an empty one says so', () => {
    const serie = [{ data: '2026-12-15', perguntas: 40, usuarios: 3, latencia_media_ms: 900 }, { data: '2026-12-16', perguntas: 170, usuarios: 9, latencia_media_ms: 2100 }];
    const [perguntas, , tempo] = painel({ serie }).graficos;
    expect(perguntas.marcas).toEqual(['300', '200', '100']);
    expect(perguntas.resumo).toBe('16/12: 170');
    expect(perguntas.dias.map((d) => [d.dia, d.parte])).toEqual([['15/12', 40 / 300], ['16/12', 170 / 300]]);
    expect(tempo.dias.map((d) => d.valor)).toEqual(['0.9 s', '2 s']);
    expect(painel().graficos[0]).toMatchObject({ resumo: 'Sem dados no período.', dias: [] });
    expect(painel().graficos[0].marcas).toEqual(['3', '2', '1']);
  });

  test('rankings are shares of the largest; labels fall back to the raw name', () => {
    const r = painel({ ferramentas: [{ nome: 'grade', contagem: 50, rotulo: 'Grade horária' }, { nome: 'mapa', contagem: 25, rotulo: null }] }).rankings[0];
    expect(r.itens).toEqual([{ id: 0, nome: 'Grade horária', valor: '50', parte: 1 }, { id: 1, nome: 'mapa', valor: '25', parte: 0.5 }]);
  });

  test('a feedback item from a deleted conversation still reads', () => {
    const [a] = painel({ feedback: { itens: [{ tipo: 'dislike', motivo: 'incorreta', comentario: null, created_at: '2026-12-17T12:34:00Z', titulo: null,
      pergunta: null, resposta: null, fontes: [], usuario: null }] } }).avaliacoes;
    expect(a).toEqual({ id: 0, tipo: 'dislike', pergunta: 'Conversa apagada', resposta: 'Resposta indisponível (conversa apagada ou pendente).',
      detalhe: '17/12/26, 09:34 · incorreta', comentario: '', fontes: [] });
  });
});
