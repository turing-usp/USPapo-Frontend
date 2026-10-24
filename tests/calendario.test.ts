import {
  ESCALA, buscarCalendario, camposDoCalendario, descreverSemana, horarioDe, montarAgenda, montarMes, montarSemana, somarDias, tituloDoCalendario,
  type DadosDoCalendario, type ItemDoCalendario,
} from '../lib/calendario';
import { duracao, rotuloDaTurma, rotuloDasTurmas, type Dia } from '../lib/grade';
import { lerWidget } from '../lib/widgets';

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/auth', () => ({ sessaoAtual: async () => ({ userId: 'u', token: 't' }) }));

const aula = (sigla: string, codigo: string, dia: Dia, inicio: string, fim: string, data: string | null = null): ItemDoCalendario => ({
  id: `a:${sigla}:${codigo}`, tipo: 'aula', grupo: sigla, rotulo: sigla, titulo: `Disciplina ${sigla}`, detalhe: codigo,
  data, dia, inicio, fim, dia_inteiro: false, local: null, url: null,
});
const evento = (id: string, titulo: string, data: string, dia: Dia, inicio: string | null, fim: string | null): ItemDoCalendario => ({
  id: `e:${id}`, tipo: 'evento', grupo: 'agenda', rotulo: titulo, titulo, detalhe: 'Grêmio', data, dia, inicio, fim,
  dia_inteiro: !inicio, local: 'Biênio', url: null,
});
function dados(itens: ItemDoCalendario[], extra: Partial<DadosDoCalendario> = {}): DadosDoCalendario {
  const grupos = [...new Map(itens.map((i) => [i.grupo, { chave: i.grupo, tipo: i.tipo, nome: i.grupo, detalhe: '', patrocinado: false }])).values()];
  return { visao: 'semana', de: null, ate: null, grupos, itens, fontes: [], ...extra };
}

test('the fences: a calendar asks for its items; an older timetable is a week of its turmas', async () => {
  expect(lerWidget('uspapo-calendario', 'visao=semana de=2026-10-26 itens=a:MAC0110:2026247,e:aaaa\n')).toEqual({
    tipo: 'calendario', campos: { visao: 'semana', de: '2026-10-26', itens: 'a:MAC0110:2026247,e:aaaa' },
  });
  expect(camposDoCalendario('grade', { turmas: 'MAC0110:2026247,MAT2454:2026203' })).toEqual({
    visao: 'semana', itens: 'a:MAC0110:2026247,a:MAT2454:2026203',
  });
  const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(dados([])), { status: 200 }));
  await buscarCalendario({ visao: 'semana', itens: 'a:MAC0110:2026247' });
  expect(String(fetch.mock.calls[0][0])).toMatch(/\/api\/calendario\?visao=semana&itens=a%3AMAC0110%3A2026247$/);
  fetch.mockResolvedValue(new Response('{}', { status: 404 }));
  await expect(buscarCalendario({ itens: 'a:MAC0110:2025101' })).resolves.toBeNull();
  fetch.mockRestore();
});

test('turma labels follow JupiterWeb and durations read as hours', () => {
  expect(rotuloDaTurma('2026247')).toBe('T47');
  expect(rotuloDaTurma('2')).toBe('T2');
  expect(rotuloDasTurmas(['2026201', '2026202', '2026204'])).toBe('T1, T2 e T4');
  expect(duracao(740)).toBe('12h20');
});

test('a timetable: weekdays always, Saturday only when used; same-slot turmas share a block', () => {
  const semana = montarSemana(dados([
    aula('PRO3821', '2026202', 'qua', '10:10', '11:50'), aula('PRO3821', '2026203', 'qua', '10:10', '11:50'),
    aula('MAT2454', '2026203', 'ter', '07:30', '09:10'), aula('MAT2454', '2026203', 'sex', '09:20', '11:00'),
  ]));
  expect(semana.colunas.map((c) => c.dia)).toEqual(['seg', 'ter', 'qua', 'qui', 'sex']);
  expect(semana.blocos).toHaveLength(3);
  expect(semana.blocos.find((b) => b.grupo === 'PRO3821')?.marcas).toEqual(['2026202', '2026203']);
  expect(semana.grupos.map((g) => [g.chave, g.cor])).toEqual([['PRO3821', 0], ['MAT2454', 1]]);
  expect(semana.choques).toEqual([]);
  expect(semana.minutosDeAula).toBe(100 * 3);
  expect(montarSemana(dados([aula('MAC0110', '1', 'sab', '08:00', '12:00')])).colunas.at(-1)?.dia).toBe('sab');
});

