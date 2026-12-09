/**
 * The chat list's scrolling (app/(main)/chat/[id]). Each turn is a group and the last one is at
 * least as tall as the room, so the end of the list is the last question at the top with room
 * below it. A question just sent scrolls up there and its answer is written into that room. The
 * list follows the end only while a conversation opens and once the user has scrolled down to it
 * (or tapped the arrow that shows while there is more below).
 */
import { useEffect, useRef, useState } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollView, LayoutChangeEvent } from 'react-native';

/** Closer to the end than this, the list is at its end (it follows it from there). */
const PERTO = 80;
/** Further from the end than this, the arrow to the end shows. */
const LONGE = 240;
/** Our own animated scroll is over by then: until then its scroll events are not the user's. */
const ROLAGEM_MS = 700;
/** For this long after a send, the last turn's next layout scrolls its question up (the same turn: a retry)... */
const MESMO_TURNO_MS = 600;
/** ...and a new turn's first layout, for this long. */
const FIXAR_MS = 4000;

/** `topo`: the list's top padding, where a question sent scrolls up to. */
export function useScrollDoChat(topo: number) {
  const lista = useRef<ScrollView>(null);
  // `seguindo`: the list keeps to its end. `auto`: our own animated scroll is under way. `fixar`: a
  // question was just sent (`antes`: the key of the turn that was last then), until its turn scrolls up.
  const rolagem = useRef({
    seguindo: true, y: 0, conteudo: 0, janela: 0, auto: false, fixar: null as { antes: string; mesmo: boolean } | null,
  });
  const relogios = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => relogios.current.forEach(clearTimeout), []);
  const depois = (ms: number, fazer: () => void) => {
    relogios.current.push(setTimeout(fazer, ms));
  };
  const [janela, setJanela] = useState(0);
  const [longe, setLonge] = useState(false);

  /**
   * How far the end is; the arrow shows when it is far. Not while the list moves by itself: a
   * question going up to the top (its turn first grows the room below) or the arrow's own scroll.
   */
  const medirDistancia = () => {
    const r = rolagem.current;
    const distancia = r.conteudo - r.y - r.janela;
    setLonge(r.janela > 0 && !r.auto && !r.fixar && distancia > LONGE);
    return distancia;
  };
  /** Our own animated scroll: its scroll events do not change whether the list follows the end. */
  const rolarSozinho = (rolar: () => void) => {
    rolagem.current.auto = true;
    depois(ROLAGEM_MS, () => {
      rolagem.current.auto = false;
      medirDistancia();
    });
    rolar();
  };
  // Now and again next frame: the new size reaches JS before the native content grows, so the first
  // scroll can stop short (streamed text, tool tags) and only the second one lands on the real end.
  const irAoFim = () => {
    lista.current?.scrollToEnd({ animated: false });
    requestAnimationFrame(() => lista.current?.scrollToEnd({ animated: false }));
  };

  return {
    lista, janela, longe,
    /** The end of the answer is on screen (no "finished" buzz then). */
    pertoDoFim: () => rolagem.current.conteudo - rolagem.current.y - rolagem.current.janela < PERTO,
    /** A question that is live from the start stays at the top like one sent here. */
    deixarDeSeguir: () => {
      rolagem.current.seguindo = false;
    },
    /** A question was sent: its turn scrolls up under the chrome when it lays out. */
    aoEnviar: (ultimoTurno: string) => {
      const r = rolagem.current;
      const fixar = { antes: ultimoTurno, mesmo: true };
      r.seguindo = false;
      r.fixar = fixar;
      setLonge(false);
      depois(MESMO_TURNO_MS, () => {
        fixar.mesmo = false;
      });
      depois(FIXAR_MS, () => {
        if (rolagem.current.fixar !== fixar) return;
        rolagem.current.fixar = null;
        medirDistancia();
      });
    },
    /** The last turn laid out: a question just sent scrolls up under the chrome (that is the end now). */
    aoMedirTurno: (chave: string, y: number) => {
      const r = rolagem.current;
      if (!r.fixar || (chave === r.fixar.antes && !r.fixar.mesmo)) return;
      r.fixar = null;
      rolarSozinho(() => requestAnimationFrame(() => lista.current?.scrollTo({ y: Math.max(0, y - topo), animated: true })));
    },
    aoTocarFim: () => {
      rolagem.current.seguindo = true;
      rolarSozinho(() => lista.current?.scrollToEnd({ animated: true }));
    },
    /** What the ScrollView needs to report. */
    propsDaLista: {
      ref: lista,
      scrollEventThrottle: 32,
      onLayout: (e: LayoutChangeEvent) => {
        rolagem.current.janela = e.nativeEvent.layout.height;
        setJanela(e.nativeEvent.layout.height);
      },
      onScrollBeginDrag: () => {
        rolagem.current.auto = false;
      },
      onScroll: ({ nativeEvent: n }: NativeSyntheticEvent<NativeScrollEvent>) => {
        const r = rolagem.current;
        const perto = n.contentSize.height - n.contentOffset.y - n.layoutMeasurement.height < PERTO;
        // Follow the end again once the user is back at it; stop when they scroll up.
        if (!r.auto) r.seguindo = perto || (r.seguindo && n.contentOffset.y >= r.y - 1);
        r.y = n.contentOffset.y;
        r.conteudo = n.contentSize.height;
        r.janela = n.layoutMeasurement.height;
        medirDistancia();
      },
      onContentSizeChange: (_w: number, h: number) => {
        rolagem.current.conteudo = h;
        if (rolagem.current.seguindo) irAoFim();
        medirDistancia();
      },
    },
  };
}
