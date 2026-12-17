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

test('every color that leaves is #rrggbb (the web refuses a turn with any other); roles are known', () => {
  const quadros = ['claro', 'escuro'].flatMap((tema) => [
    desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos, itens: [aula('MAC0110', '2026047', 'seg', '08:00', '10:00'), aula('MAT2454', '2026001', 'ter', '08:00', '10:00')], fontes: [] }, { tema }),
    desenhar('lugar itens=l:poli', { pontos: [{ id: 'l:poli', nome: 'Poli', rotulo: 'Poli', detalhe: '', lat: -23.55, lon: -46.73 }], fontes: [] }, { tema }),
  ]);
  const cores = quadros.flatMap((q) => [...q.pecas.map((p) => p.fundo), ...[...q.filas, ...q.chips].flatMap((f) => [f.cor, f.fundo])]);
  expect(cores.length).toBeGreaterThan(30);
  for (const p of quadros.flatMap((q) => q.pecas)) {
    expect(['texto', 'apoio', 'destaque', 'folha', 'sobre-marca', 'branco']).toContain(p.cor);
    expect(['linha', 'texto', 'destaque']).toContain(p.borda);
  }
  for (const c of cores) expect(c).toMatch(/^#[0-9a-f]{6}$/);
});

test('groups differ by orange or blue, fill and corner; the first takes the theme’s accent', () => {
  const quatro = ['A', 'B', 'C', 'D'].map((s) => ({ chave: s, tipo: 'evento', nome: s, detalhe: '', patrocinado: false }));
  const itens = ['A', 'B', 'C', 'D'].map((g, i) => ({ ...evento(g, '', ['seg', 'ter', 'qua', 'qui'][i], false), grupo: g, rotulo: g, inicio: '08:00', fim: '10:00' }));
  for (const [tema, primeira] of [['claro', '#0660a2'], ['escuro', '#f1863d']]) {
    const q = desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos: quatro, itens, fontes: [] }, { tema });
    const blocos = q.pecas.filter((p) => p.tipo === 'caixa' && p.l < 60 && p.a === 44);
    expect(blocos.map((p) => p.fundo).slice(0, 2)).toEqual([primeira, primeira === '#0660a2' ? '#f1863d' : '#0660a2']);
    const formas = blocos.map((p) => `${p.fundo}|${p.raio > 10}`);
    expect(new Set(formas).size).toBe(4);
  }
});

