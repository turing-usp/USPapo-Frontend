// Rules of the Contract sources that no compiler checks and Android enforces at run time.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';

const raiz = new URL('..', import.meta.url).pathname;
const fontes = ['app.contract', ...['telas', 'ui', 'nucleo', 'plataformas'].flatMap((d) => [...new Glob(`${d}/**/*.contract`).scanSync(raiz)])];

test('uma porcentagem calculada passa por porcento(): o Android recusa uma fração longa', async () => {
  const achados: string[] = [];
  for (const f of fontes) {
    const linhas = (await Bun.file(raiz + f).text()).split('\n');
    linhas.forEach((l, i) => {
      // A template that ends in a unit and computes inside, used as a style (not as a text).
      for (const m of l.matchAll(/(\w[\w-]*)=`[^`]*\$\{[^}`]*[*/][^}`]*\}(?:%|px)/g)) achados.push(`${f}:${i + 1} ${m[1]}`);
    });
  }
  expect(achados).toEqual([]);
});
