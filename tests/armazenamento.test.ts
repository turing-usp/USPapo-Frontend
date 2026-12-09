import AsyncStorage from '@react-native-async-storage/async-storage';

import { CHAVES, limparDadosDoUsuario, tamanhoDoPrefixo } from '../lib/armazenamento';
import { guardarConversa, historicoEmCache, limparCache, tamanhoDoCache } from '../lib/cache';
import { carregarHaptics, definirHaptics } from '../lib/device';
import { sair } from '../lib/sessao';

const mockSignOut = jest.fn(async () => ({ error: null }));
const mockEsquecer = jest.fn(async () => undefined);
jest.mock('../lib/supabase', () => ({ supabase: { auth: { signOut: () => mockSignOut() } } }));
jest.mock('../lib/notificacoes', () => ({ esquecerAparelho: () => mockEsquecer() }));

const conversa = (id: string) => ({ id, titulo: id, mensagens: [], pergunta: 'p', resposta: 'r', criada_em: 'a', atualizada_em: '2026-12-01', favorita: false });

beforeEach(async () => {
  await AsyncStorage.clear();
  mockSignOut.mockClear();
  mockEsquecer.mockClear();
});

test('every key is registered once, with a scope', () => {
  const chaves = Object.values(CHAVES).map((c) => c.chave);
  expect(new Set(chaves).size).toBe(chaves.length);
  expect(Object.values(CHAVES).every((c) => c.escopo === 'usuario' || c.escopo === 'aparelho')).toBe(true);
});

test('the offline history is stored under the registry prefix and measured and cleared by it', async () => {
  await guardarConversa('u1', conversa('a'));
  expect(await AsyncStorage.getItem(`${CHAVES.conversas.chave}u1`)).toContain('"id":"a"');
  expect(await tamanhoDoCache()).toBeGreaterThan(10);
  expect(await tamanhoDoPrefixo('nada:')).toBe(0);
  await limparCache();
  expect(await historicoEmCache('u1')).toEqual([]);
});

test('signing out forgets the account\'s data and keeps the device\'s preferences', async () => {
  await guardarConversa('u1', conversa('a'));
  await guardarConversa('u2', conversa('b'));
  await definirHaptics(false);
  await AsyncStorage.setItem(CHAVES.tema.chave, 'oled');
  await sair();
  expect(mockEsquecer).toHaveBeenCalledTimes(1);
  expect(mockSignOut).toHaveBeenCalledTimes(1);
  expect(await historicoEmCache('u1')).toEqual([]);
  expect(await historicoEmCache('u2')).toEqual([]);
  expect(await carregarHaptics()).toBe(false);
  expect(await AsyncStorage.getItem(CHAVES.tema.chave)).toBe('oled');
});

test('sign-out also drops the pending first question the web keeps in sessionStorage', async () => {
  const guardado = new Map([[`${CHAVES.pendente.chave}c1`, 'pergunta'], ['outra', 'fica']]);
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
    get length() { return guardado.size; }, key: (i: number) => [...guardado.keys()][i] ?? null, removeItem: (k: string) => guardado.delete(k),
  } });
  try {
    await limparDadosDoUsuario();
  } finally {
    Reflect.deleteProperty(globalThis, 'sessionStorage');
  }
  expect([...guardado.keys()]).toEqual(['outra']);
});

test('calls made while signing out share one sign-out', async () => {
  await Promise.all([sair(), sair(), sair()]);
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

test('a sign-out that fails halfway still clears the device', async () => {
  await guardarConversa('u1', conversa('a'));
  mockSignOut.mockRejectedValueOnce(new Error('offline'));
  mockEsquecer.mockRejectedValueOnce(new Error('offline'));
  await sair();
  expect(await historicoEmCache('u1')).toEqual([]);
});
