/**
 * Backend client. `pedir` is the one way to call the backend (base URL, Supabase token, timeout,
 * errors, signing out on a 401); `getJson` reads JSON. `POST /api/chat` is a Server-Sent Events stream (a turn sent with
 * its conversation keeps being answered on the server when the app closes; `retomarChat` reattaches
 * to it and `pararChat` stops it).
 *
 * Wire: a `: ok` ping, then one `data: {json}` frame per event (see the backend's
 * app/engine/chat.py for the contract). Web calls the same-origin `/api`: Vercel forwards it in
 * production and Metro forwards it in development. Native calls EXPO_PUBLIC_BACKEND_URL directly.
 * `expo/fetch` is used because React Native's own fetch has no streaming body.
 */
import { fetch } from 'expo/fetch';
import { Platform } from 'react-native';

import { sessaoAtual } from './auth';
import { sair } from './sessao';

declare const process: { env: Record<string, string | undefined> };

/**
 * What the app needs of a turn: a status while a tool runs (the server's own wording, shown as plain
 * text), the answer, its sources and how it ended (`end.salvo`: the server already stored the turn).
 */
export type ChatEvent =
  | { type: 'status'; text: string }
  | { type: 'text'; delta: string }
  | { type: 'sources'; urls: string[] }
  | { type: 'error'; message: string }
  | { type: 'end'; turno?: string | null; salvo?: boolean };

export function backendUrl(): string {
  if (Platform.OS === 'web') return '';
  return (process.env.EXPO_PUBLIC_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

export const SESSAO_EXPIRADA = 'Sua sessão expirou';
const FALHA_GERAL = 'Não consegui falar com o USPapo agora. Tente de novo em instantes.';
/** Long enough for a free-tier backend waking up; the clock stops when the response starts. */
const PRAZO_MS = 60_000;

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter: number | null) {
    super(message);
    this.name = 'ApiError';
  }
}

/** 'em 30 segundos', 'em 2 minutos', 'em 1 hora'. */
export function esperaLegivel(segundos: number): string {
  for (const [unidade, tamanho] of [['hora', 3600], ['minuto', 60]] as const) {
    if (segundos >= tamanho) {
      const n = Math.round(segundos / tamanho);
      return `em ${n} ${unidade}${n === 1 ? '' : 's'}`;
    }
  }
  const n = Math.max(1, Math.ceil(segundos));
  return `em ${n} segundo${n === 1 ? '' : 's'}`;
}

/** A failed response as an ApiError with the backend's own message (`erro`); a 429 says when to retry. */
async function erroDaResposta(res: Response | Resposta): Promise<ApiError> {
  const corpo = (await res.json().catch(() => null)) as { erro?: unknown; retry_after?: unknown } | null;
  const header = Number(res.headers.get('retry-after'));
  const espera = typeof corpo?.retry_after === 'number' ? corpo.retry_after : Number.isFinite(header) && header > 0 ? header : null;
  const doServidor = typeof corpo?.erro === 'string' && corpo.erro ? corpo.erro : '';
  let mensagem = res.status === 401 ? SESSAO_EXPIRADA : doServidor || FALHA_GERAL;
  if (res.status === 429 && espera !== null && !/\bem \d/.test(mensagem)) {
    mensagem = `${doServidor || 'Muitas tentativas.'} Tente de novo ${esperaLegivel(espera)}.`;
  }
  return new ApiError(mensagem, res.status, espera);
}

type Resposta = Awaited<ReturnType<typeof fetch>>;
export type OpcoesDoPedido = Omit<RequestInit, 'signal' | 'body'> & {
  body?: string | Blob;
  signal?: AbortSignal;
  /** Time allowed until the response starts (not for its body: a chat stream may run long). */
  prazoMs?: number;
};

/**
 * The one way to call the backend: base URL per platform, the Supabase session's Bearer token, a
 * timeout, and every failure as an ApiError (401 = session expired; 429 with when to retry; the
 * server's own `erro` text). Returns the response on 2xx.
 */
