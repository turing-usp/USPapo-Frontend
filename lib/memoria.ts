/**
 * Per-user memory across conversations (`memorias`, RLS: owner only).
 *
 *   memorias  user_id (pk), ativa, fatos (jsonb object, <= 8 KB), atualizada_em
 *
 * The backend writes `fatos` ({observacoes: [facts in natural language]}) when the model, on its
 * own, keeps something the student told; rows written before 2026-10-24 also have profile fields
 * (curso, unidade...), which the backend rewrites as facts on its next save. The app only reads,
 * reads the row directly (RLS select); every write goes through the RPCs `memoria_ativar`,
 * `memoria_esquecer` and `memoria_limpar`. A missing row means "on, empty". Until the migration is
 * applied the read answers null (unavailable) and the card stays hidden.
 */
import { supabase } from './supabase';

export type ChaveFato = 'curso' | 'unidade' | 'campus' | 'ingresso' | 'vinculo' | 'observacoes';
/** The stored object as is. */
export type Fatos = Record<string, unknown>;
export type Memoria = { ativa: boolean; fatos: Fatos };
/** One displayed fact; `indice` is the fact's position in `observacoes`. */
export type ItemMemoria = { chave: ChaveFato; rotulo: string; valor: string; indice?: number };

const TABELA = 'memorias';
/** Display order and pt-BR labels. */
export const ROTULOS: Record<ChaveFato, string> = {
  curso: 'Curso', unidade: 'Unidade', campus: 'Campus', ingresso: 'Ingresso', vinculo: 'Vínculo', observacoes: 'Observações',
};

const texto = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** A row (or null: no row yet) as `{ativa, fatos}`. */
export function paraMemoria(linha: unknown): Memoria {
  const l = (linha ?? {}) as { ativa?: unknown; fatos?: unknown };
  const fatos = l.fatos && typeof l.fatos === 'object' && !Array.isArray(l.fatos) ? (l.fatos as Fatos) : {};
  return { ativa: l.ativa !== false, fatos };
}

/** The facts in display order (fields, then each note); blank or malformed values are skipped. */
export function itensDaMemoria(fatos: Fatos): ItemMemoria[] {
  return (Object.keys(ROTULOS) as ChaveFato[]).flatMap((chave) => {
    const bruto = fatos[chave];
    const valores = chave === 'observacoes' ? (Array.isArray(bruto) ? bruto : []) : [bruto];
    return valores.flatMap((v, i) => {
      const valor = texto(v);
      return valor ? [{ chave, rotulo: ROTULOS[chave], valor, ...(chave === 'observacoes' ? { indice: i } : {}) }] : [];
    });
  });
}

/** PostgREST's answer while the table does not exist yet. */
export const tabelaAusente = (error: { code?: string } | null, status?: number) =>
  !!error && (error.code === 'PGRST205' || error.code === '42P01' || status === 404);

/** The user's memory, or null when unavailable (table not migrated yet, or the read failed). Never throws. */
export async function lerMemoria(userId: string): Promise<Memoria | null> {
  try {
    const { data, error, status } = await supabase.from(TABELA).select('ativa,fatos').eq('user_id', userId).maybeSingle();
    if (error && !tabelaAusente(error, status)) console.error('[memoria] ler falhou:', error);
    return error ? null : paraMemoria(data);
  } catch (err) {
    console.error('[memoria] ler falhou:', err);
    return null;
  }
}

/** Turns the memory on/off (RPC `memoria_ativar`: the row is created when missing). */
export async function definirMemoriaAtiva(ativa: boolean): Promise<boolean> {
  const { error } = await supabase.rpc('memoria_ativar', { p_ativa: ativa });
  if (error) console.error('[memoria] alternar falhou:', error);
  return !error;
}

/** The `fatos` an RPC returned (an object), or null when the call failed. */
async function novosFatos(chamada: PromiseLike<{ data: unknown; error: unknown }>, operacao: string): Promise<Fatos | null> {
  try {
    const { data, error } = await chamada;
    if (error) throw error;
    return paraMemoria({ fatos: data }).fatos;
  } catch (err) {
    console.error(`[memoria] ${operacao} falhou:`, err);
    return null;
  }
}

/** Forgets facts by their text (RPC `memoria_esquecer`, atomic on the server). The new facts, or null on failure. */
export const removerFatos = (itens: Pick<ItemMemoria, 'valor'>[]): Promise<Fatos | null> =>
  novosFatos(supabase.rpc('memoria_esquecer', { textos: itens.map((i) => i.valor) }), 'esquecer');

/** Forgets everything (RPC `memoria_limpar`). `{}`, or null on failure. */
export const limparMemoria = (): Promise<Fatos | null> => novosFatos(supabase.rpc('memoria_limpar'), 'limpar');
