/**
 * What the native answer WebView needs to render formulas with no network: KaTeX's stylesheet with
 * its fonts inlined (generated at postinstall by scripts/katex.mjs) and the manual's own faces
 * (read from the app bundle). Only the faces an answer uses are included.
 */
import { KATEX_FACES, KATEX_REGRAS } from './katex-css.generated';

/** The faces the base `.katex` rule always uses. */
const SEMPRE = new Set(['KaTeX_Main', 'KaTeX_Math']);

/** KaTeX's CSS for this answer's HTML: its rules and the fonts its classes call for. */
export function cssDoKatex(html: string): string {
  const faces = KATEX_FACES.filter((f) => SEMPRE.has(f.familia) || f.classes.some((c) => html.includes(c)));
  return KATEX_REGRAS + faces.map((f) => f.css).join('');
}

export type FaceDoApp = 'corpo' | 'negrito' | 'titulo' | 'mono';

/** The app faces an answer's HTML uses (body text always). */
export function facesUsadas(html: string): FaceDoApp[] {
  const usadas: FaceDoApp[] = ['corpo'];
  if (/<(strong|b|h[1-6]|th)[\s>]/.test(html)) usadas.push('negrito');
  if (/<(h[1-6]|th)[\s>]/.test(html)) usadas.push('titulo');
  if (/<(code|pre)[\s>]/.test(html)) usadas.push('mono');
  return usadas;
}

const REGRAS_DAS_FACES: Record<FaceDoApp, { familia: string; peso: number }> = {
  corpo: { familia: 'M PLUS 1p', peso: 400 },
  negrito: { familia: 'M PLUS 1p', peso: 700 },
  titulo: { familia: 'Changa', peso: 500 },
  mono: { familia: 'Roboto Mono', peso: 400 },
};

/** `@font-face` rules for the given faces, from their base64 data (`dados`). */
export function cssDasFontes(faces: FaceDoApp[], dados: Record<FaceDoApp, string>): string {
  return faces.filter((f) => dados[f]).map((f) => {
    const { familia, peso } = REGRAS_DAS_FACES[f];
    return `@font-face{font-family:'${familia}';font-weight:${peso};font-display:block;src:url(data:font/ttf;base64,${dados[f]}) format("truetype")}`;
  }).join('');
}
