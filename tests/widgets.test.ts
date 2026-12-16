// The widgets' layout (nucleo/widgets.ts): `bun test tests`.
import { describe, expect, test } from 'bun:test';
import { blocosDaResposta, desenharWidget, pedidosDeWidgets } from '../app.ts';

const pedido = (referencia: string) => pedidosDeWidgets([referencia])[0];
const desenhar = (referencia: string, dados: unknown, o: { estado?: string; escolha?: string; nativo?: boolean; z?: number; requisitos?: unknown[]; agora?: number; tema?: string; largura?: number } = {}) =>
  desenharWidget(pedido(referencia), o.estado ?? 'pronto', false, dados as never, (o.requisitos ?? []) as never, 'pronto', o.escolha ?? '', o.largura ?? 346, 0, o.z ?? 1,
    o.tema ?? 'claro', o.nativo ?? false, o.agora ?? Date.UTC(2026, 9, 27, 15), -180);

const aula = (sigla: string, turma: string, dia: string, inicio: string, fim: string) => ({
  id: `a:${sigla}:${turma}`, tipo: 'aula', grupo: sigla, rotulo: sigla, titulo: 'Disciplina', detalhe: turma, data: null, dia, inicio, fim, dia_inteiro: false, local: null, url: null,
});
const evento = (id: string, data: string, dia: string, inteiro = true) => ({
  id, tipo: 'evento', grupo: 'g', rotulo: `Evento ${id}`, titulo: `Evento ${id}`, detalhe: 'Entidade', data, dia, inicio: inteiro ? null : '12:00', fim: inteiro ? null : '13:00', dia_inteiro: inteiro, local: 'Biênio', url: 'https://usp.br/x',
});
const grupos = [{ chave: 'MAC0110', tipo: 'aula', nome: 'MAC0110 Introdução à Computação', detalhe: '', patrocinado: false }, { chave: 'MAT2454', tipo: 'aula', nome: 'MAT2454 Cálculo II', detalhe: '', patrocinado: false }];
const grupo = [{ chave: 'g', tipo: 'evento', nome: 'Agenda', detalhe: 'Entidade', patrocinado: true }];

describe('references', () => {
  test('a closed fence is marked whole, an open one is not', () => {
    expect(blocosDaResposta('```uspapo-lugar\nitens=l:poli\n```', false, 378)[0]).toMatchObject({ tipo: 'widget', widget: 'lugar', campos: 'itens=l:poli', nivel: 1 });
    expect(blocosDaResposta('```uspapo-lugar\nitens=l:po', true, 378)[0]).toMatchObject({ tipo: 'widget', nivel: 0 });
  });
  test('an older grade reads a week; a curriculum also its requirements; an unknown type nothing; repeats once', () => {
    const p = pedidosDeWidgets(['grade turmas=MAC0110:1,MAT2454:2', 'curriculo curso=3032', 'curriculo curso=3032', 'novo x=1', 'calendario visao=xyz itens=e:1']);
    expect(p.map((x) => x.tipo)).toEqual(['calendario', 'curriculo', 'requisitos', 'calendario']);
    expect(p[0]).toMatchObject({ visao: 'semana', itens: 'a:MAC0110:1,a:MAT2454:2' });
    expect(p[3].visao).toBe('semana');
  });
});

test('every color that leaves is #rrggbb (the web refuses a turn with any other)', () => {
  const quadros = ['claro', 'escuro', 'oled'].flatMap((tema) => [
    desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos, itens: [aula('MAC0110', '2026047', 'seg', '08:00', '10:00')], fontes: [] }, { tema }),
    desenhar('lugar itens=l:poli', { pontos: [{ id: 'l:poli', nome: 'Poli', rotulo: 'Poli', detalhe: '', lat: -23.55, lon: -46.73 }], fontes: [] }, { tema }),
  ]);
  const cores = quadros.flatMap((q) => [...q.pecas.map((p) => p.fundo), ...[...q.filas, ...q.legenda, ...q.chips].flatMap((f) => [f.cor, f.fundo])]);
  expect(cores.length).toBeGreaterThan(50);
  for (const p of quadros.flatMap((q) => q.pecas)) {
    expect(['texto', 'apagado', 'destaque', 'fundo']).toContain(p.cor);
    expect(['linha', 'texto', 'destaque']).toContain(p.borda);
  }
  for (const c of cores) expect(c).toMatch(/^#[0-9a-f]{6}$/);
});

