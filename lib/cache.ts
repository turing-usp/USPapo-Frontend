/** Read-only offline cache: the last known conversations per user, in AsyncStorage. */
import { CHAVES, gravar as gravarChave, lerJson, limparPrefixo, tamanhoDoPrefixo } from './armazenamento';
import { LIMITE_HISTORICO, type Conversa } from './conversations';

const PREFIXO = CHAVES.conversas.chave;

async function ler(userId: string): Promise<Conversa[]> {
  const lista = await lerJson<Conversa[]>(PREFIXO + userId, []);
  return Array.isArray(lista) ? lista : [];
}

async function gravar(userId: string, conversas: Conversa[]): Promise<void> {
  const ordenadas = [...conversas].sort((a, b) => b.atualizada_em.localeCompare(a.atualizada_em));
  await gravarChave(PREFIXO + userId, JSON.stringify(ordenadas.slice(0, LIMITE_HISTORICO)));
}

export const historicoEmCache = ler;
export const guardarHistorico = gravar;

export async function conversaEmCache(userId: string, id: string): Promise<Conversa | null> {
  return (await ler(userId)).find((c) => c.id === id) ?? null;
}

export async function guardarConversa(userId: string, conversa: Conversa): Promise<void> {
  await gravar(userId, [conversa, ...(await ler(userId)).filter((c) => c.id !== conversa.id)]);
}

export async function esquecerConversa(userId: string, id: string): Promise<void> {
  await gravar(userId, (await ler(userId)).filter((c) => c.id !== id));
}

/** Bytes used by every cached history on this device. */
export const tamanhoDoCache = () => tamanhoDoPrefixo(PREFIXO);

export const limparCache = () => limparPrefixo(PREFIXO);
