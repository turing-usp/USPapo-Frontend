// The answer's Markdown (app.ts) and its formulas (nucleo/formulas.ts).
import { describe, expect, test } from 'bun:test';
import { blocosDaResposta } from '../app.ts';
import { comFormulas } from '../nucleo/formulas.ts';
import { larguraDasColunas } from '../nucleo/tabelas.ts';

const textos = (md: string) => blocosDaResposta(md, false, 378).map((b) => b.trechos.map((t) => t.texto).join(''));
const links = (md: string) => blocosDaResposta(md, false, 378).flatMap((b) => b.trechos.filter((t) => t.link).map((t) => t.link));

describe('links and images', () => {
  test('only web and mail links open; any other target stays text', () => {
    expect(links('[a](https://usp.br) [b](javascript:alert(1)) [c](mailto:x@usp.br) [d]({{lugar(l:x)}})')).toEqual(['https://usp.br', 'mailto:x@usp.br']);
    expect(textos('[b](javascript:alert(1))')).toEqual(['b']);
  });
  test('a target may hold parentheses; an image draws nothing, nor its paragraph', () => {
    expect(links('[Wiki](https://pt.wikipedia.org/wiki/USP_(universidade))')).toEqual(['https://pt.wikipedia.org/wiki/USP_(universidade)']);
    expect(textos('antes\n\n![Mapa]({{lugar(l:central)}})\n\ndepois')).toEqual(['antes', 'depois']);
  });
});

test('any prefix of a streamed answer parses', () => {
  const md = '## T\n\n**a** `b` [c](https://x.y/(z)) ![d](e)\n\n| a | b |\n|---|---|\n| 1<br>2 | \\(x^2\\) |\n\n- i\n  ii\n\n```uspapo-lugar\nitens=l:a\n```';
  for (let n = 0; n <= md.length; n++) expect(() => blocosDaResposta(md.slice(0, n), true, 378)).not.toThrow();
});

test('<br> breaks the line, also in a table cell', () => {
  expect(textos('a<br>b')).toEqual(['a\nb']);
  expect(blocosDaResposta('| a |\n|---|\n| 1<br/>2 |', false, 378)[0].linhas[1].celulas[0].trechos[0].texto).toBe('1\n2');
});

describe('formulas', () => {
  test('become readable text', () => {
    expect(comFormulas('Seja \\(x^2 + y_1 \\leq \\frac{a+b}{2}\\).')).toBe('Seja x² + y₁ ≤ (a+b)/2.');
    expect(comFormulas('\\(\\sqrt{\\frac{1}{n}}\\)')).toBe('√(1/n)');
    expect(comFormulas('$$\\int_0^1 e^{x} dx = e - 1$$').trim()).toBe('∫₀¹ eˣ dx = e - 1');
    expect(comFormulas('\\(\\lim_{x \\to 0} \\sin x\\)')).toBe('lim_(x → 0) sen x');
  });
  test('money and code stay as they are', () => {
    expect(comFormulas('R$ 10 e R$ 20')).toBe('R$ 10 e R$ 20');
    expect(comFormulas('`\\(x\\)` e \\(x\\)')).toBe('`\\(x\\)` e x');
  });
});

describe('table columns', () => {
  const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  test('fill the room when they fit, shrink to their words, else scroll with the next one peeking in', () => {
    expect(soma(larguraDasColunas([['Prova', 'Peso'], ['P1', '3']], 376))).toBeGreaterThan(370);
    const media = larguraDasColunas([['Nome', 'Descrição'], ['X', 'um texto comprido que precisa quebrar em várias linhas']], 300);
    expect(soma(media)).toBeLessThanOrEqual(300);
    const larga = larguraDasColunas([['A', 'B', 'C', 'D', 'E'].map((c) => `${c} um texto bem comprido nesta coluna`)], 300);
    expect(soma(larga)).toBeGreaterThan(300);
    for (const l of larga) expect(l).toBeLessThanOrEqual(180);
  });
});
