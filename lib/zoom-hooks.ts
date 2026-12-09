/**
 * The full-screen viewer's zoom (components/chat/Visualizador), as hooks. One rule, applied on
 * every move and never corrected afterwards: the sheet never leaves the room. Every gesture moves
 * the sheet by the change since its last event, from where the sheet is: a pinch scales about the
 * fingers and follows them (when a finger lands or lifts, the fingers' center jumps, so that event
 * only takes the new center in); one finger drags, with momentum; a double tap zooms in or back to
 * 100%. Held at an edge, the sheet answers as soon as the fingers turn back. The zoom bar, the keys
 * + - 0 and the web's wheel use the same zoom. Gestures run on the UI thread and nothing in React
 * touches the sheet while they run. The math is in lib/zoom.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { Platform, type LayoutChangeEvent } from 'react-native';
import { Gesture } from 'react-native-gesture-handler';
import {
  Easing, cancelAnimation, runOnUI, useAnimatedStyle, useSharedValue, withDecay, withTiming,
} from 'react-native-reanimated';

import { escalas, limite, manterFoco, pincar, preso, proximoNivel, topoDaFolha, type Eixo, type Medidas } from './zoom';

export const MAXIMO = 4;
/** The double tap's zoom (the buttons and keys climb lib/zoom's NIVEIS). */
const DUPLO = 2.5;
/** Fitting a small drawing to a big screen stops here. */
const ENCAIXE_MAXIMO = 2.5;
/** Room around the fitted sheet. */
export const MARGEM = 12;
const ASSENTAR = { duration: 240, easing: Easing.out(Easing.cubic) };
/** A pan button or arrow key moves the sheet this far (px). */
export const PASSO_DO_MOVER = 96;

export type Limites = { base: number; minimo: number; maximo: number };
/** The pinch: running or not, and its last event's scale, fingers' center (from the room's) and fingers. */
export type Pinca = { ativa: boolean; e: number; fx: number; fy: number; dedos: number };


