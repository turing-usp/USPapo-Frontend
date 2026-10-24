/**
 * The sponsors' screen (app/(main)/patrocinio): the entities the signed-in account manages and their
 * files, through the backend (app/patrocinio.py), which checks every request. Uploading and
 * downloading need a file picker, which only the web build has today; the apps list, rename, switch
 * off and delete.
 */
import { Platform } from 'react-native';

import { backendUrl, erroDaResposta } from './api';
import { sessaoAtual } from './auth';

export type ArquivoDaEntidade = {
  id: string; tipo: 'ics'; nome: string; descricao: string; bytes: number; versao: number; eventos: number; ativo: boolean;
  criado_em: string; atualizado_em: string;
};
export type Entidade = {
  id: string; slug: string; nome: string; descricao: string; patrocinada: boolean; ativa: boolean; arquivos: ArquivoDaEntidade[];
};
export type Painel = { admin: boolean; limites: { bytes: number; arquivos: number; tipos: string[] }; entidades: Entidade[] };

/** Choosing and saving files: the web only (no file picker in the apps' native build yet). */
export const ARQUIVOS_NO_APARELHO = Platform.OS === 'web';

async function pedir(caminho: string, init: RequestInit = {}): Promise<Response> {
  const { token } = await sessaoAtual();
  const res = await fetch(`${backendUrl()}${caminho}`, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (!res.ok) throw await erroDaResposta(res);
  return res;
}

/** What the screen shows; an account that manages nothing gets no entities (and no screen). */
export async function carregarPainel(): Promise<Painel> {
  return (await (await pedir('/api/patrocinio')).json()) as Painel;
}

/** Whether the account manages any entity (the settings card that opens the screen). Never throws. */
export async function gerenciaAlgo(): Promise<boolean> {
  try {
    return (await carregarPainel()).entidades.length > 0;
  } catch {
    return false;
  }
}

const corpo = (arquivo: Blob) => ({ method: 'POST', body: arquivo, headers: { 'Content-Type': 'text/calendar' } });

export async function enviarArquivo(entidade: string, nome: string, arquivo: Blob): Promise<ArquivoDaEntidade> {
  const consulta = new URLSearchParams({ entidade, nome }).toString();
  return (await (await pedir(`/api/patrocinio/arquivos?${consulta}`, corpo(arquivo))).json()) as ArquivoDaEntidade;
}

export async function substituirArquivo(id: string, arquivo: Blob): Promise<ArquivoDaEntidade> {
  return (await (await pedir(`/api/patrocinio/arquivos/${encodeURIComponent(id)}/conteudo`, corpo(arquivo))).json()) as ArquivoDaEntidade;
}

export async function editarArquivo(id: string, mudancas: Partial<Pick<ArquivoDaEntidade, 'nome' | 'descricao' | 'ativo'>>): Promise<ArquivoDaEntidade> {
  return (await (await pedir(`/api/patrocinio/arquivos/${encodeURIComponent(id)}`, {
    method: 'POST', body: JSON.stringify(mudancas), headers: { 'Content-Type': 'application/json' },
  })).json()) as ArquivoDaEntidade;
}

export async function apagarArquivo(id: string): Promise<void> {
  await pedir(`/api/patrocinio/arquivos/${encodeURIComponent(id)}/apagar`, { method: 'POST' });
}

/** The current version, saved by the browser under the name the backend gives. */
export async function baixarArquivo(id: string): Promise<void> {
  const res = await pedir(`/api/patrocinio/arquivos/${encodeURIComponent(id)}/conteudo`);
  const nome = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'calendario.ics';
  const url = URL.createObjectURL(await res.blob());
  const link = Object.assign(document.createElement('a'), { href: url, download: nome });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens the browser's file picker for a calendar; null when nothing is chosen. */
export function escolherArquivo(tipos: string[]): Promise<File | null> {
  return new Promise((resolver) => {
    const entrada = Object.assign(document.createElement('input'), { type: 'file', accept: [...tipos, 'text/calendar'].join(',') });
    entrada.onchange = () => resolver(entrada.files?.[0] ?? null);
    entrada.oncancel = () => resolver(null);
    entrada.click();
  });
}

export function formatarTamanho(n: number): string {
  return n < 1024 ? `${n} B` : n < 1024 * 1024 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`;
}
