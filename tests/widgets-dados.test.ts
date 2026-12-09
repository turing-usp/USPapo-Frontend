import { DADOS_DOS_WIDGETS, LIMITE_DO_CACHE, VALIDADE_MS, buscarWidget, caminhoDoWidget, camposDaConsulta, limparCacheDosWidgets } from '../lib/widgets';
import { getJson } from '../lib/api';

jest.mock('../lib/api', () => ({ getJson: jest.fn() }));
const getJsonMock = jest.mocked(getJson);

beforeEach(() => {
  limparCacheDosWidgets();
  getJsonMock.mockReset().mockResolvedValue({ ok: true });
  jest.useFakeTimers();
  jest.setSystemTime(Date.parse('2026-12-09T12:00:00Z'));
});
afterEach(() => jest.useRealTimers());

describe('the registry', () => {
  test.each([
    ['mapa', { linha: '8084-10', de: '1', ate: '2', origem: 'p1', destino: 'poli', extra: 'x' }, '/api/widget/mapa?linha=8084-10&de=1&ate=2&origem=p1&destino=poli'],
    ['onibus', { linhas: '8084-10', paradas: '120010357' }, '/api/widget/onibus?linhas=8084-10&paradas=120010357'],
    ['calendario', { visao: 'semana', itens: 'a:MAC0110:2026247' }, '/api/widget/calendario?visao=semana&itens=a%3AMAC0110%3A2026247'],
    ['lugar', { itens: 'l:poli,e:x y' }, '/api/widget/lugar?itens=l%3Apoli%2Ce%3Ax%20y'],
    ['curriculo', { curso: '45052' }, '/api/widget/curriculo?curso=45052'],
    ['requisitos', { curso: '45052' }, '/api/widget/requisitos?curso=45052'],
    ['sala', { sigla: 'MAC2166' }, '/api/widget/sala?sigla=MAC2166'],
    // `ficha` is the widget's own state, not part of the reference.
    ['avaliacao', { professor: '4811', ficha: '22002' }, '/api/widget/avaliacao?professor=4811'],
  ])('%s asks GET /api/widget/{tipo} with only its registered fields', (tipo, campos, caminho) => {
    expect(caminhoDoWidget(tipo, campos)).toBe(caminho);
  });

  test('the older grade fence is a week of its turmas on the calendar route', () => {
    expect(camposDaConsulta('grade', { turmas: 'MAC0110:2026247,MAT2454:2026203' })).toEqual({ visao: 'semana', itens: 'a:MAC0110:2026247,a:MAT2454:2026203' });
    expect(caminhoDoWidget('grade', { turmas: 'MAC0110:2026247' })).toBe('/api/widget/calendario?visao=semana&itens=a%3AMAC0110%3A2026247');
  });

  test('an unknown widget is an error, never a request', () => {
    expect(() => caminhoDoWidget('hologramas', {})).toThrow('widget desconhecido');
    expect(() => caminhoDoWidget('constructor', {})).toThrow();
    expect(Object.keys(DADOS_DOS_WIDGETS)).toContain('requisitos');
  });
});

describe('the data cache', () => {
  const campos = { sigla: 'MAC2166' };

  test('a reference is asked once while its answer is fresh, and again after the TTL', async () => {
    await buscarWidget('sala', campos);
    await buscarWidget('sala', campos);
    expect(getJsonMock).toHaveBeenCalledTimes(1);
    expect(getJsonMock).toHaveBeenCalledWith('/api/widget/sala?sigla=MAC2166', { nulo404: true });
    jest.setSystemTime(Date.now() + VALIDADE_MS + 1);
    await buscarWidget('sala', campos);
    expect(getJsonMock).toHaveBeenCalledTimes(2);
  });

  test('requests in flight are shared', async () => {
    await Promise.all([buscarWidget('sala', campos), buscarWidget('sala', campos)]);
    expect(getJsonMock).toHaveBeenCalledTimes(1);
  });

  test('a 404 (null) is never kept: the timetable that flips at midnight is asked again', async () => {
    getJsonMock.mockResolvedValueOnce(null);
    expect(await buscarWidget('sala', campos)).toBeNull();
    expect(await buscarWidget('sala', campos)).toEqual({ ok: true });
    expect(getJsonMock).toHaveBeenCalledTimes(2);
  });

  test('a failure is never kept', async () => {
    getJsonMock.mockRejectedValueOnce(new Error('500'));
    await expect(buscarWidget('sala', campos)).rejects.toThrow('500');
    await expect(buscarWidget('sala', campos)).resolves.toEqual({ ok: true });
    expect(getJsonMock).toHaveBeenCalledTimes(2);
  });

  test('the cache has a size cap: the oldest references leave first', async () => {
    for (let i = 0; i < LIMITE_DO_CACHE + 5; i++) await buscarWidget('sala', { sigla: `S${i}` });
    getJsonMock.mockClear();
    await buscarWidget('sala', { sigla: `S${LIMITE_DO_CACHE + 4}` });
    expect(getJsonMock).not.toHaveBeenCalled();
    await buscarWidget('sala', { sigla: 'S0' });
    expect(getJsonMock).toHaveBeenCalledTimes(1);
  });

  test('validadeMs 0 (the next buses) skips the cache and passes the abort signal', async () => {
    const { signal } = new AbortController();
    await buscarWidget('onibus', { linhas: '8084-10' }, { validadeMs: 0, signal });
    await buscarWidget('onibus', { linhas: '8084-10' }, { validadeMs: 0, signal });
    expect(getJsonMock).toHaveBeenCalledTimes(2);
    expect(getJsonMock).toHaveBeenCalledWith('/api/widget/onibus?linhas=8084-10', { nulo404: true, signal });
  });
});
