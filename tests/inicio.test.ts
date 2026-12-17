// The drawer's history, the home's rows and the search's ready questions (app.ts): pure rules the
// screens only draw. `bun test tests`.
import { describe, expect, test } from 'bun:test';
import { conversasDoHistorico, datasDosArquivos, linhasDeHoje, perguntasProntas, sugestoesDoInicio } from '../app.ts';

const BRT = -180;
const AGORA = Date.UTC(2026, 11, 17, 12); // 09:00 in São Paulo
const conversa = (id: string, atualizada_em: string, o: { titulo?: string | null; favorita?: boolean } = {}) =>
  ({ id, titulo: o.titulo ?? null, atualizada_em, favorita: o.favorita ?? false });
const mensagem = (conversa_id: string, ordem: number, pergunta: string, resposta: string | null) =>
  ({ conversa_id, ordem, pergunta, resposta, fontes: null });
const historico = (linhas: unknown[], mensagens: unknown[] = [], busca = '', ocultas = '') =>
  conversasDoHistorico(linhas as never, mensagens as never, BRT, busca, ocultas, AGORA);
const texto = (trechos: { texto: string; destaque?: boolean }[]) => trechos.map((t) => (t.destaque ? `[${t.texto}]` : t.texto)).join('');

describe('history', () => {
  test('groups by the local day, favorites first, whatever the input order', () => {
    const c = historico([
      conversa('velha', '2026-10-01T12:00:00Z'),
      conversa('ontem-tarde', '2026-12-17T02:30:00Z'), // 23:30 of the 16th in São Paulo: yesterday, not today
      conversa('hoje', '2026-12-17T03:30:00Z'),
      conversa('semana', '2026-12-12T12:00:00Z'),
      conversa('mes', '2026-11-20T12:00:00Z'),
      conversa('fav', '2025-01-01T00:00:00Z', { favorita: true }),
    ]);
    expect(c.map((x) => [x.id, x.grupo])).toEqual([
      ['fav', 'Favoritas'], ['hoje', 'Hoje'], ['ontem-tarde', 'Ontem'], ['semana', 'Últimos 7 dias'],
      ['mes', 'Últimos 30 dias'], ['velha', 'Anteriores'],
    ]);
  });

  test('an unreadable date counts as now; the title falls back to the first question, then to "Nova conversa"', () => {
    const c = historico([conversa('a', 'ontem'), conversa('b', '2026-12-17T10:00:00Z', { titulo: '  ' })],
      [mensagem('b', 2, 'segunda', 'r'), mensagem('b', 1, 'primeira', 'r')]);
    expect(c.find((x) => x.id === 'a')).toMatchObject({ grupo: 'Hoje', titulo: 'Nova conversa', pergunta: '' });
    expect(c.find((x) => x.id === 'b')).toMatchObject({ titulo: 'primeira', pergunta: 'primeira' });
  });

  test('pending only when the last turn (by ordem) has no answer yet', () => {
    const c = historico([conversa('p', '2026-12-17T10:00:00Z'), conversa('r', '2026-12-17T10:00:00Z'), conversa('v', '2026-12-17T10:00:00Z')], [
      mensagem('p', 1, 'oi', 'olá'), mensagem('p', 2, 'e aí?', '  '),
      mensagem('r', 2, 'e aí?', 'tudo'), mensagem('r', 1, 'oi', null),
    ]);
    expect(Object.fromEntries(c.map((x) => [x.id, x.pendente]))).toEqual({ p: true, r: false, v: false });
  });

  test('hidden ids leave at once, a partial id hides nothing', () => {
    const linhas = [conversa('abc', '2026-12-17T10:00:00Z'), conversa('abcd', '2026-12-17T10:00:00Z'), conversa('x', '2026-12-17T10:00:00Z')];
    expect(historico(linhas, [], '', 'abc,x').map((c) => c.id)).toEqual(['abcd']);
    expect(historico(linhas, [], '', '').map((c) => c.id)).toEqual(['abc', 'abcd', 'x']);
  });

  test('search ignores accents and case, reads answers but not widget fences, and highlights the hit', () => {
    const linhas = [conversa('a', '2026-12-17T10:00:00Z', { titulo: 'Circular' }), conversa('b', '2026-12-17T10:00:00Z', { titulo: 'Bandejão' })];
    const mensagens = [mensagem('a', 1, 'quando passa?', 'Passa às 10h na **Estação** Butantã.\n\n```uspapo-onibus\nlinhas=8012-10 paradas=segredo\n```'),
      mensagem('b', 1, 'cardápio', 'Arroz e feijão')];
    const achou = historico(linhas, mensagens, 'ESTACAO');
    expect(achou.map((c) => c.id)).toEqual(['a']);
    expect(texto(achou[0].achado)).toContain('[Estação]');
    expect(achou[0].busca).toBe('');
    expect(historico(linhas, mensagens, 'segredo')).toEqual([]);
    expect(historico(linhas, mensagens, 'bandejao').map((c) => c.id)).toEqual(['b']);
    expect(historico(linhas, mensagens, 'bandejao')[0].achado).toEqual([]); // the hit is the title itself
  });

  test('the highlight stays on the term after a letter whose lowercase is longer', () => {
    const achou = historico([conversa('a', '2026-12-17T10:00:00Z', { titulo: 'T' })], [mensagem('a', 1, 'İstanbul fica longe do bandejão', 'r')], 'bandejao');
    expect(texto(achou[0].achado)).toContain('[bandejão]');
  });
});

