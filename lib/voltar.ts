/**
 * What closes a layer: Escape on the web, Back on Android. Every open layer (drawer, menu, viewer,
 * announcement) registers while it is open, and the key closes only the one opened last, so a menu
 * inside the drawer closes before the drawer does. One listener serves them all.
 */
import { useEffect, useRef } from 'react';
import { BackHandler, Platform } from 'react-native';

const abertas: (() => void)[] = [];
let escuta: (() => void) | null = null;

function fecharAUltima(): boolean {
  const ultima = abertas.at(-1);
  ultima?.();
  return !!ultima;
}

function atualizarEscuta(): void {
  if (!abertas.length) {
    escuta?.();
    escuta = null;
    return;
  }
  if (escuta) return;
  if (Platform.OS === 'web') {
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !fecharAUltima()) return;
      e.stopPropagation();
    };
    window.addEventListener('keydown', tecla);
    escuta = () => window.removeEventListener('keydown', tecla);
  } else {
    const sub = BackHandler.addEventListener('hardwareBackPress', fecharAUltima);
    escuta = () => sub.remove();
  }
}

/** While `ativo`, Escape (web) and Back (Android) call `fechar`, if no layer opened later is on top. */
export function useFecharComVoltar(ativo: boolean, fechar: () => void): void {
  const atual = useRef(fechar);
  useEffect(() => {
    atual.current = fechar;
  });
  useEffect(() => {
    if (!ativo) return;
    const entrada = () => atual.current();
    abertas.push(entrada);
    atualizarEscuta();
    return () => {
      abertas.splice(abertas.indexOf(entrada), 1);
      atualizarEscuta();
    };
  }, [ativo]);
}
