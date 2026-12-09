/**
 * What the home hands the chat screen before any database write: the first question of a new chat
 * (kept in memory, and in sessionStorage on the web so a reload keeps it) and the "temporary chat"
 * switch the chrome draws.
 */
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { CHAVES } from './armazenamento';

// ── first-question handoff (home -> chat, before any database write) ──
const pendentes = new Map<string, string>();
const CHAVE = CHAVES.pendente.chave;
export const chatTemporario = (id: string): boolean => id.startsWith('temporario-');

// The home's "temporary chat" switch: the chrome draws it (its glass blurs only in the chrome's
// layer) and the home reads it when the first question starts the chat.
let proximoTemporario = false;
const aoMudarTemporario = new Set<() => void>();
const assinarTemporario = (ouvir: () => void) => {
  aoMudarTemporario.add(ouvir);
  return () => { aoMudarTemporario.delete(ouvir); };
};
export function definirTemporario(ativo: boolean): void {
  if (ativo === proximoTemporario) return;
  proximoTemporario = ativo;
  aoMudarTemporario.forEach((ouvir) => ouvir());
}
/** Whether the next chat started from the home is temporary. */
export function useTemporario(): boolean {
  return useSyncExternalStore(assinarTemporario, () => proximoTemporario, () => false);
}

export function guardarPendente(id: string, pergunta: string): void {
  pendentes.set(id, pergunta);
  if (Platform.OS === 'web' && !chatTemporario(id)) {
    try { sessionStorage.setItem(CHAVE + id, pergunta); } catch { /* storage blocked: memory is enough */ }
  }
}

export function tomarPendente(id: string): string | null {
  let pergunta = pendentes.get(id) ?? null;
  if (!pergunta && Platform.OS === 'web' && !chatTemporario(id)) {
    try { pergunta = sessionStorage.getItem(CHAVE + id); } catch { pergunta = null; }
  }
  return pergunta;
}

export function esquecerPendente(id: string): void {
  pendentes.delete(id);
  if (Platform.OS === 'web' && !chatTemporario(id)) {
    try { sessionStorage.removeItem(CHAVE + id); } catch { /* ignore */ }
  }
}

export function novoId(): string {
  const c = globalThis.crypto as { randomUUID?: () => string } | undefined;
  return c?.randomUUID?.() ?? 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

