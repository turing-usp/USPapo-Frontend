// The app's pure logic, one named export per Contract source that calls it (docs/arquitetura.md).
// No I/O here: HTTP is declared in app.contract. On the web these become browser ES modules; on
// Android they are compiled to the Exact runtime's bytecode.
import type { Bloco, Celula, Conversa, Item, LinhaDeConversa, LinhaDeMensagem, LinhaDeTabela, Trecho } from './app.contract.d.ts';
import type { Hoje, LinhaDeHoje } from './app.contract.d.ts';
import type { DadosDoWidget, PedidoDeWidget, QuadroDoWidget, Requisito } from './app.contract.d.ts';
import type { PainelDeMetricas, Resumo } from './app.contract.d.ts';
import { comFormulas } from './nucleo/formulas';
import { semHtml, semTags } from './nucleo/html';
import { item } from './nucleo/lista';
import { painelDoResumo } from './nucleo/metricas';
import { larguraDasColunas } from './nucleo/tabelas';
import { pedidosDeWidgets as lerPedidos, quadroDoWidget } from './nucleo/widgets';

// Line `i` ("" past the end). Native admission refuses a computed index (`xs[i]`) and the ES2020
// checker has no Array at(); a slice suits both.
function em(linhas: readonly string[], i: number): string {
  return linhas.slice(i, i + 1).join('');
}

const vazio = Object.freeze({ negrito: false, italico: false, codigo: false, riscado: false, link: '', destaque: false });

/** A link the app opens: web and mail only, as the old app did. Anything else in an answer's
 * Markdown is the model's (a placeholder, a `javascript:`) and stays plain text: a host may also
 * refuse to draw an element whose href is not a URL, and the whole answer with it. */
const LINK_ABRIVEL = /^(https?:\/\/|mailto:)\S+$/i;

/** Inline Markdown as styled runs: **bold**, *italic*, `code`, ~~strike~~, [links](url) and bare
 * URLs. Images (`![alt](src)`) draw nothing, as in the old app; a target may hold one level of
 * parentheses, as CommonMark allows. */
