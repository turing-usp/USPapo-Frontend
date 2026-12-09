/**
 * The chat's lines and its pure reducer: a stream event becomes the next state, saved turns become
 * lines, a thrown failure becomes a chat error. No I/O.
 */
import { ApiError, SESSAO_EXPIRADA, type ChatEvent } from './api';
import { mapAuthError } from './auth';
import type { Mensagem } from './conversations';

export type Linha =
  | { id: string; autor: 'user'; texto: string }
  | { id: string; autor: 'assistant'; texto: string; fontes: string[]; completo: boolean; ordem: number }
  | { id: string; autor: 'erro'; mensagem: string; tipo: TipoErro }
  | { id: string; autor: 'nota'; texto: string };
export type TipoErro = 'sessao' | 'limite' | 'rede' | 'outro';
export type Status = 'idle' | 'respondendo' | 'errou';
/** `etapa`: the status of the last tool this turn used (null until one runs); `salvo`: the server stored the turn. */
export type EstadoChat = { linhas: Linha[]; status: Status; pergunta: string; ordem: number; etapa: string | null; salvo: boolean };


export const estadoVazio = (): EstadoChat => ({ linhas: [], status: 'idle', pergunta: '', ordem: 0, etapa: null, salvo: false });

/** Saved turns as lines (a trailing pending turn is left out: it is about to be re-sent). */
export function linhasSalvas(mensagens: Mensagem[]): Linha[] {
  return mensagens.filter((m) => m.resposta !== null).flatMap((m): Linha[] => [
    { id: `user:${m.ordem}`, autor: 'user', texto: m.pergunta },
    { id: `assistant:${m.ordem}`, autor: 'assistant', texto: m.resposta ?? '', fontes: m.fontes, completo: true, ordem: m.ordem },
  ]);
}

export function iniciar(pergunta: string, ordem: number, anteriores: Linha[]): EstadoChat {
  return {
    linhas: [...anteriores, { id: `user:${ordem}`, autor: 'user', texto: pergunta }],
    status: 'respondendo', pergunta, ordem, etapa: null, salvo: false,
  };
}

export function erroLinha(estado: EstadoChat, mensagem: string, tipo: TipoErro): EstadoChat {
  return {
    ...estado, status: 'errou',
    linhas: [...estado.linhas, { id: `erro:${estado.linhas.length}`, autor: 'erro', mensagem, tipo }],
  };
}

/** Pure reducer: one stream event -> next state. Late events after an error are ignored. */
export function reduzir(estado: EstadoChat, ev: ChatEvent): EstadoChat {
  if (estado.status === 'errou') return estado;
  const linhas = estado.linhas;
  const ultima = linhas[linhas.length - 1];
  const respostaAberta = ultima?.autor === 'assistant' && !ultima.completo ? ultima : null;
  switch (ev.type) {
    case 'status':
      return typeof ev.text === 'string' && ev.text.trim() ? { ...estado, etapa: ev.text.trim().slice(0, 60) } : estado;
    case 'text':
      return { ...estado, linhas: respostaAberta
        ? [...linhas.slice(0, -1), { ...respostaAberta, texto: respostaAberta.texto + ev.delta }]
        : [...linhas, { id: `assistant:${estado.ordem}`, autor: 'assistant', texto: ev.delta, fontes: [], completo: false, ordem: estado.ordem }] };
    case 'sources':
      return respostaAberta ? { ...estado, linhas: [...linhas.slice(0, -1), { ...respostaAberta, fontes: ev.urls }] } : estado;
    case 'error':
      return erroLinha(estado, ev.message, 'outro');
    case 'end':
      return { ...estado, status: 'idle', salvo: ev.salvo === true,
        linhas: respostaAberta ? [...linhas.slice(0, -1), { ...respostaAberta, completo: true }] : linhas };
    default:
      return estado;
  }
}

/** A thrown failure as a chat error (the Stop button is not an error). */
export function traduzirFalha(err: unknown): { mensagem: string; tipo: TipoErro } {
  if (err instanceof ApiError) {
    if (err.status === 401) return { mensagem: SESSAO_EXPIRADA, tipo: 'sessao' };
    if (err.status === 429) return { mensagem: err.message, tipo: 'limite' };
    return { mensagem: err.message, tipo: 'outro' };
  }
  if (err instanceof TypeError) return { mensagem: 'Sem conexão. Verifique sua internet e tente de novo.', tipo: 'rede' };
  return { mensagem: mapAuthError(err), tipo: 'outro' };
}

