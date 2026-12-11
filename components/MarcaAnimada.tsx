/**
 * The animated USPapo mark (lib/logo.ts), drawn on the UI thread: the blades going around their
 * loop (`fase`), settled into the logo (`repouso`) or collapsed into the answer's cursor
 * (`colapso`). Its color goes from the brand orange to `cor` with `tom`. The turn's progress line
 * (chat/Andamento) and the opening screen (Abertura) drive it.
 */
import React, { useState } from 'react';
import Animated, { interpolateColor, useAnimatedProps, useDerivedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { CAIXA, quadro, type Retangulo } from '../lib/logo';
import { paleta } from '../theme';

const Caminho = Animated.createAnimatedComponent(Path);

export type PoseDaMarca = { fase: SharedValue<number>; repouso: SharedValue<number>; colapso: SharedValue<number> };

/** Width of the mark's box (every pose fits) at a given height. */
export const larguraDaMarca = (altura: number) => Math.ceil((CAIXA.largura * altura) / CAIXA.altura);

export function MarcaAnimada({ altura, pose, cursor, tom, cor = paleta.laranja }: {
  altura: number; pose: PoseDaMarca; cursor: Retangulo; tom?: SharedValue<number>; cor?: string;
}) {
  const { fase, repouso, colapso } = pose;
  const d = useDerivedValue(() => quadro(fase.value, repouso.value, colapso.value, cursor), [cursor]);
  // The fill follows `color` (currentColor): react-native-svg's web shapes drop an animated `fill` string.
  const props = useAnimatedProps(() => ({
    d: d.value,
    color: tom ? interpolateColor(tom.value, [0, 1], [paleta.laranja, cor]) : cor,
  }), [cor, tom]);
  const [inicial] = useState(() => quadro(fase.get(), repouso.get(), colapso.get(), cursor));
  const largura = larguraDaMarca(altura);
  return (
    <Svg width={largura} height={altura} viewBox={`${CAIXA.x} ${CAIXA.y} ${(largura * CAIXA.altura) / altura} ${CAIXA.altura}`} aria-hidden>
      <Caminho d={inicial} animatedProps={props} fill="currentColor" />
    </Svg>
  );
}