function trechos(texto: string, base: Omit<Trecho, 'texto'> = vazio): Trecho[] {
  const saida: Trecho[] = [];
  const marca = /(`[^`]+`)|(\*\*[^*]+?\*\*|__[^_]+?__)|(~~[^~]+?~~)|(\*[^*\s][^*]*?\*|_[^_\s][^_]*?_)|(!?\[[^\]]*\]\((?:[^()\s]|\([^()\s]*\))+\))|(https?:\/\/[^\s)<>]+[^\s)<>.,;:!?"'])/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  // `<br>`, which models put in table cells, is a line break; other HTML stays text.
  const texto_ = (t: string) => {
    if (t) saida.push({ ...base, texto: t.replace(/<\/?br\s*\/?>/gi, '\n') });
  };
  while ((m = marca.exec(texto)) !== null) {
    texto_(texto.slice(ultimo, m.index));
    const t = m[0];
    if (m[1]) saida.push({ ...base, texto: t.slice(1, -1), codigo: true });
    else if (m[2]) saida.push(...trechos(t.slice(2, -2), { ...base, negrito: true }));
    else if (m[3]) saida.push(...trechos(t.slice(2, -2), { ...base, riscado: true }));
    else if (m[4]) saida.push(...trechos(t.slice(1, -1), { ...base, italico: true }));
    else if (m[5]) {
      if (!t.startsWith('!')) {
        const meio = t.indexOf('](');
        const alvo = t.slice(meio + 2, -1);
        saida.push(...trechos(t.slice(1, meio), LINK_ABRIVEL.test(alvo) ? { ...base, link: alvo } : base));
      }
    } else saida.push({ ...base, texto: t, link: t });
    ultimo = m.index + t.length;
  }
  texto_(texto.slice(ultimo));
  return saida;
}

/** Closes what a half-streamed answer left open (a code span, a bold run), as the old app did. */
function selar(texto: string): string {
  if (/^\s*(```|~~~)/m.test(texto)) return texto;
  let saida = texto;
  if ((saida.match(/`/g) ?? []).length % 2) saida += '`';
  if ((saida.replace(/`[^`]*`/g, '').match(/\*\*/g) ?? []).length % 2) {
    saida = saida.trimEnd().endsWith('**') ? saida.replace(/\*\*\s*$/, '') : `${saida}**`;
  }
  return saida;
}

const PREFIXO_WIDGET = 'uspapo-';

function bloco(id: number, tipo: string, fonte: string, extra: Partial<Bloco> = {}): Bloco {
  return { id, tipo, nivel: 0, trechos: [], itens: [], linhas: [], colunas: [], codigo: '', fonte, widget: '', campos: '', ...extra };
}

function celulas(linha: string): string[] {
  return linha.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

/**
 * An answer as blocks: headings, paragraphs, lists, quotes, code, rules, tables and the
 * `uspapo-*` widget fences (lib/widgets in the old app: `tipo`, and `campos` as `a=b c=d`).
 * HTML the model wrote counts as its Markdown (nucleo/html.ts).
 */
export function blocosDaResposta(texto: string, escrevendo: boolean, largura: number): Bloco[] {
  const limpo = semHtml(comFormulas(texto), escrevendo);
  const linhas = (escrevendo ? selar(limpo) : limpo).replace(/\r\n?/g, '\n').split('\n');
  const saida: Bloco[] = [];
  let i = 0;
  while (i < linhas.length) {
    const linha = em(linhas, i);
    if (!linha.trim()) {
      i++;
      continue;
    }
    const cerca = /^\s*(```|~~~)\s*(\S*)/.exec(linha);
    if (cerca) {
      const corpo: string[] = [];
      i++;
      while (i < linhas.length && !em(linhas, i).trim().startsWith(cerca[1])) corpo.push(em(linhas, i++));
      const fechada = i < linhas.length;
      i++;
      const fonte = [linha, ...corpo, cerca[1]].join('\n');
      if (cerca[2].startsWith(PREFIXO_WIDGET)) {
        saida.push(bloco(saida.length, 'widget', fonte, { nivel: fechada ? 1 : 0, widget: cerca[2].slice(PREFIXO_WIDGET.length), campos: corpo.join(' ').trim() }));
      } else saida.push(bloco(saida.length, 'codigo', fonte, { codigo: corpo.join('\n') }));
      continue;
    }
    const titulo = /^(#{1,6})\s+(.*)$/.exec(linha);
    if (titulo) {
      const interno = titulo[2].replace(/\s#+\s*$/, '');
      saida.push(bloco(saida.length, 'titulo', interno, { nivel: titulo[1].length, trechos: trechos(interno) }));
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(linha)) {
      saida.push(bloco(saida.length, 'regua', linha));
      i++;
      continue;
    }
    if (linha.includes('|') && i + 1 < linhas.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(em(linhas, i + 1))) {
      const fonte = [linha, em(linhas, i + 1)];
      const cabeca = celulas(linha);
      const corpo: LinhaDeTabela[] = [];
      i += 2;
      while (i < linhas.length && em(linhas, i).includes('|') && em(linhas, i).trim()) {
        fonte.push(em(linhas, i));
        corpo.push({ id: corpo.length + 1, celulas: celulas(em(linhas, i)).map((c, k): Celula => ({ id: k, trechos: trechos(c), md: c })) });
        i++;
      }
      const topo: LinhaDeTabela = { id: 0, celulas: cabeca.map((c, k): Celula => ({ id: k, trechos: trechos(c), md: c })) };
      const cheia = [topo, ...corpo];
      const colunas = larguraDasColunas(cheia.map((l) => l.celulas.map((c) => c.trechos.map((t) => t.texto).join(''))), largura - 2);
      saida.push(bloco(saida.length, 'tabela', fonte.join('\n'), { linhas: cheia, colunas }));
      continue;
    }
    if (/^\s*>/.test(linha)) {
      const corpo: string[] = [];
      while (i < linhas.length && /^\s*>/.test(em(linhas, i))) corpo.push(em(linhas, i++).replace(/^\s*>\s?/, ''));
      saida.push(bloco(saida.length, 'citacao', corpo.join(' '), { trechos: trechos(corpo.join(' ')) }));
      continue;
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+/;
    if (item.test(linha)) {
      const itens: Item[] = [];
      const fonte: string[] = [];
      while (i < linhas.length && (item.test(em(linhas, i)) || (em(linhas, i).trim() && /^\s{2,}/.test(em(linhas, i)) && itens.length))) {
        const m = item.exec(em(linhas, i));
        fonte.push(em(linhas, i));
        if (m) {
          const ordenado = /\d/.test(m[2]);
          itens.push({
            id: itens.length, nivel: Math.floor(m[1].replace(/\t/g, '    ').length / 2),
            marcador: ordenado ? `${parseInt(m[2], 10)}.` : '•', trechos: trechos(em(linhas, i).slice(m[0].length)),
            md: em(linhas, i).slice(m[0].length),
          });
        } else {
          const ultimo = itens.slice(-1)[0];
          ultimo.trechos = [...ultimo.trechos, { ...vazio, texto: ' ' }, ...trechos(em(linhas, i).trim())];
          ultimo.md = `${ultimo.md} ${em(linhas, i).trim()}`;
        }
        i++;
      }
      saida.push(bloco(saida.length, 'lista', fonte.join('\n'), { itens }));
      continue;
    }
    const corpo: string[] = [];
    while (i < linhas.length && em(linhas, i).trim() && !/^(#{1,6}\s|\s*(```|~~~)|\s*>)/.test(em(linhas, i)) && !item.test(em(linhas, i))) {
      corpo.push(em(linhas, i++));
    }
    const partes = corpo.flatMap((l, k) => (k ? [{ ...vazio, texto: '\n' }, ...trechos(l)] : trechos(l)));
    // A paragraph that was only an image leaves nothing to draw.
    if (partes.some((r) => r.texto.trim() !== '')) saida.push(bloco(saida.length, 'paragrafo', corpo.join('\n'), { trechos: partes }));
  }
  return saida;
}

/** A seeded random stream (mulberry32) from a seed and keys. */
function fluxo(semente: number, ...chaves: number[]): () => number {
  let a = chaves.reduce((x, k) => Math.imul(x ^ (k + 1), 0x9e3779b1) >>> 0, semente >>> 0);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Three of the home screen's suggestions, a new draw each launch (the old app's sortear). */
function sortearPerguntas(semente: number): number[] {
  const proximo = fluxo(semente, 7);
  return [0, 1, 2, 3, 4, 5].map((i) => [proximo(), i] as const).sort((a, b) => a[0] - b[0]).slice(0, 3).map(([, i]) => i);
}

const DIA = 86_400_000;
// Accents fold by table: String.prototype.normalize is an optional builtin unit that Exact's
// Android runtime does not grant (the call throws there, and the whole function with it). Two
// parallel strings, as app.ts may hold no top-level mutable collection and index no object by key.
const ACENTUADAS = 'áàâãäåéèêëíìîïóòôõöúùûüçñýÿ';
const SEM_ACENTO = 'aaaaaaeeeeiiiiooooouuuucnyy';

function semAcentos(s: string): string {
  // Char by char and length-preserving: a search's highlight indexes the original text with the
  // folded one's positions, and a whole-string toLowerCase grows 'İ' into two units.
  let out = '';
  for (const ch of s) {
    const baixa = ch.toLowerCase();
    const c = baixa.length === ch.length ? baixa : ch;
    const k = ACENTUADAS.indexOf(c);
    out += k < 0 ? c : SEM_ACENTO.charAt(k);
  }
  return out;
}

/** The day number (days since the epoch) of `ms` in a zone `offset` minutes from UTC. */
/** Days from 1970-01-01 to a civil date (Howard Hinnant's days_from_civil). */
function diasCivis(a: number, m: number, d: number): number {
  const y = m <= 2 ? a - 1 : a;
  const era = Math.floor(y / 400);
  const anoDaEra = y - era * 400;
  const diaDoAno = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const diaDaEra = anoDaEra * 365 + Math.floor(anoDaEra / 4) - Math.floor(anoDaEra / 100) + diaDoAno;
  return era * 146097 + diaDaEra - 719468;
}

/** A PostgREST timestamp (`2026-12-15T10:20:30.123+00:00`) in ms since the epoch; NaN if unreadable. */
function msDeIso(iso: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}(?::?\d{2})?)?$/.exec(iso.trim());
  if (!m) return NaN;
  const [, a, me, d, h, mi, se = '0', zona = 'Z'] = m;
  const digitos = zona.replace(/[^\d]/g, '');
  const desvio = zona === 'Z' ? 0 : (zona[0] === '-' ? -1 : 1) * (Number(digitos.slice(0, 2)) * 60 + Number(digitos.slice(2, 4) || '0'));
  return (diasCivis(Number(a), Number(me), Number(d)) * 86400 + Number(h) * 3600 + Number(mi) * 60 + Number(se) - desvio * 60) * 1000;
}

function diaLocal(ms: number, offset: number): number {
  return Math.floor((ms + offset * 60_000) / DIA);
}

/**
 * The drawer's history: each conversation with its first question, whether its last turn is still
 * unanswered, and its group (Favoritas, Hoje, Ontem, Últimos 7 dias, Últimos 30 dias, Anteriores).
 * `busca` keeps the ones whose title or messages hold it (accents and case ignored); `ocultas` (ids
 * joined by commas) are the ones deleted here, hidden at once.
 */
export function conversasDoHistorico(linhas: LinhaDeConversa[], mensagens: LinhaDeMensagem[], offset: number, busca: string, ocultas: string, agora: number): Conversa[] {
  const porConversa = new Map<string, LinhaDeMensagem[]>();
  for (const m of mensagens) porConversa.set(m.conversa_id, [...(porConversa.get(m.conversa_id) ?? []), m]);
  const hoje = diaLocal(agora, offset);
  const termo = semAcentos(busca.trim());
  const grupo = (c: LinhaDeConversa) => {
    if (c.favorita) return 'Favoritas';
    const atras = hoje - diaLocal(msDeIso(c.atualizada_em) || agora, offset);
    if (atras <= 0) return 'Hoje';
    if (atras === 1) return 'Ontem';
    if (atras < 7) return 'Últimos 7 dias';
    if (atras < 30) return 'Últimos 30 dias';
    return 'Anteriores';
  };
  const ordem = ['Favoritas', 'Hoje', 'Ontem', 'Últimos 7 dias', 'Últimos 30 dias', 'Anteriores'];
  return linhas
    .filter((c) => !ocultas.split(',').includes(c.id))
    .map((c): Conversa => {
      const ms = (porConversa.get(c.id) ?? []).sort((a, b) => a.ordem - b.ordem);
      const pergunta = ms[0]?.pergunta ?? '';
      const ultima = ms.slice(-1)[0];
      const titulo = (c.titulo ?? '').trim() || pergunta.trim() || 'Nova conversa';
      const texto = [titulo, ...ms.flatMap((m) => [m.pergunta, semCercas(m.resposta ?? '')])].join(' ');
      return {
        id: c.id,
        titulo,
        pergunta,
        atualizada: c.atualizada_em,
        favorita: c.favorita,
        pendente: !!ultima && !(ultima.resposta ?? '').trim(),
        busca: texto,
        grupo: grupo(c),
        achado: [],
      };
    })
    .filter((c) => !termo || semAcentos(c.busca).includes(termo))
    .map((c) => ({ ...c, achado: termo ? achado(c.busca.slice(c.titulo.length + 1), termo) : [], busca: '' }))
    .sort((a, b) => ordem.indexOf(a.grupo) - ordem.indexOf(b.grupo));
}

/** The references to read for the conversation's fences (nucleo/widgets.ts). */
export function pedidosDeWidgets(referencias: string[]): PedidoDeWidget[] {
  return lerPedidos(referencias);
}

/** One widget laid out for `largura` (nucleo/widgets.ts). */
export function desenharWidget(p: PedidoDeWidget, estado: string, buscando: boolean, dados: DadosDoWidget | null, requisitos: Requisito[],
  estadoDosRequisitos: string, escolha: string, largura: number, altura: number, z: number, tema: string, nativo: boolean, agora: number, offset: number): QuadroDoWidget {
  return quadroDoWidget(p, estado, buscando, dados, requisitos, estadoDosRequisitos, escolha, largura, altura, z, tema, nativo, agora, offset, { dias: diasCivis, ms: msDeIso });
}

const doisDigitos = (n: number) => `${n < 10 ? '0' : ''}${n}`;
/** '15/12/26, 14:32' in a zone `offset` minutes from UTC. */
function dataHora(iso: string, offset: number): string {
  const ms = msDeIso(iso);
  if (!(ms > 0)) return 'sem data';
  const minutos = Math.floor(ms / 60_000) + offset;
  const dia = Math.floor(minutos / 1440), resto = minutos - dia * 1440;
  // The civil date of a day number, by walking the years and months from the epoch.
  let ano = 1970;
  while (diasCivis(ano + 1, 1, 1) <= dia) ano++;
  let mes = 1;
  while (mes < 12 && diasCivis(ano, mes + 1, 1) <= dia) mes++;
  return `${doisDigitos(dia - diasCivis(ano, mes, 1) + 1)}/${doisDigitos(mes)}/${String(ano).slice(2)}, ${doisDigitos(Math.floor(resto / 60))}:${doisDigitos(resto % 60)}`;
}

/** When each sponsor file was last updated, in the device's zone, in the order given. */
export function datasDosArquivos(instantes: string[], offset: number): string[] {
  return instantes.map((i) => dataHora(i, offset));
}

/** The admin panel's numbers as they are drawn (nucleo/metricas.ts). */
export function painelDeMetricas(resumo: Resumo, offset: number): PainelDeMetricas {
  return painelDoResumo(resumo, (iso) => dataHora(iso, offset));
}

/** An answer's text without its widget fences (what a search reads). */
function semCercas(texto: string): string {
  return semTags(texto.replace(/```uspapo-[\s\S]*?(```|$)/g, ' ')).replace(/[*_`#>|]/g, ' ').replace(/\s+/g, ' ');
}

/** Where `termo` (folded) first shows in `texto`: about 90 characters around it, the term apart. */
function achado(texto: string, termo: string): Trecho[] {
  const i = semAcentos(texto).indexOf(termo);
  if (i < 0) return [];
  const de = Math.max(0, i - 36), ate = Math.min(texto.length, i + termo.length + 54);
  const antes = (de > 0 ? '…' : '') + texto.slice(de, i).trimStart();
  const depois = texto.slice(i + termo.length, ate).trimEnd() + (ate < texto.length ? '…' : '');
  return [{ ...vazio, texto: antes }, { ...vazio, texto: texto.slice(i, i + termo.length), destaque: true }, { ...vazio, texto: depois }].filter((t) => t.texto);
}

// Questions ready to send, offered by the search when they hold its term.
const PRONTAS = Object.freeze([
  'Quando começa a matrícula?', 'Como trancar a matrícula?', 'Qual é o cardápio de hoje no bandejão?', 'Quando passa o próximo circular para o metrô?',
  'Como chego ao P3 saindo do metrô?', 'Quais são as turmas de MAC0110 neste semestre?', 'Quanto dura o curso de Direito na USP?',
  'O que é o JupiterWeb?', 'Onde fica o Bandejão Central?', 'Quando são as férias da USP?', 'Como pedir aproveitamento de disciplinas?',
  'Onde fica a Biblioteca Brasiliana?', 'Como funciona o trancamento parcial?', 'Quais são os requisitos de MAC0122?',
  'Que horas abre o bandejão da Física?', 'Como chego ao CEPE pelo circular?', 'Quando é a rematrícula?', 'Como funciona a Semana de Recepção?',
]);

/** Up to three ready questions that hold `busca` (accents and case ignored). */
export function perguntasProntas(busca: string): string[] {
  const termo = semAcentos(busca.trim());
  if (termo.length < 2) return [];
  return PRONTAS.filter((p) => semAcentos(p).includes(termo)).slice(0, 3);
}

const MESES_CURTOS = Object.freeze(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']);

/** The home's "Hoje na USP" rows: the next bus (minutes to it at `agora`), today's dish and the next
 * deadline, each with the question a press sends. A part the backend could not read is left out. */
export function linhasDeHoje(hoje: Hoje, offset: number, agora: number): LinhaDeHoje[] {
  const saida: LinhaDeHoje[] = [];
  const o = hoje.onibus;
  if (o) {
    const ms = msDeIso(o.instante);
    const min = Math.round((ms - agora) / 60_000);
    const minutos = Math.floor(ms / 60_000) + offset, h = Math.floor(minutos / 60) % 24, m = minutos % 60;
    const valor = !(ms > 0) ? '' : min <= 0 ? 'agora' : min < 60 ? `${min} min` : `${doisDigitos((h + 24) % 24)}:${doisDigitos((m + 60) % 60)}`;
    saida.push({ id: 'onibus', icone: 'onibus', texto: o.parada, apoio: `${o.linha} · ${o.sentido}`, valor, pergunta: `Quando passa o próximo ${o.linha} no ${o.parada}?` });
  }
  const c = hoje.cardapio;
  if (c) {
    const ate = c.ate ? `, até ${c.ate.replace(':', 'h').replace(/h00$/, 'h')}` : '';
    saida.push({ id: 'cardapio', icone: 'prato', texto: c.prato, apoio: `${c.restaurante}${ate}`, valor: '', pergunta: `Qual é o cardápio de hoje no ${c.restaurante}?` });
  }
  const p = hoje.prazo;
  if (p) {
    const mes = Number(p.data.slice(5, 7)), dia = Number(p.data.slice(8, 10));
    const valor = mes >= 1 && mes <= 12 && dia > 0 ? `${dia} ${item(MESES_CURTOS, mes - 1) ?? ''}` : '';
    saida.push({ id: 'prazo', icone: 'agenda', texto: p.titulo, apoio: '', valor, pergunta: `Quando é ${p.titulo.charAt(0).toLowerCase()}${p.titulo.slice(1)}?` });
  }
  return saida;
}

// The home's suggestions when there is no "Hoje" (first visit, or /api/hoje did not answer).
const SUGESTOES = Object.freeze([
  Object.freeze(['onibus', 'Quando passa o próximo circular?', 'Quando passa o próximo circular saindo do Metrô Butantã?'] as const),
  Object.freeze(['prato', 'Cardápio de hoje', 'Qual é o cardápio de hoje nos bandejões do Butantã, no almoço e no jantar?'] as const),
  Object.freeze(['agenda', 'Tem choque de horário?', 'Quais são as turmas de MAC0110 e MAT2454 neste semestre, e existe choque de horário entre elas?'] as const),
  Object.freeze(['livro', 'O que se estuda em Computação?', 'Quais são as disciplinas obrigatórias do primeiro semestre de Engenharia de Computação na Poli?'] as const),
  Object.freeze(['lugar', 'Onde fica o Bandejão Central?', 'Onde fica o Bandejão Central e como chego lá saindo do Metrô Butantã?'] as const),
  Object.freeze(['relogio', 'Quanto dura o curso de Direito?', 'Quantos semestres dura o curso de Direito na USP e quais disciplinas se cursa em cada um?'] as const),
]);

/** Three suggestions as home rows, a new draw each launch. */
export function sugestoesDoInicio(semente: number): LinhaDeHoje[] {
  return sortearPerguntas(semente).map((i) => item(SUGESTOES, i)).filter((s) => s !== undefined)
    .map((s) => ({ id: `sugestao-${s[0]}`, icone: s[0], texto: s[1], apoio: '', valor: '', pergunta: s[2] }));
}
