// Draws every USPapo icon and brand file from the mark's one path: the app icon (white mark on the
// palette orange), its monochrome versions, the Android adaptive layers, the iOS dark and tinted
// appearances and the web icons. Run after changing the mark or its colors: `npm run icones`
// (needs ImageMagick 7 with librsvg on the PATH: `magick`). The splash and notification icons are
// not drawn here: the splash shows the orange mark on the canvas and the notification is a silhouette.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The mark (LogoUSPapo in components/icons.tsx, lib/logo.ts): two stroked pages, in this box (strokes included).
const CAMINHO = 'm 228.1516,306.48441 h -39.14196 m 39.1358,-77.8353 h -39.1358 m 39.12939,-77.92258 H 189.00964 M 227.99942,94.767333 143.79671,46.152882 V 374.86912 l 141.78215,81.85796 V 404.10032 M 228.13173,55.371627 368.70639,137.28661 367.44383,451.80426 228.15668,370.63953 Z';
const CAIXA = { x: 131.297, y: 24.502, largura: 249.939, altura: 453.875 };

// theme/paleta.ts; black only where a monochrome version needs it.
const LARANJA = '#f1863d';
const BRANCO = '#ffffff';
const PRETO = '#000000';

/** Height of the mark as a fraction of the square: full-bleed icons, Android's 66 dp safe zone, small favicons. */
const ALTURA = { icone: 0.64, adaptativo: 0.53, favicon: 0.8 };

/** A square SVG of `lado` px: an optional background (rounded by `raio`, a fraction of the side) and the mark centered. */
function desenho({ lado, fundo, traco, altura, raio = 0 }) {
  const k = (altura * lado) / CAIXA.altura;
  const x = (lado - CAIXA.largura * k) / 2 - CAIXA.x * k;
  const y = (lado - CAIXA.altura * k) / 2 - CAIXA.y * k;
  const r = +(raio * lado).toFixed(2);
  const placa = fundo ? `<rect width="${lado}" height="${lado}"${r ? ` rx="${r}"` : ''} fill="${fundo}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}"><title>USPapo</title>${placa}<path transform="matrix(${+k.toFixed(6)} 0 0 ${+k.toFixed(6)} ${+x.toFixed(3)} ${+y.toFixed(3)})" fill="none" stroke="${traco}" stroke-width="25" d="${CAMINHO}"/></svg>\n`;
}

/** The mark alone, cropped to its box: for documents, slides and the site. */
function marca(traco) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${CAIXA.x} ${CAIXA.y} ${CAIXA.largura} ${CAIXA.altura}"><title>USPapo</title><path fill="none" stroke="${traco}" stroke-width="25" d="${CAMINHO}"/></svg>\n`;
}

function png(svg, destino) {
  execFileSync('magick', ['-background', 'none', 'svg:-', `png32:${destino}`], { input: svg });
}

mkdirSync('assets/marca', { recursive: true });

// Brand files (SVG): the colored icon, then the monochrome versions.
const marcaDe = {
  'uspapo-icone.svg': desenho({ lado: 1024, fundo: LARANJA, traco: BRANCO, altura: ALTURA.icone }),
  'uspapo-icone-mono-preto.svg': desenho({ lado: 1024, fundo: PRETO, traco: BRANCO, altura: ALTURA.icone }),
  'uspapo-icone-mono-branco.svg': desenho({ lado: 1024, fundo: BRANCO, traco: PRETO, altura: ALTURA.icone }),
  'uspapo-marca-laranja.svg': marca(LARANJA),
  'uspapo-marca-branca.svg': marca(BRANCO),
  'uspapo-marca-preta.svg': marca(PRETO),
};
for (const [nome, svg] of Object.entries(marcaDe)) writeFileSync(`assets/marca/${nome}`, svg);

// App icons. iOS draws the dark appearance's background itself and tints a grayscale image.
png(marcaDe['uspapo-icone.svg'], 'assets/images/icon.png');
png(desenho({ lado: 1024, traco: LARANJA, altura: ALTURA.icone }), 'assets/images/ios-icon-dark.png');
png(desenho({ lado: 1024, fundo: PRETO, traco: BRANCO, altura: ALTURA.icone }), 'assets/images/ios-icon-tinted.png');
// Android adaptive icon: the orange is app.json's backgroundColor; themed icons tint the monochrome layer.
png(desenho({ lado: 1024, traco: BRANCO, altura: ALTURA.adaptativo }), 'assets/images/android-icon-foreground.png');
png(desenho({ lado: 1024, traco: BRANCO, altura: ALTURA.adaptativo }), 'assets/images/android-icon-monochrome.png');

// Web: home-screen icons are full bleed (the 512 one is also maskable); tab icons are a rounded tile.
for (const lado of [180, 192, 512]) {
  const destino = lado === 180 ? 'public/apple-touch-icon.png' : `public/icon-${lado}.png`;
  png(desenho({ lado, fundo: LARANJA, traco: BRANCO, altura: ALTURA.icone }), destino);
}
const aba = (lado) => desenho({ lado, fundo: LARANJA, traco: BRANCO, altura: ALTURA.favicon, raio: 0.18 });
writeFileSync('public/favicon.svg', aba(64));
png(aba(48), 'assets/images/favicon.png');
const tamanhos = [16, 32, 48].map((lado) => {
  const destino = join(tmpdir(), `uspapo-favicon-${lado}.png`);
  png(aba(lado), destino);
  return destino;
});
execFileSync('magick', [...tamanhos, 'public/favicon.ico']);
console.log('Ícones gerados: assets/marca/, assets/images/, public/');
