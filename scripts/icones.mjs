// Draws every USPapo icon and brand file from the mark's one path: the app icon (white mark on the
// palette orange), its monochrome versions, the Android adaptive layers, the iOS dark and tinted
// appearances, the web icons, the splash image and the notification icon. Run after changing the
// mark or its colors: `npm run icones` (needs ImageMagick 7 with librsvg on the PATH: `magick`).
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// The still mark (lib/logo.ts MARCA, in modules; tests/logo.test.ts keeps this copy equal to it), its
// box, and the box of every animated pose (lib/logo.ts CAIXA), centered in the square splash image.
const CAMINHO = 'M-2.6 -1.5L-4.52 -2.61C-4.89 -2.83 -5.2 -2.65 -5.2 -2.22L-5.2 -2L-2.6 -0.5ZM0 13L-5.2 10L-5.2 11L0 14ZM0 13L-0.87 12.5L-0.87 13.5L0 14ZM-4.33 -2.5L-4.52 -2.61C-4.89 -2.83 -5.2 -2.65 -5.2 -2.22L-5.2 11L-4.33 11.5ZM-2.6 1.5L-3.46 1L-3.46 2L-2.6 2.5ZM-2.6 4.5L-3.46 4L-3.46 5L-2.6 5.5ZM-2.6 7.5L-3.46 7L-3.46 8L-2.6 8.5ZM3.46 0L-1.73 -3L-1.73 -2L3.46 1ZM3.46 13L-1.73 10L-1.73 11L2.79 13.61C3.16 13.83 3.46 13.65 3.46 13.22ZM3.46 0L2.6 -0.5L2.6 13.5L2.79 13.61C3.16 13.83 3.46 13.65 3.46 13.22ZM-0.87 -2.5L-1.73 -3L-1.73 11L-0.87 11.5Z';
const CAIXA = { x: -5.1962, y: -3.0000, largura: 8.6603, altura: 17.0000 };
const CAIXA_ANIMADA = { x: -5.3, y: -4.7821, largura: 8.77, altura: 20.5641 };
/**
 * Side of the square splash image in dp (app.json imageWidth: expo-splash-screen fits the image in a
 * square of that side) = the height of the animated box in components/Abertura.tsx, drawn over it.
 */
const LADO_DA_ABERTURA = 120;

// theme/paleta.ts; black only where a monochrome version needs it.
const LARANJA = '#f1863d';
const BRANCO = '#ffffff';
const PRETO = '#000000';

/** Height of the mark as a fraction of the square: full-bleed icons, Android's 66 dp safe zone, small favicons. */
const ALTURA = { icone: 0.64, adaptativo: 0.53, favicon: 0.84, notificacao: 0.84 };

/** A square SVG of `lado` px: an optional background (rounded by `raio`, a fraction of the side) and the mark centered. */
function desenho({ lado, fundo, cor, altura, raio = 0 }) {
  const k = (altura * lado) / CAIXA.altura;
  const x = (lado - CAIXA.largura * k) / 2 - CAIXA.x * k;
  const y = (lado - CAIXA.altura * k) / 2 - CAIXA.y * k;
  const r = +(raio * lado).toFixed(2);
  const placa = fundo ? `<rect width="${lado}" height="${lado}"${r ? ` rx="${r}"` : ''} fill="${fundo}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}"><title>USPapo</title>${placa}<path transform="matrix(${+k.toFixed(6)} 0 0 ${+k.toFixed(6)} ${+x.toFixed(3)} ${+y.toFixed(3)})" fill="${cor}" d="${CAMINHO}"/></svg>\n`;
}

/** The mark alone in `caixa` (its own box by default): for documents, slides, the site and the splash. */
function marca(cor, caixa = CAIXA, tamanho = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg"${tamanho} viewBox="${caixa.x} ${caixa.y} ${caixa.largura} ${caixa.altura}"><title>USPapo</title><path fill="${cor}" d="${CAMINHO}"/></svg>\n`;
}