describe('calendar', () => {
  test('a clash splits the column and is said; turmas at the same slot share a block; a long gap folds', () => {
    const q = desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos, fontes: ['JupiterWeb'], itens: [
      aula('MAC0110', '2026047', 'seg', '08:00', '10:00'), aula('MAC0110', '2026048', 'seg', '08:00', '10:00'), aula('MAT2454', '2026001', 'seg', '09:00', '11:00'), aula('MAT2454', '2026001', 'qua', '19:00', '21:00'),
    ] });
    expect(q.titulo).toBe('Grade horária');
    expect(q.detalhe).toBe('6h de aula por semana');
    expect(q.avisos).toEqual(['Choque Seg, 09:00–10:00: MAC0110 × MAT2454']);
    expect(q.pecas.filter((p) => p.tipo === 'contorno' && p.tracejada).length).toBe(2);
    expect(q.altura).toBeLessThan(24 + 13 * 42);
    expect(q.legenda[0]).toMatchObject({ a: 'MAC0110 T47 e T48', b: 'Introdução à Computação' });
  });
  test('a dated week names its days; the weekend only when used', () => {
    const q = desenhar('calendario x=1', { visao: 'semana', de: '2026-10-26', ate: '2026-11-01', grupos: grupo, fontes: [], itens: [evento('1', '2026-10-27', 'ter', false)] });
    expect(q.titulo).toBe('Semana · 26/10 a 01/11');
    expect(q.pecas.filter((p) => p.fonte === 'titulo').map((p) => p.texto)).toEqual(['Seg 26', 'Ter 27', 'Qua 28', 'Qui 29', 'Sex 30']);
  });
  test('the month starts on its Monday and counts what does not fit', () => {
    const q = desenhar('calendario visao=mes', { visao: 'mes', de: '2026-11-01', ate: '2026-11-30', grupos: grupo, fontes: [], itens: ['1', '2', '3'].map((i) => evento(i, '2026-11-02', 'seg')) });
    expect(q.titulo).toBe('Novembro de 2026');
    const dias = q.pecas.filter((p) => p.fonte === 'mono' && /^\d+$/.test(p.texto)).map((p) => p.texto);
    expect(dias.slice(0, 8)).toEqual(['26', '27', '28', '29', '30', '31', '1', '2']);
    expect(q.pecas.some((p) => p.texto === '+1')).toBe(true);
  });
  test('the agenda keeps an event of several days in one row', () => {
    const q = desenhar('calendario visao=agenda', { visao: 'agenda', de: '2026-11-01', ate: '2026-12-31', grupos: grupo, fontes: [], itens: [evento('1', '2026-12-05', 'sab'), evento('1', '2026-12-06', 'dom'), evento('2', '2026-11-03', 'ter', false)] });
    expect(q.filas.map((f) => [f.tipo, f.a])).toEqual([['dia', 'Ter, 03/11'], ['item', '12:00–13:00'], ['dia', 'Sáb, 05/12'], ['item', 'até 06/12']]);
    expect(q.filas[1]).toMatchObject({ link: 'https://usp.br/x', d: 'usp.br' });
  });
});

describe('maps', () => {
  const dados = { rota: '_p~iF~ps|U_ulLnnqC_mqNvxq`@', embarque: [-23.57189, -46.7088], desembarque: [-23.568, -46.74038], origem: [-23.5718, -46.7082], destino: null };
  test('the base layer covers the box and the stops are inside it', () => {
    const q = desenhar('mapa linha=8082-10', { ...dados, rota: '' });
    expect(q).toMatchObject({ estado: 'pronto', mapa: true, detalhe: 'linha 8082-10' });
    for (const p of q.pecas) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.l).toBeLessThanOrEqual(q.largura);
      expect(p.y + p.a).toBeLessThanOrEqual(q.altura);
    }
  });
  test('strokes are paths on the web and dots natively', () => {
    const rota = { ...dados, rota: 'j{znC~xa|G_@`BYRoV{GG_A[Wk@Em@h@B|AqL|Zm@De@T{DF' };
    expect(desenhar('mapa linha=1', rota).riscos.length).toBe(3);
    const nativo = desenhar('mapa linha=1', rota, { nativo: true });
    expect(nativo.riscos.length).toBe(0);
    expect(nativo.pecas.length).toBeGreaterThan(50);
  });
  test('two points at one spot share a pin; the zoom multiplies every size', () => {
    const ponto = (id: string, lat: number) => ({ id, nome: `Lugar ${id}`, rotulo: id, detalhe: 'x', lat, lon: -46.73 });
    const d = { pontos: [ponto('1', -23.55), ponto('2', -23.55), ponto('3', -23.56)], fontes: ['Mapa da USP'] };
    const um = desenhar('lugar itens=x', d), dois = desenhar('lugar itens=x', d, { z: 2 });
    expect(um.filas.map((f) => [f.numero, f.quesitos.length])).toEqual([[1, 2], [2, 1]]);
    expect(dois.pecas[0].x).toBeCloseTo(um.pecas[0].x * 2);
    expect(dois.ml).toBeCloseTo(um.ml * 2);
  });
});