export function useZoom() {
  const s = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  /** Where the zoom is heading: quick button presses step from it, not from the scale mid-animation. */
  const alvo = useSharedValue(1);
  /** 100% (`base`), and how far the zoom may go out and in. */
  const limites = useSharedValue<Limites>({ base: 1, minimo: 1, maximo: MAXIMO });
  /** The room between the bars, where it starts (gestures count from its center), and the sheet. */
  const area = useSharedValue<Medidas>({ largura: 0, altura: 0 });
  const topo = useSharedValue(0);
  const conteudo = useSharedValue<Medidas>({ largura: 0, altura: 0 });
  /** The sheet shows once it is fitted (0 until its first fit on each opening). */
  const visivel = useSharedValue(0);
  const pinca = useSharedValue<Pinca>({ ativa: false, e: 1, fx: 0, fy: 0, dedos: 0 });
  /** The drag's last translation: it moves the sheet by the change since then. */
  const arrasto = useSharedValue({ tx: 0, ty: 0 });

  /** The one rule: at scale `escala`, a position on an axis kept so the sheet never leaves the room. */
  const dentro = useCallback((v: number, escala: number, eixo: Eixo) => {
    'worklet';
    const m = limite(escala, conteudo.get(), area.get(), eixo);
    return preso(v, -m, m);
  }, [conteudo, area]);

  const parar = useCallback(() => {
    'worklet';
    cancelAnimation(s);
    cancelAnimation(x);
    cancelAnimation(y);
  }, [s, x, y]);

  /** Scale, position: animated, or at once. */
  const ir = useCallback((nova: number, nx: number, ny: number, animar: boolean) => {
    'worklet';
    parar();
    alvo.set(nova);
    s.set(animar ? withTiming(nova, ASSENTAR) : nova);
    x.set(animar ? withTiming(nx, ASSENTAR) : nx);
    y.set(animar ? withTiming(ny, ASSENTAR) : ny);
  }, [parar, alvo, s, x, y]);

  /** Zoom to `pedida` (within the limits), the point (cx, cy) from the room's center staying put. */
  const zoomPara = useCallback((pedida: number, cx: number, cy: number, animar = true) => {
    'worklet';
    const { minimo, maximo } = limites.get();
    const nova = preso(pedida, minimo, maximo);
    const k = nova / s.get();
    ir(nova, dentro(manterFoco(cx, x.get(), k), nova, 'largura'), dentro(manterFoco(cy, y.get(), k), nova, 'altura'), animar);
  }, [limites, s, x, y, dentro, ir]);

  /** The opening's view: 100%, centered across, a tall sheet at its top. */
  const restaurar = useCallback((animar = true) => {
    'worklet';
    const { base } = limites.get();
    ir(base, 0, topoDaFolha(base, conteudo.get(), area.get()), animar);
  }, [limites, conteudo, area, ir]);

  /**
   * A size from onLayout, on the UI thread (a value written from JS reached it a moment later, and
   * the fit read zeros on Android). A real change of size fits the sheet again; never mid-pinch.
   */
  const medir = useCallback((qual: 'area' | 'conteudo', largura: number, altura: number, inicio: number) => {
    'worklet';
    const antes = qual === 'area' ? area.get() : conteudo.get();
    if (Math.abs(antes.largura - largura) < 1 && Math.abs(antes.altura - altura) < 1) return;
    if (qual === 'area') {
      area.set({ largura, altura });
      topo.set(inicio);
    } else {
      conteudo.set({ largura, altura });
    }
    const [a, c] = [area.get(), conteudo.get()];
    if (!a.largura || !c.largura || pinca.get().ativa) return;
    limites.set(escalas(c, a, MARGEM, ENCAIXE_MAXIMO, MAXIMO));
    restaurar(false);
    visivel.set(1);
  }, [area, topo, conteudo, pinca, limites, restaurar, visivel]);

  const gesto = useMemo(() => {
    const doCentro = (fx: number, fy: number) => {
      'worklet';
      const a = area.get();
      return [fx - a.largura / 2, fy - topo.get() - a.altura / 2];
    };
    const pinchar = Gesture.Pinch()
      .onStart((e) => {
        parar();
        const [fx, fy] = doCentro(e.focalX, e.focalY);
        pinca.set({ ativa: true, e: e.scale || 1, fx, fy, dedos: e.numberOfPointers });
      })
      .onUpdate((e) => {
        const p = pinca.get();
        if (!p.ativa || !e.scale) return;
        const [fx, fy] = doCentro(e.focalX, e.focalY);
        pinca.set({ ativa: true, e: e.scale, fx, fy, dedos: e.numberOfPointers });
        // A finger landed or lifted (the pinch goes on until the last one lifts): the fingers'
        // center jumped with it, and the sheet must not.
        if (e.numberOfPointers !== p.dedos) return;
        const { minimo, maximo } = limites.get();
        const v = pincar({ s: s.get(), x: x.get(), y: y.get() }, e.scale / p.e, { x: p.fx, y: p.fy }, { x: fx, y: fy },
          minimo, maximo, conteudo.get(), area.get());
        s.set(v.s);
        x.set(v.x);
        y.set(v.y);
      })
      .onFinalize(() => {
        const p = pinca.get();
        if (!p.ativa) return;
        pinca.set({ ...p, ativa: false });
        alvo.set(s.get());
      });
    const arrastar = Gesture.Pan().maxPointers(1)
      .onStart((e) => {
        cancelAnimation(x);
        cancelAnimation(y);
        arrasto.set({ tx: e.translationX, ty: e.translationY });
      })
      .onUpdate((e) => {
        const d = arrasto.get();
        arrasto.set({ tx: e.translationX, ty: e.translationY });
        if (pinca.get().ativa) return; // two fingers: the pinch moves the sheet
        const escala = s.get();
        x.set(dentro(x.get() + e.translationX - d.tx, escala, 'largura'));
        y.set(dentro(y.get() + e.translationY - d.ty, escala, 'altura'));
      })
      .onEnd((e, limpo) => {
        if (!limpo || pinca.get().ativa) return;
        const escala = s.get();
        const [mx, my] = [limite(escala, conteudo.get(), area.get(), 'largura'), limite(escala, conteudo.get(), area.get(), 'altura')];
        x.set(withDecay({ velocity: e.velocityX, clamp: [-mx, mx] }));
        y.set(withDecay({ velocity: e.velocityY, clamp: [-my, my] }));
      });
    const toqueDuplo = Gesture.Tap().numberOfTaps(2).maxDelay(260).onEnd((e, limpo) => {
      if (!limpo) return;
      const { base } = limites.get();
      if (alvo.get() > base * 1.05) {
        restaurar();
      } else {
        const [cx, cy] = doCentro(e.x, e.y);
        zoomPara(base * DUPLO, cx, cy);
      }
    });
    return Gesture.Simultaneous(pinchar, arrastar, toqueDuplo);
  }, [area, topo, conteudo, s, x, y, alvo, limites, pinca, arrasto, dentro, parar, zoomPara, restaurar]);

  const movimento = useAnimatedStyle(() => ({
    opacity: visivel.get(),
    transform: [{ translateX: x.get() }, { translateY: y.get() }, { scale: s.get() }],
  }));
  /** The screen less the bars is the room. */
  const medirArea = useCallback((e: LayoutChangeEvent, acima: number, abaixo: number) => {
    const { width, height } = e.nativeEvent.layout;
    runOnUI(medir)('area', width, Math.max(1, height - acima - abaixo), acima);
  }, [medir]);
  const medirConteudo = useCallback((e: LayoutChangeEvent) => {
    runOnUI(medir)('conteudo', e.nativeEvent.layout.width, e.nativeEvent.layout.height, 0);
  }, [medir]);
  /** Closed, the sheet leaves: the next opening measures and fits it again. */
  const esquecer = useCallback(() => {
    runOnUI(() => {
      'worklet';
      conteudo.set({ largura: 0, altura: 0 });
      visivel.set(0);
    })();
  }, [conteudo, visivel]);
  /** A zoom button or key: the next step up or down about the center; 100% is the opening's view. */
  const passo = useCallback((direcao: 1 | -1) => {
    runOnUI((d: 1 | -1) => {
      'worklet';
      const { base, minimo, maximo } = limites.get();
      const nova = proximoNivel(alvo.get(), base, minimo, maximo, d);
      if (Math.abs(nova - base) < base * 0.001) restaurar();
      else zoomPara(nova, 0, 0);
    })(direcao);
  }, [limites, alvo, zoomPara, restaurar]);
  const voltar = useCallback(() => {
    runOnUI(() => {
      'worklet';
      restaurar();
    })();
  }, [restaurar]);
  /** The wheel: zoom by a factor about (cx, cy) from the room's center, or move the sheet. */
  const zoomPorFator = useCallback((fator: number, cx: number, cy: number) => {
    runOnUI((f: number, px: number, py: number) => {
      'worklet';
      zoomPara(s.get() * f, px, py, false);
    })(fator, cx, cy);
  }, [zoomPara, s]);
  const mover = useCallback((dx: number, dy: number) => {
    runOnUI((ax: number, ay: number) => {
      'worklet';
      parar();
      x.set(dentro(x.get() + ax, s.get(), 'largura'));
      y.set(dentro(y.get() + ay, s.get(), 'altura'));
    })(dx, dy);
  }, [parar, dentro, s, x, y]);
  return { gesto, movimento, s, limites, pinca, zoomPorFator, mover, passo, voltar, medirArea, medirConteudo, esquecer };
}

