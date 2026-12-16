// The width of a table's columns in an answer.

/**
 * A table's column widths in `disponivel` px, like a browser's auto layout: content widths filling
 * the room when they fit; else shrunk toward each column's floor (its longest word, at least 120 px
 * for text that wraps); else comfortable widths in a sideways scroll, none over 60% of the room so
 * that the next one peeks in. 0.6 em a character keeps times and codes on one line.
 */
export function larguraDasColunas(tabela: string[][], disponivel: number): number[] {
  const CARACTERE = 14 * 0.6, FOLGA = 25, MINIMO = 56, MAXIMO = 280;
  const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
  const soma = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const quantas = Math.max(0, ...tabela.map((l) => l.length));
  const medidas = Array.from({ length: quantas }, (_, j) => {
    const celulasDaColuna = tabela.map((l) => l.slice(j, j + 1).join(''));
    const natural = limitar(Math.max(0, ...celulasDaColuna.flatMap((c) => c.split('\n').map((l) => l.trim().length))) * CARACTERE + FOLGA, MINIMO, MAXIMO);
    const palavra = Math.max(0, ...celulasDaColuna.flatMap((c) => c.split(/\s+/).map((p) => p.length))) * CARACTERE;
    return { natural, piso: limitar(Math.max(palavra, Math.min(natural - FOLGA, 120)) + FOLGA, MINIMO, natural) };
  });
  const n = soma(medidas.map((m) => m.natural)), p = soma(medidas.map((m) => m.piso));
  if (n <= disponivel) return medidas.map((m) => Math.floor((m.natural * disponivel) / n));
  if (p <= disponivel) return medidas.map((m) => Math.floor(m.piso + ((m.natural - m.piso) * (disponivel - p)) / (n - p)));
  return medidas.map((m) => Math.floor(Math.min(m.natural, Math.max(MINIMO, Math.min(MAXIMO, disponivel * 0.6)))));
}
