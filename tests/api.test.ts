import { Platform } from 'react-native';

import { ApiError, SESSAO_EXPIRADA, backendUrl, esperaLegivel, getJson, lerFrames, pedir, retomarChat, streamChat, type ChatEvent } from '../lib/api';

const mockFetch = jest.fn();
jest.mock('expo/fetch', () => ({ fetch: (...args: unknown[]) => mockFetch(...args) }));
let mockToken = 't';
jest.mock('../lib/auth', () => ({ sessaoAtual: async () => ({ userId: 'u', token: mockToken }) }));
const mockSair = jest.fn(async () => undefined);
jest.mock('../lib/sessao', () => ({ sair: () => mockSair() }));

test('web uses its own /api in development; native keeps the configured backend', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
  const previous = process.env.EXPO_PUBLIC_BACKEND_URL;
  try {
    process.env.EXPO_PUBLIC_BACKEND_URL = 'https://backend.example/';
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'web' });
    expect(backendUrl()).toBe('');
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    expect(backendUrl()).toBe('https://backend.example');
  } finally {
    Object.defineProperty(Platform, 'OS', descriptor);
    if (previous === undefined) delete process.env.EXPO_PUBLIC_BACKEND_URL;
    else process.env.EXPO_PUBLIC_BACKEND_URL = previous;
  }
});

function resposta(status: number, partes: string[] | object, headers: Record<string, string> = {}) {
  const bytes = Array.isArray(partes) ? partes.map((p) => new TextEncoder().encode(p)) : [];
  return {
    ok: status < 400, status,
    headers: { get: (k: string) => headers[k.toLowerCase()] ?? null },
    json: async () => partes,
    body: { getReader: () => ({ read: async () => (bytes.length ? { done: false, value: bytes.shift() } : { done: true }), releaseLock() {} }) },
  };
}

async function coletar(gen: AsyncGenerator<ChatEvent>) {
  const eventos: ChatEvent[] = [];
  for await (const e of gen) eventos.push(e);
  return eventos;
}

test('lerFrames keeps the partial tail and drops junk', () => {
  const [eventos, resto] = lerFrames(': ok\n\ndata: {"type":"text","delta":"a"}\n\ndata: {nope}\n\ndata: {"type":"x"}\n\ndata: {"type":"end"');
  expect(eventos).toEqual([{ type: 'text', delta: 'a' }]);
  expect(resto).toBe('data: {"type":"end"');
});

test('streams events and decodes accents split across chunks', async () => {
  const frame = 'data: {"type":"text","delta":"ação"}\n\ndata: {"type":"end"}\n\n';
  const bytes = new TextEncoder().encode(frame);
  const meio = frame.indexOf('ç') + 1; // split inside the two-byte "ç"
  mockFetch.mockResolvedValueOnce({
    ...resposta(200, []),
    body: { getReader: () => {
      const partes = [bytes.slice(0, meio), bytes.slice(meio)];
      return { read: async () => (partes.length ? { done: false, value: partes.shift() } : { done: true }), releaseLock() {} };
    } },
  });
  expect(await coletar(streamChat({ question: 'oi' }))).toEqual([{ type: 'text', delta: 'ação' }, { type: 'end' }]);
  const [, init] = mockFetch.mock.calls[0];
  expect(JSON.parse(init.body)).toEqual({ pergunta: 'oi' });
  expect(init.headers.Authorization).toBe('Bearer t');
});

test('maps HTTP failures to ApiError with the backend wording and when to retry', async () => {
  mockFetch.mockResolvedValueOnce(resposta(429, { erro: 'Calma!', retry_after: 30 }));
  await expect(coletar(streamChat({ question: 'oi' }))).rejects.toMatchObject({ status: 429, retryAfter: 30, message: 'Calma! Tente de novo em 30 segundos.' });
  mockFetch.mockResolvedValueOnce(resposta(429, { erro: 'Você perguntou demais. Pode voltar a perguntar em 2 minutos.', retry_after: 120 }));
  await expect(coletar(streamChat({ question: 'oi' }))).rejects.toMatchObject({ message: 'Você perguntou demais. Pode voltar a perguntar em 2 minutos.' });
  mockFetch.mockResolvedValueOnce(resposta(429, {}, { 'retry-after': '3600' }));
  await expect(coletar(streamChat({ question: 'oi' }))).rejects.toMatchObject({ retryAfter: 3600, message: 'Muitas tentativas. Tente de novo em 1 hora.' });
  mockFetch.mockResolvedValueOnce(resposta(500, {}));
  await expect(coletar(streamChat({ question: 'oi' }))).rejects.toMatchObject({ status: 500, retryAfter: null, message: expect.stringContaining('Não consegui falar') });
  expect([esperaLegivel(1), esperaLegivel(59), esperaLegivel(60), esperaLegivel(5400)]).toEqual(['em 1 segundo', 'em 59 segundos', 'em 1 minuto', 'em 2 horas']);
});

test('a 401 signs out once and says the session expired; so does a missing token', async () => {
  mockSair.mockClear();
  mockFetch.mockResolvedValueOnce(resposta(401, { erro: 'x' }));
  await expect(coletar(streamChat({ question: 'oi' }))).rejects.toMatchObject({ status: 401, message: SESSAO_EXPIRADA });
  expect(mockSair).toHaveBeenCalledTimes(1);
  mockToken = '';
  const antes = mockFetch.mock.calls.length;
  await expect(coletar(streamChat({ question: 'oi' }))).rejects.toBeInstanceOf(ApiError);
  expect(mockFetch.mock.calls.length).toBe(antes);
  expect(mockSair).toHaveBeenCalledTimes(2);
  mockToken = 't';
});

