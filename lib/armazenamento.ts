/**
 * Every key this app keeps on the device (AsyncStorage; `pendente` is the web's sessionStorage), in
 * one place, with its shape and whose data it is. `usuario` keys hold what the signed-in account
 * wrote or read (cleared on sign-out); `aparelho` keys are this device's own preferences.
 * Supabase keeps its session under its own `sb-*` keys, which `signOut` removes.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

type Escopo = 'usuario' | 'aparelho';

export const CHAVES = {
  /** `uspapo:conversas:<userId>`: JSON `Conversa[]`, the offline history (lib/cache). */
  conversas: { chave: 'uspapo:conversas:', escopo: 'usuario' },
  /** `uspapo:pendente:<conversaId>`: plain text, the first question of a new chat (sessionStorage, web only). */
  pendente: { chave: 'uspapo:pendente:', escopo: 'usuario' },
  /** `comunicados:vistos`: JSON `string[]`, announcement ids already seen or hidden (newest first). */
  comunicadosVistos: { chave: 'comunicados:vistos', escopo: 'aparelho' },
  /** `haptics:enabled`: 'on' | 'off'. */
  haptics: { chave: 'haptics:enabled', escopo: 'aparelho' },
  /** `theme:scheme`: 'light' | 'dark' | 'oled' | 'system'. */
  tema: { chave: 'theme:scheme', escopo: 'aparelho' },
  /** `notificacoes:ativas`: 'on' | 'off' (absent = on). */
  notificacoesAtivas: { chave: 'notificacoes:ativas', escopo: 'aparelho' },
  /** `notificacoes:perguntado`: '1' once the permission was asked. */
  notificacoesPerguntado: { chave: 'notificacoes:perguntado', escopo: 'aparelho' },
} as const satisfies Record<string, { chave: string; escopo: Escopo }>;

const DO_USUARIO = Object.values(CHAVES).filter((c) => c.escopo === 'usuario').map((c) => c.chave);

export const ler = (chave: string): Promise<string | null> => AsyncStorage.getItem(chave).catch(() => null);

export const gravar = (chave: string, valor: string): Promise<void> => AsyncStorage.setItem(chave, valor).catch(() => undefined);

/** A JSON value, or `padrao` when missing or malformed. */
export async function lerJson<T>(chave: string, padrao: T): Promise<T> {
  try {
    const bruto = await AsyncStorage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : padrao;
  } catch {
    return padrao;
  }
}

/** Bytes of the values under a key prefix. */
export async function tamanhoDoPrefixo(prefixo: string): Promise<number> {
  try {
    const pares = await AsyncStorage.multiGet((await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefixo)));
    return pares.reduce((total, [, valor]) => total + (valor?.length ?? 0), 0);
  } catch {
    return 0;
  }
}

export async function limparPrefixo(prefixo: string): Promise<void> {
  const chaves = (await AsyncStorage.getAllKeys().catch(() => [] as readonly string[])).filter((k) => k.startsWith(prefixo));
  await AsyncStorage.multiRemove(chaves).catch(() => undefined);
}

/** Sign-out: forgets everything the account left on this device (the device's own preferences stay). */
export async function limparDadosDoUsuario(): Promise<void> {
  await Promise.all(DO_USUARIO.map(limparPrefixo));
  try {
    if (typeof sessionStorage === 'undefined') return;
    const chaves = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i) ?? '');
    for (const k of chaves) if (DO_USUARIO.some((p) => k.startsWith(p))) sessionStorage.removeItem(k);
  } catch {
    // storage blocked: nothing was kept there
  }
}