function png(svg, destino) {
  execFileSync('magick', ['-background', 'none', 'svg:-', `png32:${destino}`], { input: svg });
}

mkdirSync('assets/marca', { recursive: true });

// Brand files (SVG): the colored icon, then the monochrome versions.
const marcaDe = {
  'uspapo-icone.svg': desenho({ lado: 1024, fundo: LARANJA, cor: BRANCO, altura: ALTURA.icone }),
  'uspapo-icone-mono-preto.svg': desenho({ lado: 1024, fundo: PRETO, cor: BRANCO, altura: ALTURA.icone }),
  'uspapo-icone-mono-branco.svg': desenho({ lado: 1024, fundo: BRANCO, cor: PRETO, altura: ALTURA.icone }),
  'uspapo-marca-laranja.svg': marca(LARANJA),
  'uspapo-marca-branca.svg': marca(BRANCO),
  'uspapo-marca-preta.svg': marca(PRETO),
};
for (const [nome, svg] of Object.entries(marcaDe)) writeFileSync(`assets/marca/${nome}`, svg);

// App icons. iOS draws the dark appearance's background itself and tints a grayscale image.
png(marcaDe['uspapo-icone.svg'], 'assets/images/icon.png');
png(desenho({ lado: 1024, cor: LARANJA, altura: ALTURA.icone }), 'assets/images/ios-icon-dark.png');
png(desenho({ lado: 1024, fundo: PRETO, cor: BRANCO, altura: ALTURA.icone }), 'assets/images/ios-icon-tinted.png');
// Android adaptive icon: the orange is app.json's backgroundColor; themed icons tint the monochrome layer.
png(desenho({ lado: 1024, cor: BRANCO, altura: ALTURA.adaptativo }), 'assets/images/android-icon-foreground.png');
png(desenho({ lado: 1024, cor: BRANCO, altura: ALTURA.adaptativo }), 'assets/images/android-icon-monochrome.png');

// Web: home-screen icons are full bleed (the 512 one is also maskable); tab icons are a rounded tile.
for (const lado of [180, 192, 512]) {
  const destino = lado === 180 ? 'public/apple-touch-icon.png' : `public/icon-${lado}.png`;
  png(desenho({ lado, fundo: LARANJA, cor: BRANCO, altura: ALTURA.icone }), destino);
}
const aba = (lado) => desenho({ lado, fundo: LARANJA, cor: BRANCO, altura: ALTURA.favicon, raio: 0.18 });
writeFileSync('public/favicon.svg', aba(64));
png(aba(48), 'assets/images/favicon.png');
const tamanhos = [16, 32, 48].map((lado) => {
  const destino = join(tmpdir(), `uspapo-favicon-${lado}.png`);
  png(aba(lado), destino);
  return destino;
});
execFileSync('magick', [...tamanhos, 'public/favicon.ico']);
// Splash (expo-splash-screen): the orange mark at rest, the box of every animated pose centered in a
// square, so the opening screen (components/Abertura.tsx) takes over at the same size and place; 4x
// for xxxhdpi.
const quadrado = {
  x: CAIXA_ANIMADA.x + (CAIXA_ANIMADA.largura - CAIXA_ANIMADA.altura) / 2,
  y: CAIXA_ANIMADA.y,
  largura: CAIXA_ANIMADA.altura,
  altura: CAIXA_ANIMADA.altura,
};
const splash = LADO_DA_ABERTURA * 4;
png(marca(LARANJA, quadrado, ` width="${splash}" height="${splash}"`), 'assets/images/splash-icon.png');
// Android notification icon: a white silhouette, the system tints it.
png(desenho({ lado: 96, cor: BRANCO, altura: ALTURA.notificacao }), 'assets/images/notificacao.png');
console.log('Ícones gerados: assets/marca/, assets/images/, public/');
