import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { retomarChat, streamChat, ApiError, type ChatEvent } from '../lib/api';
import { guardarPendente, useChat } from '../lib/chat';
import * as conversations from '../lib/conversations';

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/auth', () => ({ sessaoAtual: async () => ({ userId: 'user', token: 'token' }), mapAuthError: String }));
jest.mock('../lib/api', () => ({ ...jest.requireActual('../lib/api'), streamChat: jest.fn(), pararChat: jest.fn(), retomarChat: jest.fn() }));
jest.mock('../lib/cache', () => ({ conversaEmCache: jest.fn(async () => null), guardarConversa: jest.fn() }));
jest.mock('../lib/conversations', () => ({ anexarMensagem: jest.fn(async () => undefined), lerConversa: jest.fn(async () => null) }));
jest.mock('../lib/notificacoes', () => ({ aoPerguntar: jest.fn(), avisarRespostaPronta: jest.fn() }));
jest.mock('../lib/device', () => ({ haptics: { send: jest.fn(), press: jest.fn(), error: jest.fn(), finished: jest.fn() } }));

let chat: ReturnType<typeof useChat>;
function Harness({ id }: { id: string }) {
  chat = useChat(id, { aoSessaoExpirada: jest.fn() });
  return null;
}
const flush = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const emitir = (...eventos: ChatEvent[]) => async function* () { yield* eventos; };

async function abrir(id: string, pergunta?: string) {
  if (pergunta) guardarPendente(id, pergunta);
  let renderer!: ReactTestRenderer;
  await act(async () => { renderer = create(<Harness id={id} />); });
  await flush();
  return renderer;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(conversations.lerConversa).mockResolvedValue(null);
});

test('end with salvo true: the server stored the answer, the app writes nothing', async () => {
  jest.mocked(streamChat).mockImplementation(emitir({ type: 'text', delta: 'resp' }, { type: 'end', turno: 'u1', salvo: true }));
  const r = await abrir('c-salvo', 'oi');
  expect(chat.linhas).toHaveLength(2);
  expect(chat.status).toBe('idle');
  expect(conversations.anexarMensagem).not.toHaveBeenCalled();
  await act(async () => r.unmount());
});

test('end without salvo: the app writes the turn as the fallback', async () => {
  jest.mocked(streamChat).mockImplementation(emitir({ type: 'text', delta: 'resp' }, { type: 'end' }));
  const r = await abrir('c-antigo', 'oi');
  expect(conversations.anexarMensagem).toHaveBeenCalledTimes(1);
  expect(conversations.anexarMensagem).toHaveBeenCalledWith('user', 'c-antigo', { ordem: 0, pergunta: 'oi', resposta: 'resp', fontes: [] });
  await act(async () => r.unmount());
});

test('end with salvo false (save failed on the server): fallback write too', async () => {
  jest.mocked(streamChat).mockImplementation(emitir({ type: 'text', delta: 'resp' }, { type: 'end', turno: null, salvo: false }));
  const r = await abrir('c-falhou', 'oi');
  expect(conversations.anexarMensagem).toHaveBeenCalledTimes(1);
  await act(async () => r.unmount());
});

test('the app no longer creates the pending turn before sending', async () => {
  jest.mocked(streamChat).mockImplementation(emitir({ type: 'text', delta: 'r' }, { type: 'end', salvo: true }));
  const r = await abrir('c-sem-pendente', 'oi');
  expect(jest.mocked(conversations.anexarMensagem).mock.calls.every(([, , t]) => t.resposta !== undefined)).toBe(true);
  expect(jest.mocked(streamChat).mock.calls[0][0]).toMatchObject({ turno: { conversaId: 'c-sem-pendente', ordem: 0 } });
  await act(async () => r.unmount());
});

test('reopening a pending turn the server finished: retomar answers from the database, no write', async () => {
  jest.mocked(conversations.lerConversa).mockResolvedValue({
    id: 'c-ret', titulo: 'oi', pergunta: 'oi', resposta: null, criada_em: '', atualizada_em: '', favorita: false,
    mensagens: [{ ordem: 0, pergunta: 'oi', resposta: null, fontes: [] }],
  });
  jest.mocked(retomarChat).mockImplementation(emitir({ type: 'text', delta: 'do banco' },
    { type: 'sources', urls: ['https://usp.br'] }, { type: 'end', turno: 'u2', salvo: true }));
  const r = await abrir('c-ret');
  expect(streamChat).not.toHaveBeenCalled();
  expect(chat.linhas[1]).toMatchObject({ texto: 'do banco', fontes: ['https://usp.br'], completo: true });
  expect(conversations.anexarMensagem).not.toHaveBeenCalled();
  await act(async () => r.unmount());
});

test('a busy server (503) shows its message and nothing retries', async () => {
  jest.mocked(streamChat).mockImplementation(async function* () { throw new ApiError('O USPapo está cheio agora.', 503, 5); });
  const r = await abrir('c-503', 'oi');
  expect(chat.status).toBe('errou');
  expect(chat.linhas.at(-1)).toMatchObject({ autor: 'erro', mensagem: 'O USPapo está cheio agora.' });
  expect(streamChat).toHaveBeenCalledTimes(1);
  expect(conversations.anexarMensagem).not.toHaveBeenCalled();
  await act(async () => r.unmount());
});
