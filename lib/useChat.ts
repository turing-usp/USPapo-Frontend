/**
 * The `useChat` hook: one conversation = one `conversas` row with ordered turns. The server is the
 * single writer: it creates the conversation and the pending turn, keeps answering when the app
 * closes and stores the answer before its `end` event (`salvo`). The app writes the turn only when
 * `end` does not say `salvo` (old server, or the save failed).
 * Opening a conversation with a pending turn reattaches to the server's answer, and only re-sends
 * it when there is none. "Parar" stops it on the server, which saves the partial answer (pressed
 * before the stream began, the app saves the turn as interrupted). Of the tools the app only keeps
 * the server's status for the last one used, shown beside the thinking mark.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, pararChat, retomarChat, streamChat, type Turno } from './api';
import { sessaoAtual } from './auth';
import { conversaEmCache, guardarConversa } from './cache';
import { estadoVazio, erroLinha, iniciar, linhasSalvas, reduzir, traduzirFalha, type EstadoChat, type Linha } from './chat-reducer';
import { anexarMensagem, lerConversa, type Conversa, type Mensagem } from './conversations';
import { haptics } from './device';
import { aoPerguntar, avisarRespostaPronta } from './notificacoes';
import { chatTemporario, esquecerPendente, tomarPendente } from './pendentes';

const CONTEXTO_TURNOS = 6;
const NOTA_INTERROMPIDA = 'A resposta foi interrompida.';
/** How the server stores a stopped answer (USPapo-Backend/app/jobs.py). */
const MARCA_INTERROMPIDA = '*Resposta interrompida.*';