test('a course: cards, the chosen one’s arrows and words', () => {
  const d = (sigla: string) => ({ sigla, nome: `Nome ${sigla}`, aula: 4, trabalho: sigla === 'B' ? 2 : 0, anual: false });
  const dados = { nome: 'Curso', unidade: 'IME', duracao: 8, desde: null, parcial: false, ultimo: null, optativas: { eletivas: 3, livres: 1 },
    semestres: [{ numero: 1, creditos: 4, disciplinas: [d('A')] }, { numero: 2, creditos: 6, disciplinas: [d('B'), d('C')] }] };
  const requisitos = [{ de: 'A', para: 'B', tipo: 'forte', alternativa: false }, { de: 'B', para: 'C', tipo: 'fraco', alternativa: false }];
  const q = desenhar('curriculo curso=1', dados, { requisitos, escolha: 'B' });
  expect(q.riscos.length).toBe(6);
  expect(q.filas[0]).toMatchObject({ a: 'B', c: '2º semestre · 4 + 2 trab.', d: 'Precisa de A. Libera C.' });
  expect(q.pecas.filter((p) => p.tipo === 'toque').map((p) => p.acao)).toEqual(['A', '', 'C']);
  expect(q.notas[1]).toBe('Fora daqui: 3 optativas eletivas e 1 livres.');
});

test('buses: minutes count down, live differs from scheduled, a past one leaves', () => {
  const c = (instante: string, ao_vivo = false) => ({ instante, ao_vivo });
  const q = desenhar('onibus linhas=8082-10 paradas=1', { parada: 'P1', atualizado_em: '2026-10-27T12:00:00-03:00', api_falhou: false, linhas: [
    { linha: '8082-10', sentido: 'Metrô', busp: true, situacao: 'ok', intervalo_min: 12, chegadas: [c('2026-10-27T11:50:00-03:00'), c('2026-10-27T12:04:00-03:00', true), c('2026-10-27T12:16:00-03:00')] },
    { linha: '177H-10', sentido: 'Centro', busp: false, situacao: 'sem_servico', intervalo_min: null, chegadas: [] },
  ] });
  expect(q.filas[0]).toMatchObject({ valor: '4 min', vivo: true, nota: 'ao vivo', c: 'depois em 16 min (agendado) · a cada 12 min' });
  expect(q.filas[1]).toMatchObject({ valor: '', nota: 'não opera agora' });
  expect(q.fonte).toBe('Ao vivo e agendados · SPTrans · atualizado 12:00');
});

test('a professor: the course asked for opens; a fragile mean says so', () => {
  const ficha = (n: number, votos: number) => ({ ficha: n, nome: `Curso ${n} - MAC011${n}`, nota: 7.25, votos, quesitos: [{ nome: 'Dificuldade', media: 8, desvio: 1.5 }] });
  const q = desenhar('avaliacao professor=1 ficha=2', { nome: 'Fulano', unidade: 'IME', disciplinas: [ficha(1, 9), ficha(2, 1)], sem_avaliacao: 1, fonte: 'https://uspavalia.com/professor/1' });
  expect(q.filas.map((f) => f.ativa)).toEqual([false, true]);
  expect(q.filas[1]).toMatchObject({ a: 'Curso 2', b: 'MAC0112 · 1 voto · poucos votos' });
  expect(q.filas[1].quesitos[0]).toMatchObject({ valor: '8,0', desvio: ' ±1,5', neutra: true });
});

test('rooms: the chosen turma, its buildings, a class with no room', () => {
  const h = (sala: string | null) => ({ dia: 'seg', inicio: '08:00', fim: '10:00', sala, predio: sala ? 'Biênio' : null });
  const q = desenhar('sala sigla=MAC0110', { sigla: 'MAC0110', nome: 'IC', periodo: '2026', predios_lista: [{ nome: 'Biênio', lat: -23.55, lon: -46.73 }],
    turmas: [{ codigo: '2026001', professores: [], horarios: [h(null)] }, { codigo: '2026002', professores: ['Fulana'], horarios: [h('D1')] }] }, { escolha: '2026002' });
  expect(q.chips.map((c) => [c.a, c.ativa])).toEqual([['T1', false], ['T2', true]]);
  expect(q.mapa).toBe(true);
  expect(desenhar('sala sigla=MAC0110', { turmas: [{ codigo: '2026001', professores: [], horarios: [h(null)] }], predios_lista: [] }).filas[0].d).toBe('sala ainda não alocada');
});

test('nothing to draw leaves no trace; a failure keeps the frame', () => {
  expect(desenhar('avaliacao professor=1', { disciplinas: [] }).estado).toBe('sumiu');
  expect(desenhar('calendario x=1', { itens: [], grupos: [] }).estado).toBe('sumiu');
  expect(desenhar('onibus linhas=a', null, { estado: 'falhou' })).toMatchObject({ estado: 'falhou', titulo: 'Próximos ônibus' });
});
