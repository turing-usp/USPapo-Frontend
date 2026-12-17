// HTML in an answer as the Markdown app.ts draws. The models (gpt-oss above all) write a table
// cell's list as `<ul><li>…</li></ul>` or `- a<br>- b`, and now and then a whole block in HTML.
// Only known tags count, so `a < b` or a `<sigla>` placeholder stay text; code stays as it is.
// No regular expression sits at the top level (a shared one keeps its position between uses), and
// nothing here leans on `matchAll`, `at` or a computed index: the Android runtime has none of them.

const NOMES = Object.freeze(['ul', 'ol', 'li', 'p', 'br', 'div', 'span', 'strong', 'b', 'em', 'i', 'u', 's', 'del', 'strike', 'ins', 'mark', 'small',
  'code', 'pre', 'a', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'blockquote', 'sup', 'sub', 'font']);

/** Every tag, with `$1` the slash of a closing one, `$2` the name and `$3` the attributes. */
const tags = () => /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
const codigo = () => /```[\s\S]*?(?:```|$)|`[^`\n]*`/g;
const guardado = () => /\u0000(\d+)\u0000/g;
const conhecida = (nome: string) => NOMES.includes(nome.toLowerCase());
const entidadesConhecidas = () => ([['&nbsp;', ' '], ['&quot;', '"'], ['&#39;', "'"], ['&#x27;', "'"], ['&apos;', "'"], ['&lt;', '<'], ['&gt;', '>'], ['&amp;', '&']]);
const QUEBRA = '<br>';

function entidades(texto: string): string {
  return entidadesConhecidas().reduce((t, par) => t.split(par.slice(0, 1).join('')).join(par.slice(1, 2).join('')), texto);
}

/** Whether the text holds a known tag. */
function temTag(texto: string): boolean {
  const re = tags();
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto)) !== null) if (conhecida(m[2])) return true;
  return false;
}

// An inline tag's marker waits as \u0001 (opening) or \u0002 (closing) before its Markdown, so that
// `<em> text </em>` can be `*text*` (Markdown wants no space inside) once both ends are known.
const ABRE = '\u0001', FECHA = '\u0002';

/** An inline tag's marker, or null for a tag that is not inline. */
function emLinha(n: string, fecha: string): string | null {
  const marca = n === 'strong' || n === 'b' ? '**' : n === 'em' || n === 'i' ? '*' : n === 's' || n === 'del' || n === 'strike' ? '~~' : n === 'code' ? '`' : '';
  if (marca) return (fecha ? FECHA : ABRE) + marca;
  if (n === 'span' || n === 'u' || n === 'ins' || n === 'mark' || n === 'small' || n === 'sup' || n === 'sub' || n === 'font' || n === 'thead' || n === 'tbody' || n === 'tfoot') return '';
  return null;
}

