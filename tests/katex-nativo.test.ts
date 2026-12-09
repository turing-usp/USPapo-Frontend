import { cssDasFontes, cssDoKatex, facesUsadas } from '../lib/katex-nativo';
import { htmlDaResposta } from '../lib/markdown';

test('KaTeX CSS is self-contained: no remote URL, only the fonts the answer calls for', () => {
  const simples = cssDoKatex('<span class="katex"><span class="mord mathnormal">x</span></span>');
  expect(simples).not.toMatch(/https?:|url\(fonts\//);
  const faces = (css: string) => [...css.matchAll(/@font-face\{[^}]*font-family:"?(KaTeX_\w+)/g)].map((m) => m[1]);
  expect(new Set(faces(simples))).toEqual(new Set(['KaTeX_Main', 'KaTeX_Math']));
  expect(simples).toContain('data:font/woff2;base64,');
  expect(faces(cssDoKatex('<span class="mathbb">R</span>'))).toContain('KaTeX_AMS');
});

test('a real formula renders with KaTeX classes', () => {
  expect(htmlDaResposta('$$\\mathbb{R}$$')).toContain('mathbb');
});

test('app faces follow the markup', () => {
  expect(facesUsadas('<p>texto</p>')).toEqual(['corpo']);
  expect(facesUsadas('<p><strong>a</strong></p>')).toEqual(['corpo', 'negrito']);
  expect(facesUsadas('<h2>t</h2><pre><code>x</code></pre>')).toEqual(['corpo', 'negrito', 'titulo', 'mono']);
});

test('font rules inline the data and skip empty faces', () => {
  const css = cssDasFontes(['corpo', 'mono'], { corpo: 'AAA', negrito: '', titulo: '', mono: '' });
  expect(css).toContain("font-family:'M PLUS 1p'");
  expect(css).toContain('base64,AAA');
  expect(css).not.toContain('Roboto Mono');
});
