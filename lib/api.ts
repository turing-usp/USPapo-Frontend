/**
 * Backend client: `POST /api/chat` as a Server-Sent Events stream (a turn sent with its conversation
 * keeps being answered on the server when the app closes; `retomarChat` reattaches to it and
 * `pararChat` stops it), plus the admin summary.
 *
 * Wire: a `: ok` ping, then one `data: {json}` frame per event (see the backend's
 * app/engine/chat.py for the contract). Web calls the same-origin `/api`: Vercel forwards it in
 * production and Metro forwards it in development. Native calls EXPO_PUBLIC_BACKEND_URL directly.
 * `expo/fetch` is used because React Native's own fetch has no streaming body.
 */
import { fetch } from 'expo/fetch';
import { Platform } from 'react-native';

declare const process: { env: Record<string, string | undefined> };

/**
 * What the app needs of a turn: a status while a tool runs (the server's own wording, shown as plain
 * text), the answer, its sources and how it ended.
 */
export type ChatEvent =
  | { type: 'status'; text: string }
  | { type: 'text'; delta: string }
  | { type: 'sources'; urls: string[] }
  | { type: 'error'; message: string }
  | { type: 'end' };

export function backendUrl(): string {
  if (Platform.OS === 'web') return '';
  return (process.env.EXPO_PUBLIC_BACKEND_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
}

export const SESSAO_EXPIRADA = 'Sua sessão expirou';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly retryAfter: number | null) {
    super(message);
    this.name = 'ApiError';
  }
}

/** A failed response as an ApiError with the backend's own message (`erro`). */
export async function erroDaResposta(res: Response): Promise<ApiError> {
  const corpo = (await res.json().catch(() => null)) as { erro?: unknown; retry_after?: unknown } | null;
  const header = Number(res.headers.get('retry-after'));
  const espera = typeof corpo?.retry_after === 'number' ? corpo.retry_after : Number.isFinite(header) && header > 0 ? header : null;
  const mensagem = res.status === 401 ? SESSAO_EXPIRADA
    : typeof corpo?.erro === 'string' && corpo.erro ? corpo.erro
      : 'Não consegui falar com o USPapo agora. Tente de novo em instantes.';
  return new ApiError(mensagem, res.status, espera);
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

export type ChatRequest = {
  temporario?: boolean;
  question: string;
  history?: { pergunta: string; resposta: string }[];
  sessionId?: string;
  turno?: Turno;
  token: string;
  signal?: AbortSignal;
};

/** Streams the chat events. Throws ApiError on non-2xx and propagates network errors/aborts. */
export async function* streamChat(req: ChatRequest): AsyncGenerator<ChatEvent> {
  if (!req.token) throw new ApiError(SESSAO_EXPIRADA, 401, null);
  const res = await fetch(`${backendUrl()}/api/chat${req.temporario ? '/temporario' : ''}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${req.token}` },
    body: JSON.stringify({
      pergunta: req.question,
      ...(req.history?.length ? { historico: req.history } : {}),
      ...(!req.temporario && req.sessionId ? { session_id: req.sessionId } : {}),
      ...(!req.temporario && req.turno ? { conversa_id: req.turno.conversaId, ordem: req.turno.ordem } : {}),
    }),
    signal: req.signal,
  });
  if (req.temporario && res.status === 404) {
    throw new ApiError('O backend deste ambiente ainda não oferece chat temporário.', 404, null);
  }
  yield* lerEventos(res);
}

/** Replays a turn the server is still answering (or just answered). ApiError 404 when there is none. */
export async function* retomarChat(turno: Turno, token: string, signal?: AbortSignal): AsyncGenerator<ChatEvent> {
  if (!token) throw new ApiError(SESSAO_EXPIRADA, 401, null);
  const consulta = `conversa=${encodeURIComponent(turno.conversaId)}&ordem=${turno.ordem}`;
  yield* lerEventos(await fetch(`${backendUrl()}/api/chat/retomar?${consulta}`, {
    headers: { Authorization: `Bearer ${token}` }, signal,
  }));
}

/** Asks the server to stop a turn (it saves what was written). Never throws. */
export async function pararChat(turno: Turno, token: string): Promise<void> {
  await fetch(`${backendUrl()}/api/chat/parar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ conversa_id: turno.conversaId, ordem: turno.ordem }),
  }).catch(() => undefined);
}

type Resposta = Awaited<ReturnType<typeof fetch>>;

async function* lerEventos(res: Resposta): AsyncGenerator<ChatEvent> {
  if (!res.ok) throw await erroDaResposta(res as unknown as Response);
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

/** GET an admin JSON endpoint with the user's session token. */
export async function getAdmin<T>(caminho: string, token: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${backendUrl()}${caminho}`, { headers: { Authorization: `Bearer ${token}` }, signal });
  if (!res.ok) throw await erroDaResposta(res as unknown as Response);
  return (await res.json()) as T;
}