describe('calendar', () => {
  test('only the bands with a class; a clash is outlined and said; a long gap is a dotted cut', () => {
    const q = desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos, fontes: ['JupiterWeb'], itens: [
      aula('MAC0110', '2026047', 'seg', '08:00', '10:00'), aula('MAC0110', '2026048', 'seg', '08:00', '10:00'), aula('MAT2454', '2026001', 'seg', '09:00', '11:00'), aula('MAT2454', '2026001', 'qua', '19:00', '21:00'),
    ] });
    expect(q.titulo).toBe('Grade horária');
    expect(q.detalhe).toBe('6h de aula por semana');
    expect(q.avisos).toEqual(['Choque Seg, 09:00–10:00: MAC0110 × MAT2454']);
    expect(q.pecas.filter((p) => p.tipo === 'contorno' && p.tracejada).length).toBe(2);
    expect(q.pecas.filter((p) => p.fonte === 'mono' && /h/.test(p.texto) && p.x === 0).map((p) => p.texto)).toEqual(['8h', '9h', '19h']);
    expect(q.pecas.filter((p) => p.tipo === 'caixa' && p.l < 3).length).toBeGreaterThan(20);
    expect(q.pecas.filter((p) => p.texto === 'MAC').length).toBe(1);
  });
  test('a dated week names its days; the weekend only when used', () => {
    const q = desenhar('calendario x=1', { visao: 'semana', de: '2026-10-26', ate: '2026-11-01', grupos: grupo, fontes: [], itens: [evento('1', '2026-10-27', 'ter', false)] });
    expect(q.titulo).toBe('Semana · 26/10 a 01/11');
    expect(q.pecas.filter((p) => p.y === 0 && p.fonte === 'mono').map((p) => p.texto)).toEqual(['seg 26', 'ter 27', 'qua 28', 'qui 29', 'sex 30']);
  });
  test('an event that crosses midnight is a timed block on each of its days, never all-day', () => {
    // The backend slices it per day (agenda._fatia_do_dia): 22:00–24:00, then 00:00–02:00.
    const noite = (data: string, dia: string, inicio: string, fim: string) => ({ ...evento('9', data, dia, false), inicio, fim });
    const q = desenhar('calendario x=1', { visao: 'semana', de: '2026-10-26', ate: '2026-11-01', grupos: grupo, fontes: [], itens: [
      noite('2026-10-29', 'qui', '22:00', '24:00'), noite('2026-10-30', 'sex', '00:00', '02:00')] });
    expect(q.pecas.filter((p) => p.fonte === 'mono' && /h/.test(p.texto) && p.x === 0).map((p) => p.texto)).toEqual(['0h', '22h']);
    expect(q.pecas.filter((p) => p.texto === 'Evento 9' && p.linhas === 3).length).toBe(2);
  });
  test('more than three disciplines: one day at a time, today first, a day picked by chip', () => {
    const cinco = ['MAC0110', 'MAT2454', 'MAC0329', 'FIS0101', 'QUI0101'];
    const g = cinco.map((s) => ({ chave: s, tipo: 'aula', nome: s, detalhe: '', patrocinado: false }));
    const itens = cinco.map((s, i) => aula(s, '1', i < 3 ? 'ter' : 'qui', `${8 + i * 2}:00`.padStart(5, '0'), `${9 + i * 2}:40`.padStart(5, '0')));
    const q = desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos: g, itens, fontes: [] });
    expect(q.altura).toBe(0);
    expect(q.chips.map((c) => [c.a, c.ativa])).toEqual([['ter', true], ['qui', false]]);
    expect(q.filas.map((f) => [f.a, f.c])).toEqual([['08:00', 'até 09:40 · MAC0110'], ['10:00', 'até 11:40 · MAT2454'], ['12:00', 'até 13:40 · MAC0329']]);
    expect(desenhar('calendario visao=semana itens=x', { visao: 'semana', grupos: g, itens, fontes: [] }, { escolha: 'qui' }).filas.length).toBe(2);
  });
  test('the month: Sunday first, the answer’s day a square, the rest round, the answer’s first in the list', () => {
    const q = desenhar('calendario visao=mes itens=1,2', { visao: 'mes', de: '2026-11-01', ate: '2026-11-30', grupos: grupo, fontes: [], itens: [evento('2', '2026-11-02', 'seg'), evento('1', '2026-11-30', 'seg')] });
    expect(q.titulo).toBe('Novembro de 2026');
    expect(q.pecas.slice(0, 7).map((p) => p.texto)).toEqual(['d', 's', 't', 'q', 'q', 's', 's']);
    const um = q.pecas.find((p) => p.texto === '1'), trinta = q.pecas.find((p) => p.texto === '30');
    expect(um?.x).toBeLessThan(50);
    expect(trinta?.cor).toBe('sobre-marca');
    expect(q.pecas.filter((p) => p.fundo === '#f1863d').length).toBe(1);
    expect(q.filas.map((f) => [f.a, f.ativa])).toEqual([['30 nov', true], ['2 nov', false]]);
  });
  test('the agenda: the date on a day’s first row, an event of several days in one row', () => {
    const q = desenhar('calendario visao=agenda', { visao: 'agenda', de: '2026-11-01', ate: '2026-12-31', grupos: grupo, fontes: [], itens: [evento('1', '2026-12-05', 'sab'), evento('1', '2026-12-06', 'dom'), evento('2', '2026-11-03', 'ter', false), evento('3', '2026-11-03', 'ter', false)] });
    expect(q.filas.map((f) => f.a)).toEqual(['3 nov', '', '5 dez']);
    expect(q.filas[0]).toMatchObject({ c: '12:00–13:00 · Biênio · Entidade', link: 'https://usp.br/x', d: 'usp.br' });
    expect(q.filas[2].c.startsWith('até 6 dez')).toBe(true);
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

test('a course: pills, the chosen one filled, its trails bent and dotted', () => {
  const d = (sigla: string) => ({ sigla, nome: `Nome ${sigla}`, aula: 4, trabalho: sigla === 'B' ? 2 : 0, anual: false });
  const dados = { nome: 'Curso', unidade: 'IME', duracao: 8, desde: null, parcial: false, ultimo: null, optativas: { eletivas: 3, livres: 1 },
    semestres: [{ numero: 1, creditos: 4, disciplinas: [d('A')] }, { numero: 2, creditos: 6, disciplinas: [d('B'), d('C')] }] };
  const requisitos = [{ de: 'A', para: 'B', tipo: 'forte', alternativa: false }, { de: 'B', para: 'C', tipo: 'fraco', alternativa: false }];
  const q = desenhar('curriculo curso=1', dados, { requisitos, escolha: 'B' });
  expect(q.riscos.length).toBe(4);
  expect(q.pecas.filter((p) => p.fundo === '#f1863d').length).toBe(1);
  expect(q.pecas.filter((p) => p.tipo === 'caixa' && p.raio === 3.5).length).toBe(2);
  expect(q.filas[0]).toMatchObject({ a: 'B', c: '2º semestre · 4 + 2 trab.', d: 'Precisa de A. Libera C.' });
  expect(q.pecas.filter((p) => p.tipo === 'toque').map((p) => p.acao)).toEqual(['A', '', 'C']);
  expect(q.notas[1]).toBe('Fora daqui: 3 optativas eletivas e 1 livres.');
  expect(desenhar('curriculo curso=1 sigla=A', dados, { requisitos }).filas[0].a).toBe('A');
});

test('buses: labels too close to share a line stack under each other, and the rule grows', () => {
  const c = (instante: string) => ({ instante, ao_vivo: false });
  const q = desenhar('onibus linhas=8084-10 paradas=1', { parada: 'P1', atualizado_em: '2026-10-27T12:00:00-03:00', api_falhou: false, linhas: [
    { linha: '8084-10', sentido: 'Cid. Universitária', busp: true, situacao: 'ok', intervalo_min: 10, chegadas: [c('2026-10-27T12:00:00-03:00'), c('2026-10-27T12:02:00-03:00'), c('2026-10-27T12:12:00-03:00'), c('2026-10-27T12:14:00-03:00')] },
  ] });
  expect(q.filas[0].quesitos.map((k) => [k.nome, k.nivel])).toEqual([['agora', 0], ['12:02', 1], ['12:12', 0], ['12:14', 1]]);
  expect(q.filas[0].numero).toBe(1);
});

test('buses: one rule a direction on a shared scale; the bus at the next, dots after; a past one leaves', () => {
  const c = (instante: string, ao_vivo = false) => ({ instante, ao_vivo });
  const q = desenhar('onibus linhas=8082-10 paradas=1', { parada: 'P1', atualizado_em: '2026-10-27T12:00:00-03:00', api_falhou: false, linhas: [
    { linha: '8082-10', sentido: 'Metrô', busp: true, situacao: 'ok', intervalo_min: 12, chegadas: [c('2026-10-27T11:50:00-03:00'), c('2026-10-27T12:04:00-03:00', true), c('2026-10-27T12:16:00-03:00')] },
    { linha: '8082-10', sentido: 'Cidade Universitária', busp: true, situacao: 'ok', intervalo_min: 12, chegadas: [c('2026-10-27T12:10:00-03:00')] },
    { linha: '177H-10', sentido: 'Centro', busp: false, situacao: 'sem_servico', intervalo_min: null, chegadas: [] },
  ] });
  expect(q.filas[0]).toMatchObject({ a: '8082-10', b: 'Metrô', vivo: true });
  expect(q.filas[0].quesitos.map((k) => [k.nome, k.barra, k.neutra])).toEqual([['4 min', 0.2, false], ['12:16', 0.8, true]]);
  expect(q.filas[1]).toMatchObject({ a: '', b: 'Cidade Universitária' });
  expect(q.filas[1].quesitos[0].barra).toBe(0.5);
  expect(q.filas[2]).toMatchObject({ a: '177H-10', nota: 'Não opera agora.' });
  expect(q.filas[2].quesitos).toEqual([]);
  expect(q.fonte).toBe('Ao vivo e agendados · SPTrans · atualizado 12:00');
  expect(q.filas[0].quesitos.map((k) => k.nivel)).toEqual([0, 0]);
});

test('a professor: the big number of the course asked for; a fragile mean says so', () => {
  const ficha = (n: number, votos: number) => ({ ficha: n, nome: `Curso ${n} - MAC011${n}`, nota: 7.25, votos, quesitos: [{ nome: 'Dificuldade', media: 8, desvio: 1.5 }] });
  const q = desenhar('avaliacao professor=1 ficha=2', { nome: 'Fulano', unidade: 'IME', disciplinas: [ficha(1, 9), ficha(2, 1)], sem_avaliacao: 1, fonte: 'https://uspavalia.com/professor/1' });
  expect(q.chips.map((c) => [c.a, c.ativa])).toEqual([['MAC0111', false], ['MAC0112', true]]);
  expect(q.filas[0]).toMatchObject({ a: 'Curso 2', valor: '7,3', b: 'de 10, em 1 voto (poucos)' });
  expect(q.filas[0].quesitos[0]).toMatchObject({ valor: '8,0', desvio: ' ±1,5', neutra: true });
});

test('rooms: the chosen turma in the agenda’s format, its building, a class with no room', () => {
  const h = (sala: string | null) => ({ dia: 'seg', inicio: '08:00', fim: '10:00', sala, predio: sala ? 'Biênio' : null });
  const q = desenhar('sala sigla=MAC0110', { sigla: 'MAC0110', nome: 'IC', periodo: '2026', predios_lista: [{ nome: 'Biênio', lat: -23.55, lon: -46.73 }],
    turmas: [{ codigo: '2026001', professores: [], horarios: [h(null)] }, { codigo: '2026002', professores: ['Fulana'], horarios: [h('D1')] }] }, { escolha: '2026002' });
  expect(q.chips.map((c) => [c.a, c.ativa])).toEqual([['T1', false], ['T2', true]]);
  expect(q.mapa).toBe(true);
  expect(q.filas[0]).toMatchObject({ a: 'seg 08:00', b: 'D1 · Biênio', c: 'até 10:00' });
  expect(q).toMatchObject({ pergunta: 'Como chego ao Biênio?', copia: 'D1, Biênio' });
  expect(q.link).toContain('openstreetmap.org/?mlat=-23.55000');
  expect(desenhar('sala sigla=MAC0110', { turmas: [{ codigo: '2026001', professores: [], horarios: [h(null)] }], predios_lista: [] }).filas[0].b).toBe('Sala ainda não alocada');
});

test('a route: its stops as a line, walks dotted, minutes on the right', () => {
  const q = desenhar('mapa linha=8012-10 de=1 ate=2', { rota: '', embarque: [-23.57189, -46.7088], desembarque: [-23.568, -46.74038], origem: null, destino: [-23.56, -46.73],
    passos: [{ tipo: 'embarque', nome: 'Terminal', minutos: null }, { tipo: 'desembarque', nome: 'Portão 3', minutos: 16 }, { tipo: 'pe', nome: 'o prédio', minutos: 7 }, { tipo: 'chegada', nome: '', minutos: 7 }] });
  expect(q.filas.map((f) => [f.tipo, f.a, f.valor, f.c])).toEqual([['embarque', 'Terminal', '', 'onibus'], ['desembarque', 'Portão 3', '16 min', 'pe'], ['chegada', 'Seu destino', '7 min', '']]);
  expect(q.filas[1].b).toBe('7 min a pé até o prédio');
});

test('a place: one pin asks the way, copies its name and opens outside', () => {
  const q = desenhar('lugar itens=l:poli', { pontos: [{ id: 'l:poli', nome: 'Poli', rotulo: 'Poli', detalhe: 'Av. Prof. Luciano Gualberto', lat: -23.55, lon: -46.73 }], fontes: [] });
  expect(q).toMatchObject({ pergunta: 'Como chego a Poli?', copia: 'Poli, Av. Prof. Luciano Gualberto' });
  expect(q.link).toBe('https://www.openstreetmap.org/?mlat=-23.55000&mlon=-46.73000#map=18/-23.55000/-46.73000');
});

test('a menu: the meal being served first, the other behind its icon', () => {
  const r = (periodo: string, ate: string, prato: string) => ({ periodo, ate, prato, vegetal: 'Grão', acompanhamento: 'Arroz', sobremesa: null });
  const dados = { restaurante: 'Central', refeicoes: [r('almoco', '13:30', 'Frango'), r('jantar', '19:45', 'Carne')], fontes: ['Prefeitura do Campus'] };
  const almoco = desenhar('cardapio restaurante=6 data=2026-10-27', dados, { agora: Date.UTC(2026, 9, 27, 14) });
  expect(pedido('cardapio restaurante=6 data=2026-10-27')).toMatchObject({ tipo: 'cardapio', itens: '6', de: '2026-10-27' });
  expect(almoco.chips.map((c) => [c.d, c.ativa])).toEqual([['sol', true], ['lua', false]]);
  expect(almoco.sub).toBe('Central, até 13h30');
  expect(almoco.filas.map((f) => [f.a, f.b])).toEqual([['prato', 'Frango'], ['vegetal', 'Grão'], ['junto', 'Arroz']]);
  expect(desenhar('cardapio restaurante=6', dados, { agora: Date.UTC(2026, 9, 27, 18) }).filas[0].b).toBe('Carne');
  expect(desenhar('cardapio restaurante=6', dados, { escolha: 'jantar' }).filas[0].b).toBe('Carne');
  expect(desenhar('cardapio restaurante=6', { refeicoes: [] }).estado).toBe('sumiu');
  // RUCard has no hours (ate null): lunch until 15h, no "até" in the line.
  const semHora = { restaurante: 'Central', refeicoes: [{ ...r('almoco', '', 'Frango'), ate: null }, { ...r('jantar', '', 'Carne'), ate: null }] };
  const meioDia = desenhar('cardapio restaurante=6', semHora, { agora: Date.UTC(2026, 9, 27, 17, 59) });
  expect([meioDia.filas[0].b, meioDia.sub]).toEqual(['Frango', 'Central']);
  expect(desenhar('cardapio restaurante=6', semHora, { agora: Date.UTC(2026, 9, 27, 18, 1) }).filas[0].b).toBe('Carne');
});

test('nothing to draw leaves no trace; a failure keeps the frame', () => {
  expect(desenhar('avaliacao professor=1', { disciplinas: [] }).estado).toBe('sumiu');
  expect(desenhar('calendario x=1', { itens: [], grupos: [] }).estado).toBe('sumiu');
  expect(desenhar('onibus linhas=a', null, { estado: 'falhou' })).toMatchObject({ estado: 'falhou', titulo: 'Próximos ônibus' });
});