/** The inline markers paired as Markdown, their outer spaces outside; one left alone is dropped. */
function acertar(texto: string): string {
  let t = texto;
  for (let volta = 0; volta < 6 && t.includes(ABRE); volta++) {
    const antes = t;
    t = t.replace(/\u0001(\*\*|\*|~~|`)([^\u0001\u0002|]*?)\u0002\1/g, (m: string, marca: string, dentro: string, pos: number, todo: string) => {
      const miolo = dentro.trim();
      if (!miolo) return dentro;
      // The spaces move outside, unless a space is already there.
      const esquerda = /\s/.test(todo.slice(pos - 1, pos)) || pos === 0 ? '' : dentro.slice(0, 1).trim() ? '' : ' ';
      const fim = pos + m.length;
      const direita = /\s/.test(todo.slice(fim, fim + 1)) || fim >= todo.length ? '' : dentro.slice(-1).trim() ? '' : ' ';
      return `${esquerda}${marca}${miolo}${marca}${direita}`;
    });
    if (t === antes) break;
  }
  return t.replace(/[\u0001\u0002](?:\*\*|\*|~~|`)/g, '');
}

/** A link: `[text](href)`, the opening tag remembering its target; one without href is its text. */
function ligacao(fecha: string, atributos: string, alvo: string, guardar: (x: string) => void): string {
  if (fecha) {
    guardar('');
    return alvo ? `](${alvo})` : '';
  }
  const href = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(atributos);
  const destino = href ? (href[1] ?? href[2] ?? href[3] ?? '').trim() : '';
  guardar(destino);
  return destino ? '[' : '';
}

/** One line holding a Markdown table row: its cells keep to their line, a list in one becomes lines
 * inside the cell (`<br>`, which the cell draws as a break) with a bullet, as a cell cannot hold a list. */
function linhaDeTabela(linha: string): string {
  return linha.split('|').map((celula) => {
    const pilha: number[] = [];
    let alvo = '';
    const convertida = celula.replace(tags(), (m, fecha: string, nome: string, atributos: string) => {
      const n = nome.toLowerCase();
      if (!conhecida(n)) return m;
      if (n === 'ul' || n === 'ol') {
        if (fecha) pilha.pop();
        else pilha.push(n === 'ol' ? 0 : -1);
        return QUEBRA;
      }
      if (n === 'li') {
        if (fecha) return '';
        const topo = pilha.pop() ?? -1;
        pilha.push(topo < 0 ? topo : topo + 1);
        return `${QUEBRA}${'  '.repeat(Math.max(0, pilha.length - 1))}${topo < 0 ? '•' : `${topo + 1}.`} `;
      }
      if (n === 'a') return ligacao(fecha, atributos, alvo, (x) => { alvo = x; });
      const inline = emLinha(n, fecha);
      if (inline !== null) return inline;
      return n === 'br' || n === 'p' || n === 'div' || n === 'tr' || /^h\d$/.test(n) || n === 'blockquote' || n === 'pre' ? QUEBRA : '';
    });
    // Breaks at the cell's edges and doubled ones go (the indent of the line after the last stays);
    // a "- " line in a cell with breaks is a bullet.
    const limpa = convertida.replace(/(?:<br\s*\/?>[ \t]*)+(?=<br\s*\/?>)/gi, '').replace(/^\s*(?:<br\s*\/?>\s*)+/i, ' ').replace(/(?:\s*<br\s*\/?>)+\s*$/i, ' ');
    return /<br\s*\/?>/i.test(limpa) ? limpa.replace(/(^|<br\s*\/?>)([ \t]*)[-*+]\s+(?=\S)/gi, '$1$2• ') : limpa;
  }).join('|');
}

/** Lines that are not table rows: lists become Markdown lists, paragraphs and headings get their
 * blank lines, an HTML table becomes a Markdown one (its cells through linhaDeTabela). */
function blocos(texto: string): string {
  // An HTML table is written over many lines: its rows are what counts, so it is joined first.
  const juntas = texto.replace(/<table\b[\s\S]*?(?:<\/table\s*>|$)/gi, (t) => t.replace(/\s*\n\s*/g, ' '));
  const pilha: number[] = [];
  let alvo = '', linhas = 0, celulas = 0;
  // A cell's insides wait in `celula` (null outside one) and go through linhaDeTabela at its end.
  let celula: string | null = null;
  let saida = '';
  let ultimo = 0;
  const re = tags();
  let m: RegExpExecArray | null;
  const fecharCelula = () => {
    if (celula === null) return;
    saida += ` ${linhaDeTabela(celula.replace(/\|/g, '/')).trim()} |`;
    celula = null;
    celulas++;
  };
  while ((m = re.exec(juntas)) !== null) {
    const antes = juntas.slice(ultimo, m.index);
    if (celula === null) saida += antes;
    else celula += antes;
    ultimo = m.index + m[0].length;
    const fecha = m[1], n = m[2].toLowerCase();
    if (n === 'td' || n === 'th') {
      fecharCelula();
      if (!fecha) celula = '';
      continue;
    }
    if (celula !== null && n !== 'tr' && n !== 'table') {
      celula += m[0];
      continue;
    }
    if (!conhecida(n)) {
      saida += m[0];
      continue;
    }
    fecharCelula();
    if (n === 'table') {
      linhas = 0;
      saida += '\n\n';
    } else if (n === 'tr') {
      if (fecha) {
        if (linhas === 0 && celulas > 0) saida += `\n|${' --- |'.repeat(celulas)}`;
        linhas++;
      } else {
        celulas = 0;
        saida += '\n|';
      }
    } else if (n === 'ul' || n === 'ol') {
      if (fecha) pilha.pop();
      else pilha.push(n === 'ol' ? 0 : -1);
      saida += '\n';
    } else if (n === 'li') {
      if (!fecha) {
        const topo = pilha.pop() ?? -1;
        pilha.push(topo < 0 ? topo : topo + 1);
        saida += `\n${'  '.repeat(Math.max(0, pilha.length - 1))}${topo < 0 ? '-' : `${topo + 1}.`} `;
      }
    } else if (/^h\d$/.test(n)) saida += fecha ? '\n\n' : `\n\n${'#'.repeat(Number(n.slice(1)))} `;
    else if (n === 'hr') saida += '\n\n---\n\n';
    else if (n === 'blockquote') saida += fecha ? '\n\n' : '\n\n> ';
    else if (n === 'p' || n === 'div' || n === 'pre') saida += '\n\n';
    else if (n === 'br') saida += QUEBRA;
    else if (n === 'a') saida += ligacao(fecha, m[3], alvo, (x) => { alvo = x; });
    else saida += emLinha(n, fecha) ?? '';
  }
  if (celula === null) saida += juntas.slice(ultimo);
  else celula += juntas.slice(ultimo);
  fecharCelula();
  // Text after an item's tag and before its words goes, and blank lines between items, so that
  // `<ul>` over many lines is one list.
  return saida.replace(/(^|\n)([ \t]*(?:-|\d+\.) )[ \t]+/g, '$1$2').replace(/\n(?:[ \t]*\n)+(?=[ \t]*(?:-|\d+\.) )/g, '\n')
    .replace(/(^|\n)[ \t]*<br>[ \t]*/g, '$1').replace(/\n{3,}/g, '\n\n');
}

/** A tag being written at the very end of a streamed answer, hidden until it closes. */
function semTagPelaMetade(texto: string): string {
  const nome = /<\/?([a-zA-Z][a-zA-Z0-9]*)?$/.exec(texto);
  if (nome) return NOMES.some((n) => n.startsWith((nome[1] ?? '').toLowerCase())) ? texto.slice(0, nome.index) : texto;
  // Its attributes still coming: only a known tag's, and not a long stretch, so `a < b` is never held.
  const atributos = /<\/?([a-zA-Z][a-zA-Z0-9]*)\s[^<>]{0,300}$/.exec(texto);
  return atributos && conhecida(atributos[1]) ? texto.slice(0, atributos.index) : texto;
}

/** Whether a line is the dashes under a table's header. */
const separador = (linha: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(linha);

/** The lines in groups: a Markdown table (header, dashes, rows, each holding a `|`, as app.ts reads
 * one, so a row may start without it) keeps to its lines; the others go together, as a list may span them. */
function grupos(linhas: string[]): { tabela: boolean, linhas: string[] }[] {
  const saida: { tabela: boolean, linhas: string[] }[] = [];
  let i = 0;
  const em = (k: number) => linhas.slice(k, k + 1).join('');
  while (i < linhas.length) {
    if (em(i).includes('|') && i + 1 < linhas.length && separador(em(i + 1))) {
      const tabela = [em(i), em(i + 1)];
      i += 2;
      while (i < linhas.length && em(i).includes('|') && em(i).trim()) tabela.push(em(i++));
      saida.push({ tabela: true, linhas: tabela });
      continue;
    }
    const ultimo = saida.slice(-1)[0];
    if (ultimo && !ultimo.tabela) ultimo.linhas.push(em(i));
    else saida.push({ tabela: false, linhas: [em(i)] });
    i++;
  }
  return saida;
}

/** An answer with its HTML as Markdown. */
export function semHtml(texto: string, escrevendo: boolean): string {
  const guardados: string[] = [];
  let t = texto.replace(/[\u0000\u0001\u0002]/g, '').replace(codigo(), (c) => {
    guardados.push(c);
    return `\u0000${guardados.length - 1}\u0000`;
  });
  if (escrevendo) t = semTagPelaMetade(t);
  if (!temTag(t) && !/&(nbsp|quot|#39|#x27|apos|lt|gt|amp);/.test(t)) return restaurar(t, guardados);
  const convertido = grupos(t.split('\n')).map((g) => {
    const corpo = g.linhas.join('\n');
    return g.tabela ? linhaDeTabela(corpo) : (temTag(corpo) ? blocos(corpo) : corpo);
  }).join('\n');
  return restaurar(entidades(acertar(convertido)), guardados);
}

function restaurar(texto: string, guardados: string[]): string {
  return texto.replace(guardado(), (_m, n: string) => guardados.slice(Number(n), Number(n) + 1).join(''));
}

/** Text with the known tags gone (a search snippet). */
export function semTags(texto: string): string {
  return entidades(texto.replace(tags(), (m, _f: string, nome: string) => (conhecida(nome) ? ' ' : m)));
}
