/**
 * Keyboard focus for a layer on the web: into it when it opens, back to what opened it when it
 * closes, and out of the tab order (and the accessibility tree) while it is closed. Native screen
 * readers are told through `accessibilityElementsHidden` on the layer itself.
 */
import { useEffect, type RefObject } from 'react';
import { Platform, type View } from 'react-native';

const FOCAVEL = 'a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

const comoNo = (ref: RefObject<View | null>) => ref.current as unknown as HTMLElement | null;

/** While `ativo`, focus is inside `raiz` (its first control); on close it returns to where it was. */
export function useFocoNaCamada(ativo: boolean, raiz: RefObject<View | null>): void {
  useEffect(() => {
    if (Platform.OS !== 'web' || !ativo) return;
    const anterior = document.activeElement as HTMLElement | null;
    const no = comoNo(raiz);
    if (no && !no.contains(anterior)) {
      const alvo = no.querySelector<HTMLElement>(FOCAVEL);
      if (alvo) alvo.focus({ preventScroll: true });
      else {
        no.tabIndex = -1;
        no.focus({ preventScroll: true });
      }
    }
    return () => {
      if (anterior?.isConnected) anterior.focus({ preventScroll: true });
    };
  }, [ativo, raiz]);
}

/** Web: a closed layer is `inert` (no focus, no clicks, hidden from screen readers). */
export function useInerte(inerte: boolean, raiz: RefObject<View | null>): void {
  useEffect(() => {
    if (Platform.OS === 'web') comoNo(raiz)?.toggleAttribute('inert', inerte);
  }, [inerte, raiz]);
}