/**
 * Web: the wheel (pinch on a trackpad, Ctrl + wheel: zoom about the cursor; alone: pan) and the keys
 * + - 0. `acima`/`abaixo`: the bars, so the cursor counts from the room's center.
 */
export function useRodaEteclas(no: HTMLElement | null, zoom: ReturnType<typeof useZoom>, acima: number, abaixo: number) {
  const { zoomPorFator, mover, passo, voltar } = zoom;
  useEffect(() => {
    if (Platform.OS !== 'web' || !no) return;
    const roda = (e: WheelEvent) => {
      e.preventDefault();
      const r = no.getBoundingClientRect();
      const unidade = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? r.height : 1;
      if (e.ctrlKey || e.metaKey) {
        // A trackpad pinch sends small steps; a mouse wheel's notch (~100) stops at ~1.65x.
        const fator = Math.exp(-preso(e.deltaY * unidade, -50, 50) * 0.01);
        const meio = acima + (r.height - acima - abaixo) / 2;
        zoomPorFator(fator, e.clientX - r.left - r.width / 2, e.clientY - r.top - meio);
      } else {
        mover(-e.deltaX * unidade, -e.deltaY * unidade);
      }
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === '+' || e.key === '=') passo(1);
      else if (e.key === '-' || e.key === '_') passo(-1);
      else if (e.key === '0') voltar();
      else if (e.key.startsWith('Arrow')) mover(e.key === 'ArrowLeft' ? PASSO_DO_MOVER : e.key === 'ArrowRight' ? -PASSO_DO_MOVER : 0,
        e.key === 'ArrowUp' ? PASSO_DO_MOVER : e.key === 'ArrowDown' ? -PASSO_DO_MOVER : 0);
      else return;
      e.preventDefault();
    };
    no.addEventListener('wheel', roda, { passive: false });
    document.addEventListener('keydown', tecla);
    return () => {
      no.removeEventListener('wheel', roda);
      document.removeEventListener('keydown', tecla);
    };
  }, [no, zoomPorFator, mover, passo, voltar, acima, abaixo]);
}