test('temporary requests flag the body and omit persistence identifiers', async () => {
  mockFetch.mockResolvedValueOnce(resposta(200, ['data: {"type":"end"}\n\n']));
  await coletar(streamChat({ question: 'segredo', temporario: true, sessionId: 'ignored',
    turno: { conversaId: 'ignored', ordem: 2 }, history: [{ pergunta: 'antes', resposta: 'contexto' }] }));
  const [url, init] = mockFetch.mock.calls.at(-1);
  expect(url).toMatch(/\/api\/chat$/);
  expect(JSON.parse(init.body)).toEqual({ pergunta: 'segredo', temporario: true, historico: [{ pergunta: 'antes', resposta: 'contexto' }] });
});

test('pedir: Bearer from the session, base URL, getJson with nulo404, and a response that never starts times out', async () => {
  mockFetch.mockResolvedValueOnce(resposta(200, { ok: 1 }));
  expect(await getJson('/api/x')).toEqual({ ok: 1 });
  expect(mockFetch.mock.calls.at(-1)[1].headers.Authorization).toBe('Bearer t');
  mockFetch.mockResolvedValueOnce(resposta(404, {}));
  expect(await getJson('/api/x', { nulo404: true })).toBeNull();
  mockFetch.mockResolvedValueOnce(resposta(404, {}));
  await expect(getJson('/api/x')).rejects.toMatchObject({ status: 404 });

  jest.useFakeTimers();
  try {
    mockFetch.mockImplementationOnce((_u: string, init: { signal: AbortSignal }) => new Promise((_r, rejeitar) => {
      init.signal.addEventListener('abort', () => rejeitar(new Error('aborted')));
    }));
    const espera = expect(pedir('/api/x', { prazoMs: 50 })).rejects.toMatchObject({ status: 408 });
    await jest.advanceTimersByTimeAsync(60);
    await espera;
  } finally {
    jest.useRealTimers();
  }
});

test('pedir: the caller aborting still aborts the request, and is not a timeout', async () => {
  const dono = new AbortController();
  mockFetch.mockImplementationOnce((_u: string, init: { signal: AbortSignal }) => new Promise((_r, rejeitar) => {
    init.signal.addEventListener('abort', () => rejeitar(new Error('aborted')));
  }));
  const pedido = pedir('/api/x', { signal: dono.signal });
  await Promise.resolve();
  await Promise.resolve();
  dono.abort();
  await expect(pedido).rejects.toThrow('aborted');
});

test('retomarChat reads the turn the server keeps, 404 when there is none', async () => {
  mockFetch.mockResolvedValueOnce(resposta(200, ['data: {"type":"end"}\n\n']));
  expect(await coletar(retomarChat({ conversaId: 'c 1', ordem: 3 }))).toEqual([{ type: 'end' }]);
  expect(mockFetch.mock.calls.at(-1)[0]).toMatch(/\/api\/chat\/retomar\?conversa=c%201&ordem=3$/);
  mockFetch.mockResolvedValueOnce(resposta(404, {}));
  await expect(coletar(retomarChat({ conversaId: 'c', ordem: 0 }))).rejects.toMatchObject({ status: 404 });
});

test('events the app does not use are dropped (an older backend still sends them)', () => {
  const [eventos] = lerFrames('data: {"type":"provedor","name":"g","index":0}\n\ndata: {"type":"pensando"}\n\n'
    + 'data: {"type":"tool","state":"start","index":0,"name":"pesquisar_web"}\n\ndata: {"type":"status","text":"Pesquisando a web"}\n\n');
  expect(eventos).toEqual([{ type: 'status', text: 'Pesquisando a web' }]);
});

test('retomar answers a finished turn from the database: text, sources and end with turno and salvo', async () => {
  mockFetch.mockResolvedValueOnce(resposta(200, [
    'data: {"type":"text","delta":"salva"}\n\ndata: {"type":"sources","urls":["https://usp.br"]}\n\n',
    'data: {"type":"end","turno":"7d1c","salvo":true}\n\n',
  ]));
  expect(await coletar(retomarChat({ conversaId: 'c', ordem: 1 }))).toEqual([
    { type: 'text', delta: 'salva' }, { type: 'sources', urls: ['https://usp.br'] }, { type: 'end', turno: '7d1c', salvo: true },
  ]);
});

test('a busy server (503) reaches the user as its own message, with the wait, and is not retried', async () => {
  const calls = mockFetch.mock.calls.length;
  mockFetch.mockResolvedValueOnce(resposta(503, { erro: 'O USPapo está cheio agora. Tente de novo em instantes.' }, { 'retry-after': '5' }));
  await expect(coletar(streamChat({ question: 'oi', turno: { conversaId: 'c', ordem: 0 } })))
    .rejects.toMatchObject({ status: 503, retryAfter: 5, message: 'O USPapo está cheio agora. Tente de novo em instantes.' });
  expect(mockFetch.mock.calls.length).toBe(calls + 1);
});
