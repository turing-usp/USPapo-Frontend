import { describe, expect, test } from 'bun:test';
import { blocosDaResposta } from '../app';
import { semHtml, semTags } from '../nucleo/html';
import { larguraDasColunas } from '../nucleo/tabelas';

const textoDe = (trechos: { texto: string }[]) => trechos.map((t) => t.texto).join('');
const celulasDe = (md: string) => {
  const t = blocosDaResposta(md, false, 320).find((b) => b.tipo === 'tabela');
  return t ? t.linhas.map((l) => l.celulas.map((c) => textoDe(c.trechos))) : [];
};

describe('lists inside table cells', () => {
  test('a Markdown row with a pipe at its start', () => {
    expect(semHtml('| A | B |\n|---|---|\n| 1 | <ul><li>a</li><li>b</li></ul> |', false)).toBe('| A | B |\n|---|---|\n| 1 | • a<br>• b |');
    expect(celulasDe('| A | B |\n|---|---|\n| 1 | <ul><li>a</li><li>b</li></ul> |')).toEqual([['A', 'B'], ['1', '• a\n• b']]);
  });
  test('a table whose rows do not start with a pipe', () => {
    expect(celulasDe('Col A | Col B\n---|---\n1 | <ul><li>a</li><li>b</li></ul>')).toEqual([['Col A', 'Col B'], ['1', '• a\n• b']]);
  });
  test('an ordered and a nested list keep their numbers and indent', () => {
    expect(semHtml('| A |\n|---|\n| <ol><li>x</li><li>y</li></ol> |', false)).toContain('1. x<br>2. y');
    expect(semHtml('| A |\n|---|\n| <ul><li>a<ul><li>x</li></ul></li><li>b</li></ul> |', false)).toContain('• a<br>  • x<br>• b');
  });
  test('a "- " list written with <br> is bulleted', () => {
    expect(semHtml('| A |\n|---|\n| - a<br>- b |', false)).toContain('• a<br>• b');
  });
  test('an HTML table with a list in a cell', () => {
    const md = '<table>\n<tr><th>A</th><th>B</th></tr>\n<tr><td>1</td><td><ul><li>a</li><li>b</li></ul></td></tr>\n</table>';
    expect(celulasDe(md)).toEqual([['A', 'B'], ['1', '• a\n• b']]);
  });
});

describe('lists and inline tags outside tables', () => {
  test('nested lists become Markdown lists', () => {
    const blocos = blocosDaResposta('<ul><li>um</li><li>dois<ul><li>sub</li></ul></li></ul>', false, 320);
    expect(blocos.some((b) => b.tipo === 'lista')).toBe(true);
    expect(semHtml('<ul><li>um</li><li>dois<ul><li>sub</li></ul></li></ul>', false)).toContain('- dois\n  - sub');
  });
  test('inline tags, their inner spaces moved outside the markers', () => {
    expect(semHtml('oi <em> texto </em> e <strong> negrito </strong> <i> x</i> <b>y </b>z', false)).toBe('oi *texto* e **negrito** *x* **y** z');
    expect(semHtml('<code>a</code> <a href="https://x.com">l</a><br>fim', false)).toBe('`a` [l](https://x.com)<br>fim');
  });
  test('entities, code and placeholders stay as they are', () => {
    expect(semHtml('&amp; &lt;x&gt; &quot;q&quot; &#39; &#x27; &apos; a&nbsp;b', false)).toBe('& <x> "q" \' \' \' a b');
    expect(semHtml('veja `<ul><li>` e <sigla> e a < b', false)).toBe('veja `<ul><li>` e <sigla> e a < b');
    expect(semHtml('```html\n<ul><li>x</li></ul>\n```', false)).toBe('```html\n<ul><li>x</li></ul>\n```');
  });
  test('text with no HTML is returned as it is', () => {
    expect(semHtml('# Oi\n\n- a\n- b', false)).toBe('# Oi\n\n- a\n- b');
  });
  test('a search snippet loses its tags', () => {
    expect(semTags('a <b>x</b> &amp; <sigla>').replace(/\s+/g, ' ')).toBe('a x & <sigla>');
  });
});

describe('streaming', () => {
  const resposta = 'Antes\n\n| A | B |\n|---|---|\n| 1 | <ul><li>a</li><li>b</li></ul> |\n\n<ul><li>x</li><li>y</li></ul>\n\n<strong>fim</strong>';
  test('no prefix throws or shows a half tag', () => {
    for (let i = 0; i <= resposta.length; i++) {
      const parte = resposta.slice(0, i);
      const saida = semHtml(parte, true);
      expect(/<\/?(ul|li|strong)|<\/?[a-z]*$/.test(saida)).toBe(false);
      expect(() => blocosDaResposta(parte, true, 320)).not.toThrow();
    }
  });
  test('"a < b" does not hold the text after it', () => {
    expect(semHtml('se a < b então segue o texto', true)).toBe('se a < b então segue o texto');
  });
});

describe('line breaks', () => {
  test('<br> and \\n are line breaks of the runs', () => {
    const p = blocosDaResposta('um<br>dois', false, 320).find((b) => b.tipo === 'paragrafo');
    expect(p ? textoDe(p.trechos) : '').toBe('um\ndois');
  });
});

describe('column widths', () => {
  const linha = (n: number, texto: string) => Array.from({ length: n }, () => texto);
  test('a narrow table fills the room', () => {
    const w = larguraDasColunas([linha(2, 'a'), linha(2, '1')], 300);
    expect(w.reduce((a, b) => a + b, 0)).toBeLessThanOrEqual(300);
    expect(w.reduce((a, b) => a + b, 0)).toBeGreaterThan(280);
  });
  test('a wide table is wider than the room, so it scrolls', () => {
    const muito = 'uma celula com bastante texto aqui dentro';
    for (const colunas of [4, 5, 8]) {
      const w = larguraDasColunas([linha(colunas, muito), linha(colunas, muito)], 300);
      expect(w.reduce((a, b) => a + b, 0)).toBeGreaterThan(300);
      expect(Math.max(...w)).toBeLessThanOrEqual(280);
    }
  });
  test('a list in a cell is measured by its longest line', () => {
    const md = '| A | B | C | D |\n|---|---|---|---|\n' + `| 1 | <ul><li>${'x'.repeat(30)}</li><li>y</li></ul> | 3 | 4 |`;
    const t = blocosDaResposta(md, false, 300).find((b) => b.tipo === 'tabela');
    expect(t?.colunas.length).toBe(4);
  });
});
