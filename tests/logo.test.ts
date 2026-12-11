import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { CAIXA, MARCA, cursorNaMarca, quadro } from '../lib/logo';

const ESCALA = 28 / CAIXA.altura;
const CURSOR = cursorNaMarca(ESCALA, { x: 0, y: 4, largura: 2, altura: 18 });
const numeros = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const subcaminhos = (d: string) => (d.match(/M/g) ?? []).length;
/** Box of a path's points (control points included: they lie inside the rounded corners' squares). */
function caixa(d: string) {
  const n = numeros(d);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
}
const raiz = (arquivo: string) => readFileSync(join(__dirname, '..', arquivo), 'utf8');

test('at rest the mark is the logo, and the icons draw that same path', () => {
  expect(quadro(0, 0, 0, CURSOR)).toBe(MARCA.d);
  const b = caixa(MARCA.d);
  expect(b.x0).toBeCloseTo(MARCA.caixa.x, 1);
  expect(b.y0).toBeCloseTo(MARCA.caixa.y, 1);
  expect(b.x1).toBeCloseTo(MARCA.caixa.x + MARCA.caixa.largura, 1);
  expect(b.y1).toBeCloseTo(MARCA.caixa.y + MARCA.caixa.altura, 1);
  expect(raiz('scripts/icones.mjs')).toContain(`const CAMINHO = '${MARCA.d}';`);
});

test('the splash image and the opening screen agree on the mark\'s size', () => {
  // expo-splash-screen fits the image in an imageWidth square: the opening screen's square.
  const lado = Number(/LADO_DA_ABERTURA = (\d+)/.exec(raiz('components/Abertura.tsx'))?.[1]);
  expect(lado).toBeGreaterThan(0);
  expect(JSON.parse(raiz('app.json')).expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-splash-screen')[1].imageWidth).toBe(lado);
  expect(raiz('scripts/icones.mjs')).toContain(`const LADO_DA_ABERTURA = ${lado};`);
  // The splash image is the mark at rest in the box of every pose, as the opening screen draws it.
  const animada = /const CAIXA_ANIMADA = \{ x: (\S+), y: (\S+), largura: (\S+), altura: (\S+) \}/.exec(raiz('scripts/icones.mjs'))!.slice(1).map(Number);
  [CAIXA.x, CAIXA.y, CAIXA.largura, CAIXA.altura].forEach((v, i) => expect(animada[i]).toBeCloseTo(v, 3));
});

test('the ticks slide under the gap as the loop starts and come back when it settles', () => {
  const emRepouso = subcaminhos(quadro(0, 0, 0, CURSOR));
  expect(subcaminhos(quadro(0.5, 0, 0, CURSOR))).toBeLessThanOrEqual(emRepouso - 3);
  expect(quadro(2.2, 1, 0, CURSOR)).toBe(MARCA.d);
});

test('the blades swap places counterclockwise and the loop is periodic', () => {
  // Halfway round, the front blade sits where the back one was: the mark is the logo's mirror in
  // width, so its box still spans the logo's.
  const meio = caixa(quadro(2.5, 0, 0, CURSOR));
  expect(meio.x0).toBeCloseTo(MARCA.caixa.x, 1);
  expect(meio.x1).toBeCloseTo(MARCA.caixa.x + MARCA.caixa.largura, 1);
  expect(quadro(2.5, 0, 0, CURSOR)).not.toBe(MARCA.d);
  expect(quadro(7.3, 0, 0, CURSOR)).toBe(quadro(3.3, 0, 0, CURSOR));
});

test('collapsing from any phase ends on the cursor, and settling ends on the logo', () => {
  for (const fase of [0.2, 1.7, 2.95, 3.4]) {
    const fim = caixa(quadro(fase, 0, 1, CURSOR));
    expect(fim.x0).toBeCloseTo(CURSOR.x, 1);
    expect(fim.y0).toBeCloseTo(CURSOR.y, 1);
    expect(fim.x1).toBeCloseTo(CURSOR.x + CURSOR.largura, 1);
    expect(fim.y1).toBeCloseTo(CURSOR.y + CURSOR.altura, 1);
    expect(quadro(fase, 1, 0, CURSOR)).toBe(MARCA.d);
  }
});

test('every pose stays inside the box and moves smoothly', () => {
  let antes = caixa(quadro(0, 0, 0, CURSOR));
  for (let fase = 0.01; fase < 4.5; fase += 0.01) {
    for (const colapso of [0, 0.25, 0.5, 0.75, 1]) {
      const agora = caixa(quadro(fase, 0, colapso, CURSOR));
      expect(agora.x0).toBeGreaterThanOrEqual(CAIXA.x - 0.01);
      expect(agora.y0).toBeGreaterThanOrEqual(CAIXA.y - 0.01);
      expect(agora.x1).toBeLessThanOrEqual(CAIXA.x + CAIXA.largura + 0.01);
      expect(agora.y1).toBeLessThanOrEqual(CAIXA.y + CAIXA.altura + 0.01);
      if (colapso === 0) {
        for (const k of ['x0', 'y0', 'x1', 'y1'] as const) expect(Math.abs(agora[k] - antes[k])).toBeLessThan(0.2);
        antes = agora;
      }
    }
  }
});