describe('dates of the sponsor files', () => {
  test('in the device zone, across midnight and the year; unreadable = "sem data"', () => {
    expect(datasDosArquivos(['2026-12-17T12:34:00Z', '2027-01-01T02:05:00Z', '2026-12-17T12:00:00-03:00', 'x', ''], BRT))
      .toEqual(['17/12/26, 09:34', '31/12/26, 23:05', '17/12/26, 12:00', 'sem data', 'sem data']);
    expect(datasDosArquivos(['2028-02-29T00:00:00Z'], 0)).toEqual(['29/02/28, 00:00']);
  });
});

describe('home rows', () => {
  const onibus = (instante: string) => ({ onibus: { linha: '8012-10', sentido: 'Metrô Butantã', parada: 'P3', instante, ao_vivo: true }, cardapio: null, prazo: null });

  test('the next bus in minutes, "agora", or a local clock time an hour or more away', () => {
    const valor = (instante: string) => linhasDeHoje(onibus(instante) as never, BRT, AGORA)[0].valor;
    expect(valor('2026-12-17T12:07:00Z')).toBe('7 min');
    expect(valor('2026-12-17T11:59:00Z')).toBe('agora');
    expect(valor('2026-12-17T13:05:00Z')).toBe('10:05');
    expect(valor('2026-12-18T02:30:00Z')).toBe('23:30');
    expect(valor('2026-12-18T03:10:00Z')).toBe('00:10');
    expect(valor('daqui a pouco')).toBe('');
    expect(linhasDeHoje(onibus('2026-12-17T12:07:00Z') as never, BRT, AGORA)[0]).toMatchObject({
      id: 'onibus', texto: 'P3', apoio: '8012-10 · Metrô Butantã', pergunta: 'Quando passa o próximo 8012-10 no P3?' });
  });

  test('the dish with its closing hour, the deadline with its day; missing parts are left out', () => {
    const linhas = linhasDeHoje({ onibus: null, cardapio: { restaurante: 'Central', periodo: 'almoço', prato: 'Feijoada', ate: '14:00' },
      prazo: { titulo: 'Trancamento parcial', data: '2026-03-09' } } as never, BRT, AGORA);
    expect(linhas.map((l) => l.id)).toEqual(['cardapio', 'prazo']);
    expect(linhas[0]).toMatchObject({ apoio: 'Central, até 14h', pergunta: 'Qual é o cardápio de hoje no Central?' });
    expect(linhas[1]).toMatchObject({ valor: '9 mar', pergunta: 'Quando é trancamento parcial?' });
    const meia = linhasDeHoje({ onibus: null, cardapio: { restaurante: 'Física', periodo: 'jantar', prato: 'Peixe', ate: '19:30' },
      prazo: { titulo: 'X', data: '2026-13-40' } } as never, BRT, AGORA);
    expect(meia[0].apoio).toBe('Física, até 19h30');
    expect(meia[1].valor).toBe('');
    expect(linhasDeHoje({ onibus: null, cardapio: null, prazo: null } as never, BRT, AGORA)).toEqual([]);
  });

  test('three distinct suggestions, the same for the same seed', () => {
    for (const semente of [0, 1, 42, 2 ** 31 - 1]) {
      const s = sugestoesDoInicio(semente);
      expect(s).toHaveLength(3);
      expect(new Set(s.map((x) => x.id)).size).toBe(3);
      expect(s.every((x) => x.id === `sugestao-${x.icone}` && x.pergunta.endsWith('?'))).toBe(true);
      expect(sugestoesDoInicio(semente)).toEqual(s);
    }
  });
});

describe('ready questions', () => {
  test('need two letters, ignore accents and case, and stop at three', () => {
    expect(perguntasProntas('b')).toEqual([]);
    expect(perguntasProntas('  ')).toEqual([]);
    expect(perguntasProntas('BANDEJAO')).toEqual(['Qual é o cardápio de hoje no bandejão?', 'Onde fica o Bandejão Central?', 'Que horas abre o bandejão da Física?']);
    expect(perguntasProntas('matrícula')).toHaveLength(3);
    expect(perguntasProntas('xyzw')).toEqual([]);
  });
});