test('a clash splits the column and is reported, between classes and events alike', () => {
  const semana = montarSemana(dados([
    aula('MAC0110', '1', 'seg', '08:00', '10:00'), aula('MAT2454', '1', 'seg', '09:00', '11:00'), aula('FAP2201', '1', 'seg', '11:00', '12:00'),
  ]));
  const [mac, mat, fap] = semana.blocos;
  expect([mac.faixa, mac.faixas, mac.choque]).toEqual([0, 2, true]);
  expect([mat.faixa, mat.faixas, mat.choque]).toEqual([1, 2, true]);
  expect([fap.faixa, fap.faixas, fap.choque]).toEqual([0, 1, false]);
  expect(semana.choques).toEqual([{ coluna: 0, inicio: 9 * 60, fim: 10 * 60, rotulos: ['MAC0110', 'MAT2454'] }]);
  expect(descreverSemana(semana)).toContain('choque entre MAC0110 e MAT2454 na segunda, das 09:00 às 10:00');
});

test('time runs in proportion; a long empty stretch folds into a band', () => {
  const semana = montarSemana(dados([
    aula('MAT2454', '1', 'ter', '07:30', '09:10'), aula('MAC0110', '1', 'ter', '19:20', '21:00'), aula('MAC0110', '1', 'qui', '09:20', '11:00'),
  ]));
  const { folga, pxPorMinuto, pausa } = ESCALA;
  expect(semana.y(7 * 60 + 30)).toBe(folga);
  expect(semana.y(9 * 60 + 20)).toBeCloseTo(folga + 110 * pxPorMinuto);
  expect(semana.pausas).toEqual([{ y: folga + 210 * pxPorMinuto, altura: pausa }]);
  expect(semana.altura).toBeCloseTo(2 * folga + 310 * pxPorMinuto + pausa);
  expect(semana.marcas.map((m) => m.minuto)).toEqual([450, 560, 660, 1160, 1260]);
});

test('a dated week mixes classes and events; all-day ones go on top; the weekend shows when used', () => {
  const semana = montarSemana(dados([
    aula('MAC0110', '2026247', 'ter', '21:10', '22:50', '2026-10-27'),
    evento('a', 'Liga de Finanças', '2026-10-27', 'ter', '12:30', '13:30'),
    evento('b', 'Hackathon', '2026-10-31', 'sab', null, null),
    evento('c', 'Palestra', '2026-10-27', 'ter', '21:00', '22:00'),
  ], { de: '2026-10-26', ate: '2026-11-01' }));
  expect(semana.colunas.map((c) => c.data)).toEqual(['2026-10-26', '2026-10-27', '2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31']);
  expect(semana.diaInteiro).toEqual([{ coluna: 5, rotulo: 'Hackathon', cor: 1 }]);
  expect(semana.blocos.map((b) => [b.rotulo, b.codigo])).toEqual([['MAC0110', true], ['Liga de Finanças', false], ['Palestra', false]]);
  expect(semana.choques.map((c) => c.rotulos)).toEqual([['Palestra', 'MAC0110']]);
  expect([semana.minutosDeAula, semana.eventos]).toEqual([100, 3]);
  expect(descreverSemana(semana)).toMatch(/^Semana\. MAC0110: na terça \(27\/10\)/);
});

test('an empty timetable has no height (the widget draws nothing)', () => {
  expect(montarSemana(dados([])).altura).toBe(0);
});

test('the month is whole weeks from Monday; the agenda lists by day, all-day first', () => {
  const d = dados([
    evento('a', 'Liga', '2026-10-27', 'ter', '12:30', '13:30'), evento('b', 'Semana de Engenharia', '2026-10-27', 'ter', null, null),
    evento('c', 'Hackathon', '2026-10-31', 'sab', null, null),
  ], { visao: 'mes', de: '2026-10-01', ate: '2026-10-31' });
  const semanas = montarMes(d);
  expect(semanas[0][0].data).toBe('2026-09-28');
  expect(semanas[0].map((dia) => dia.doMes)).toEqual([false, false, false, true, true, true, true]);
  expect(semanas.at(-1)?.at(-1)?.data).toBe('2026-11-01');
  expect(semanas.flat().find((dia) => dia.data === '2026-10-27')?.itens).toHaveLength(2);
  expect(montarAgenda(d).map((dia) => [dia.data, dia.itens.map((i) => i.titulo)])).toEqual([
    ['2026-10-27', ['Semana de Engenharia', 'Liga']], ['2026-10-31', ['Hackathon']],
  ]);
  // The backend sends an event over several days once per day: the agenda shows it once, with its last day.
  const longo = dados([evento('m', 'Matrícula', '2026-11-30', 'seg', null, null), evento('m', 'Matrícula', '2026-12-01', 'ter', null, null),
    evento('m', 'Matrícula', '2026-12-07', 'seg', null, null)], { visao: 'agenda' });
  const [dia] = montarAgenda(longo);
  expect([dia.data, dia.itens.length, dia.itens[0].ate, horarioDe(dia.itens[0])]).toEqual(['2026-11-30', 1, '2026-12-07', 'até 07/12']);
  expect(tituloDoCalendario(d)).toBe('Outubro de 2026');
  expect(tituloDoCalendario({ ...d, visao: 'agenda', de: '2026-10-26', ate: '2026-11-25' })).toBe('Agenda · 26/10 a 25/11');
  expect(tituloDoCalendario(dados([]))).toBe('Grade horária');
  expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
});