export function useChat(id: string, opts: { aoSessaoExpirada: () => void; pertoDoFim?: () => boolean }) {
  const temporario = chatTemporario(id);
  const descartada = useRef(false);
  const [estado, atualizarEstado] = useState<EstadoChat>(() => {
    const pergunta = tomarPendente(id);
    return pergunta ? iniciar(pergunta, 0, []) : estadoVazio();
  });
  const setEstado = useCallback((valor: EstadoChat) => {
    if (!descartada.current) atualizarEstado(valor);
  }, []);
  const [carregou, setCarregou] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const conversa = useRef<Conversa | null>(null);
  const controle = useRef<AbortController | null>(null);
  const turno = useRef<Turno | null>(null);
  const parado = useRef(false);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  /** Streams a turn: sent now, or (`retomar`) the server's answer already underway ('sem-job' if none). */
  const responder = useCallback(async (pergunta: string, ordem: number, uid: string, retomar = false): Promise<'ok' | 'sem-job' | 'falhou'> => {
    controle.current?.abort();
    const ctrl = new AbortController();
    controle.current = ctrl;
    const alvo = { conversaId: id, ordem };
    turno.current = temporario ? null : alvo;
    // "Parar" while the pending turn was being saved: the server has no answer to stop, so the
    // stream never starts and the turn is saved as interrupted here.
    const paradoAntes = parado.current;
    if (paradoAntes) ctrl.abort();
    const salvas = (conversa.current?.mensagens ?? []).filter((m) => m.resposta !== null && m.ordem < ordem);
    let local = iniciar(pergunta, ordem, linhasSalvas(salvas));
    setEstado(local);
    if (descartada.current) return 'falhou';
    const eventos = retomar ? retomarChat(alvo, ctrl.signal) : streamChat({
      question: pergunta, sessionId: id, signal: ctrl.signal, turno: temporario ? undefined : alvo, temporario,
      history: salvas.slice(-CONTEXTO_TURNOS).map((m) => ({ pergunta: m.pergunta, resposta: m.resposta as string })),
    });
    try {
      for await (const ev of eventos) {
        local = reduzir(local, ev);
        setEstado(local);
      }
    } catch (err) {
      if (ctrl.signal.aborted) {
        // Leaving the screen also aborts: the server goes on and saves the answer. Only "Parar"
        // ends the turn, and the server saves the partial answer marked as interrupted.
        const aberta = local.linhas.find((l): l is Extract<Linha, { autor: 'assistant' }> => l.autor === 'assistant' && !l.completo);
        const encerradas = local.linhas.map((l): Linha => (l === aberta ? { ...aberta, completo: true } : l));
        setEstado({ ...local, status: 'idle', linhas: aberta || parado.current
          ? [...encerradas, { id: `nota:${local.linhas.length}`, autor: 'nota', texto: NOTA_INTERROMPIDA }] : encerradas });
        if (paradoAntes && !temporario) void anexarMensagem(uid, id, { ordem, pergunta, resposta: MARCA_INTERROMPIDA, fontes: [] }).catch(() => undefined);
        if (parado.current) {
          const texto = aberta?.texto.trim();
          const mensagens = [...salvas, { ordem, pergunta, resposta: texto ? `${texto}\n\n${MARCA_INTERROMPIDA}` : MARCA_INTERROMPIDA, fontes: [] }];
          conversa.current = { ...(conversa.current ?? {}), mensagens } as Conversa;
        }
        return 'falhou';
      }
      if (retomar && err instanceof ApiError && err.status === 404) return 'sem-job';
      const falha = traduzirFalha(err);
      void haptics.error();
      setEstado(erroLinha(local, falha.mensagem, falha.tipo));
      if (falha.tipo === 'sessao') optsRef.current.aoSessaoExpirada();
      return 'falhou';
    } finally {
      if (controle.current === ctrl) {
        controle.current = null;
        parado.current = false; // a "Parar" belongs to the turn it stopped
      }
    }
    if (descartada.current) return 'falhou';
    const resposta = local.linhas.find((l): l is Extract<Linha, { autor: 'assistant' }> => l.autor === 'assistant' && l.ordem === ordem);
    if (local.status !== 'idle' || !resposta?.texto.trim()) {
      if (local.status !== 'errou') setEstado(erroLinha(local, 'A resposta chegou vazia. Tente de novo.', 'outro'));
      return 'falhou';
    }
    try {
      if (!temporario && !local.salvo) await anexarMensagem(uid, id, { ordem, pergunta, resposta: resposta.texto, fontes: resposta.fontes });
    } catch {
      // the answer is on screen; the turn stays pending and is re-sent on the next open
    }
    const mensagens = [...salvas, { ordem, pergunta, resposta: resposta.texto, fontes: resposta.fontes }];
    const agora = new Date().toISOString();
    conversa.current = {
      ...(conversa.current ?? { id, titulo: pergunta, criada_em: agora, favorita: false }),
      mensagens, pergunta: mensagens[0].pergunta, resposta: resposta.texto, atualizada_em: agora,
    } as Conversa;
    if (!temporario) void guardarConversa(uid, conversa.current);
    if (optsRef.current.pertoDoFim && !optsRef.current.pertoDoFim()) void haptics.finished();
    if (!temporario) avisarRespostaPronta(id, pergunta);
    return 'ok';
  }, [id, temporario]);

  /** A pending turn: reattach to the server's answer; with none, it may have just been saved; else re-send. */
  const retomarTurno = useCallback(async (pendente: Mensagem, uid: string) => {
    if (await responder(pendente.pergunta, pendente.ordem, uid, true) !== 'sem-job') return;
    const atual = await lerConversa(uid, id).catch(() => null);
    if (atual?.mensagens.some((m) => m.ordem === pendente.ordem && m.resposta !== null)) {
      conversa.current = atual;
      setEstado({ ...estadoVazio(), linhas: linhasSalvas(atual.mensagens), ordem: atual.mensagens.length });
      return;
    }
    await responder(pendente.pergunta, pendente.ordem, uid);
  }, [id, responder]);

  useEffect(() => {
    let ativo = true;
    parado.current = false;
    void (async () => {
      const { userId: uid } = await sessaoAtual();
      if (!ativo || descartada.current) return;
      if (!uid) {
        optsRef.current.aoSessaoExpirada();
        return;
      }
      setUserId(uid);
      const linha = temporario ? null : await lerConversa(uid, id).catch(() => null) ?? await conversaEmCache(uid, id);
      if (!ativo) return;
      conversa.current = linha;
      setCarregou(true);
      const salvas = linha?.mensagens ?? [];
      const pendente = salvas.find((m) => m.resposta === null);
      const nova = tomarPendente(id);
      esquecerPendente(id);
      if (pendente) void retomarTurno(pendente, uid);
      else if (nova && !salvas.length) void responder(nova, 0, uid);
      else setEstado({ ...estadoVazio(), linhas: linhasSalvas(salvas), ordem: salvas.length });
    })();
    return () => {
      ativo = false;
      controle.current?.abort();
    };
  }, [id, responder, retomarTurno, temporario]);

  const send = useCallback((texto: string) => {
    const pergunta = texto.trim();
    if (!pergunta || !userId || descartada.current) return;
    void haptics.send();
    if (!temporario) void aoPerguntar();
    const respondidas = (conversa.current?.mensagens ?? []).filter((m) => m.resposta !== null).length;
    const repetir = estado.status === 'errou' && estado.pergunta === pergunta;
    const ordem = repetir ? estado.ordem : respondidas;
    parado.current = false;
    const salvas = (conversa.current?.mensagens ?? []).filter((m) => m.resposta !== null && m.ordem < ordem);
    setEstado(iniciar(pergunta, ordem, linhasSalvas(salvas)));
    void responder(pergunta, ordem, userId);
  }, [userId, estado.status, estado.pergunta, estado.ordem, responder, temporario]);

  const stop = useCallback(() => {
    void haptics.press();
    parado.current = true;
    // Before the stream begins there is nothing on the server to stop (see `responder`).
    const atual = controle.current ? turno.current : null;
    if (atual) void pararChat(atual);
    controle.current?.abort();
  }, []);

  const descartar = useCallback(() => {
    if (!temporario) return;
    descartada.current = true;
    controle.current?.abort();
    conversa.current = null;
    esquecerPendente(id);
    atualizarEstado(estadoVazio());
    setUserId(null);
    setCarregou(true);
  }, [id, temporario]);

  return { ...estado, carregou, userId, send, stop, temporario, descartar };
}