export async function pedir(caminho: string, { prazoMs = PRAZO_MS, signal, headers, ...init }: OpcoesDoPedido = {}): Promise<Resposta> {
  const { token } = await sessaoAtual();
  if (!token) {
    await sair();
    throw new ApiError(SESSAO_EXPIRADA, 401, null);
  }
  const controle = new AbortController();
  if (signal?.aborted) controle.abort();
  else signal?.addEventListener('abort', () => controle.abort(), { once: true });
  let estourou = false;
  const relogio = setTimeout(() => { estourou = true; controle.abort(); }, prazoMs);
  let res: Resposta;
  try {
    res = await fetch(`${backendUrl()}${caminho}`, {
      ...(init as object), headers: { ...(headers as Record<string, string>), Authorization: `Bearer ${token}` }, signal: controle.signal,
    } as Parameters<typeof fetch>[1]);
  } catch (err) {
    if (estourou) throw new ApiError('O USPapo demorou demais para responder. Tente de novo.', 408, null);
    throw err;
  } finally {
    clearTimeout(relogio);
  }
  if (res.status === 401) await sair();
  if (!res.ok) throw await erroDaResposta(res);
  return res;
}

/** GET as JSON. With `nulo404`, a 404 is `null` (the thing is gone) instead of an error. */
export async function getJson<T>(caminho: string, opcoes: OpcoesDoPedido & { nulo404?: boolean } = {}): Promise<T | null> {
  const { nulo404, ...resto } = opcoes;
  try {
    return (await (await pedir(caminho, resto)).json()) as T;
  } catch (err) {
    if (nulo404 && err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

const TIPOS = new Set(['status', 'text', 'sources', 'error', 'end']);

/** The complete frames in `buffer`; returns [events, leftover]. Malformed or unknown frames are dropped. */
export function lerFrames(buffer: string): [ChatEvent[], string] {
  const normalizado = buffer.replace(/\r\n/g, '\n');
  const corte = normalizado.lastIndexOf('\n\n');
  if (corte < 0) return [[], normalizado];
  const eventos: ChatEvent[] = [];
  for (const linha of normalizado.slice(0, corte).split('\n')) {
    if (!linha.startsWith('data:')) continue;
    try {
      const evento = JSON.parse(linha.slice(5).trim());
      if (evento && TIPOS.has(evento.type)) eventos.push(evento as ChatEvent);
    } catch {
      // a corrupt frame costs one event, not the stream
    }
  }
  return [eventos, normalizado.slice(corte + 2)];
}

/** The turn a request names: the server saves its answer and can be reattached to or stopped. */
export type Turno = { conversaId: string; ordem: number };

type ChatRequest = {
  temporario?: boolean;
  question: string;
  history?: { pergunta: string; resposta: string }[];
  sessionId?: string;
  turno?: Turno;
  signal?: AbortSignal;
};

/** Streams the chat events. Throws ApiError on non-2xx and propagates network errors/aborts. */
export async function* streamChat(req: ChatRequest): AsyncGenerator<ChatEvent> {
  yield* lerEventos(await pedir('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      pergunta: req.question,
      ...(req.temporario ? { temporario: true } : {}),
      ...(req.history?.length ? { historico: req.history } : {}),
      ...(!req.temporario && req.sessionId ? { session_id: req.sessionId } : {}),
      ...(!req.temporario && req.turno ? { conversa_id: req.turno.conversaId, ordem: req.turno.ordem } : {}),
    }),
    signal: req.signal,
  }));
}

/** Replays a turn the server is still answering (or just answered). ApiError 404 when there is none. */
export async function* retomarChat(turno: Turno, signal?: AbortSignal): AsyncGenerator<ChatEvent> {
  const consulta = `conversa=${encodeURIComponent(turno.conversaId)}&ordem=${turno.ordem}`;
  yield* lerEventos(await pedir(`/api/chat/retomar?${consulta}`, { signal }));
}

/** Asks the server to stop a turn (it saves what was written). Never throws. */
export async function pararChat(turno: Turno): Promise<void> {
  await pedir('/api/chat/parar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversa_id: turno.conversaId, ordem: turno.ordem }),
  }).catch(() => undefined);
}

async function* lerEventos(res: Resposta): AsyncGenerator<ChatEvent> {
  const leitor = res.body?.getReader();
  if (!leitor) throw new ApiError('A resposta chegou vazia.', 502, null);
  const decodificador = new TextDecoder(); // one streaming decoder: accents may split across chunks
  let resto = '';
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      const [eventos, sobra] = lerFrames(resto + decodificador.decode(value, { stream: true }));
      resto = sobra;
      yield* eventos;
    }
    yield* lerFrames(resto + '\n\n')[0];
  } finally {
    leitor.releaseLock?.();
  }
}
