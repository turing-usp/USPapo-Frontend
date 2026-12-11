/**
 * The opening screen: the native splash's mark (same size, place and system colors) that starts
 * turning as soon as it takes over, while fonts and session load. It turns for at least two steps,
 * so the opening always shows the tower turning; once the app is ready (`pronta`) it settles into
 * the logo and fades over the first screen, then `aoSair`. Reduced motion: the still logo, then the
 * fade. It needs no theme: it is up before the fonts and the theme provider.
 */
import React, { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View, useColorScheme } from 'react-native';
import Animated, {
  Easing, useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withDelay, withTiming,
} from 'react-native-reanimated';

import { MarcaAnimada } from './MarcaAnimada';
import { CAIXA } from '../lib/logo';
import { paleta } from '../theme';

/**
 * Side of the square splash image in dp (app.json imageWidth: expo-splash-screen fits the image in a
 * square of that side), drawn by scripts/icones.mjs with the box of every pose centered: the height
 * of that box here.
 */
export const LADO_DA_ABERTURA = 120;
/** The native splash's fade as it hands over (app/_layout.tsx): the loop starts once it is gone. */
export const SAIDA_DA_SPLASH_MS = 200;
/** One step of the loop: slower than the chat's, at this size. */
const PASSO_MS = 520;
/** The least the loop runs before settling: two steps, the blades half way round. */
const MINIMO_MS = 2 * PASSO_MS;
const REPOUSO_MS = 480;
const SAIDA_MS = 220;
const SEM_CURSOR = { x: 0, y: 0, largura: 1, altura: 1 };
/** Where the mark's box starts in the square, as in the splash image. */
const RECUO = (LADO_DA_ABERTURA * (CAIXA.altura - CAIXA.largura)) / 2 / CAIXA.altura;

export default function Abertura({ pronta, aoAparecer, aoSair }: { pronta: boolean; aoAparecer?: () => void; aoSair: () => void }) {
  // The native splash follows the system's appearance, not the app's: so does this screen.
  const escuro = useColorScheme() === 'dark';
  const parado = useReducedMotion();
  const [apareceu, setApareceu] = useState(false);
  const [girou, setGirou] = useState(parado);
  const fase = useSharedValue(0);
  const repouso = useSharedValue(0);
  const colapso = useSharedValue(0);
  const opacidade = useSharedValue(1);
  const relogio = useFrameCallback(({ timeSincePreviousFrame }) => {
    fase.value += Math.min(timeSincePreviousFrame ?? 16, 50) / PASSO_MS;
  }, false);
  const sair = useEffectEvent(() => aoSair());
  const aparecer = useEffectEvent(() => aoAparecer?.());

  useEffect(() => {
    if (!apareceu) return;
    aparecer();
    if (parado) return;
    const inicio = setTimeout(() => relogio.setActive(true), SAIDA_DA_SPLASH_MS);
    const minimo = setTimeout(() => setGirou(true), SAIDA_DA_SPLASH_MS + MINIMO_MS);
    return () => {
      clearTimeout(inicio);
      clearTimeout(minimo);
    };
  }, [apareceu, parado, relogio]);

  const saindo = pronta && girou;
  useEffect(() => {
    if (!saindo) return;
    // Settles from wherever the loop is (it keeps moving under the blend), then fades.
    const andando = fase.get() > 0;
    const espera = andando ? REPOUSO_MS : 0;
    repouso.set(withTiming(1, { duration: espera, easing: Easing.inOut(Easing.cubic) }));
    opacidade.set(withDelay(espera, withTiming(0, { duration: SAIDA_MS, easing: Easing.in(Easing.quad) })));
    const parar = setTimeout(() => relogio.setActive(false), espera);
    const fim = setTimeout(sair, espera + SAIDA_MS);
    return () => {
      clearTimeout(parar);
      clearTimeout(fim);
    };
  }, [saindo, fase, repouso, opacidade, relogio]);

  const estilo = useAnimatedStyle(() => ({ opacity: opacidade.value }));
  return (
    <Animated.View testID="abertura" pointerEvents={saindo ? 'none' : 'auto'} accessibilityLabel="Abrindo o USPapo"
      onLayout={() => setApareceu(true)}
      style={[StyleSheet.absoluteFill, styles.centro, { backgroundColor: escuro ? paleta.grafite : paleta.claro }, estilo]}>
      <View style={styles.quadrado}>
        <View style={styles.marca}>
          <MarcaAnimada altura={LADO_DA_ABERTURA} pose={{ fase, repouso, colapso }} cursor={SEM_CURSOR} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  centro: { zIndex: 100, alignItems: 'center', justifyContent: 'center' },
  quadrado: { width: LADO_DA_ABERTURA, height: LADO_DA_ABERTURA },
  marca: { position: 'absolute', left: RECUO, top: 0 },
});
