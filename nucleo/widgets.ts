// The answer's widgets: each reference's data (GET /api/widget/{tipo}) laid out as a display list
// (docs/interface.md, "Widgets"). Contract draws it the same way on every host (ui/widgets.contract):
// `pecas` at absolute positions (a week, a month, a map's pins, a curriculum's cards), `filas` in the
// flow (what wraps). Colors leave here as opaque #RRGGBB, as the web takes no other runtime color:
// the palette's tints are mixed over the page color (`folha`). Text and borders name a role instead
// (`texto`, `apoio`, `destaque`, `folha`, `sobre-marca`, `branco`, `linha`): there those must be one of
// a known few. Every size is multiplied by `z`, the viewer's zoom.
import type {
  DadosDoWidget, DisciplinaAvaliada, DisciplinaDoCurriculo, FilaDoWidget, GrupoDoCalendario, ItemDoCalendario,
  LinhaDaParada, PecaDoWidget, PedidoDeWidget, PontoDoLugar, QuadroDoWidget, RefeicaoDoCardapio, Requisito, RiscoDoWidget,
  TurmaDaSala,
} from '../app.contract.d.ts';

/** Days since the epoch <-> civil dates, and an ISO instant in ms (app.ts's own). */
export type Datas = { dias: (a: number, m: number, d: number) => number; ms: (iso: string) => number };

function item<T>(xs: readonly T[], i: number): T | undefined {
  return xs.slice(i, i + 1).pop();
}
const doisDigitos = (n: number) => `${n < 10 ? '0' : ''}${n}`;

// ---- References ------------------------------------------------------------------------------

/** A fence's `chave=valor` pairs. */
function lerCampos(corpo: string): Map<string, string> {
  const campos = new Map<string, string>();
  for (const par of corpo.trim().split(/\s+/)) {
    const igual = par.indexOf('=');
    if (igual > 0) campos.set(par.slice(0, igual), par.slice(igual + 1));
  }
  return campos;
}

const TIPOS = ' mapa onibus calendario grade lugar curriculo sala avaliacao cardapio ';

/**
 * What to read for the conversation's fences (`tipo campos`), each reference once. An older `grade`
 * reads the week of its turmas; a `curriculo` also reads its requirements; an unknown type nothing.
 */
export function pedidosDeWidgets(referencias: string[]): PedidoDeWidget[] {
  const saida: PedidoDeWidget[] = [];
  const vistas = new Set<string>();
  for (const chave of referencias) {
    const corte = chave.indexOf(' ');
    const tipo = corte < 0 ? chave : chave.slice(0, corte);
    if (vistas.has(chave) || !TIPOS.includes(` ${tipo} `)) continue;
    vistas.add(chave);
    const campos = lerCampos(corte < 0 ? '' : chave.slice(corte + 1));
    const c = (nome: string) => campos.get(nome) ?? '';
    const grade = tipo === 'grade';
    const visao = c('visao');
    const pedido: PedidoDeWidget = {
      chave, tipo: grade ? 'calendario' : tipo,
      linha: c('linha'), de: tipo === 'cardapio' ? c('data') : c('de'), ate: c('ate'), origem: c('origem'), destino: c('destino'),
      linhas: c('linhas'), paradas: c('paradas'),
      visao: grade || (visao !== 'mes' && visao !== 'agenda') ? 'semana' : visao,
      // A menu's restaurant and day travel as `itens` and `de`.
      itens: grade ? c('turmas').split(',').filter((p) => p !== '').map((p) => `a:${p}`).join(',') : tipo === 'cardapio' ? c('restaurante') : c('itens'),
      curso: c('curso'), sigla: c('sigla'), professor: c('professor'), ficha: c('ficha'),
    };
    saida.push(pedido);
    if (tipo === 'curriculo') saida.push({ ...pedido, chave: `requisitos ${c('curso')}`, tipo: 'requisitos' });
  }
  return saida;
}

// ---- Colors ----------------------------------------------------------------------------------

const hex = (n: number) => `${n < 16 ? '0' : ''}${Math.round(n).toString(16)}`;
const canal = (cor: string, i: number) => parseInt(cor.slice(1 + 2 * i, 3 + 2 * i), 16);
/** `cor` at opacity `a` over `fundo`. */
function tinta(cor: string, a: number, fundo: string): string {
  return `#${[0, 1, 2].map((i) => hex(canal(cor, i) * a + canal(fundo, i) * (1 - a))).join('')}`;
}

type Tema = {
  escuro: boolean; fundo: string; texto: string; apoio: string; destaque: string; outra: string; peca: string; trilho: string;
};
/** app.forma's two themes; `fundo` is `folha`, `destaque` the theme's accent and `outra` the other one of the pair. */
function temaDe(nome: string): Tema {
  const escuro = nome === 'escuro';
  return {
    escuro, fundo: escuro ? '#000000' : '#ffffff', texto: escuro ? '#ffffff' : '#272830', apoio: escuro ? '#b2b2b2' : '#5b5c62',
    destaque: escuro ? '#f1863d' : '#0660a2', outra: escuro ? '#0660a2' : '#f1863d', peca: escuro ? '#202127' : '#ededf5',
    trilho: escuro ? '#2d2f35' : '#d2d7e3',
  };
}

/**
 * A group's look. Only orange and blue stay apart under every color blindness, so four groups are
 * the pair, solid or tinted, each with a square or a round corner: color, shape and sigla tell them
 * apart. The first group takes the theme's accent. `texto` is the role written on it.
 */
type Matiz = { borda: string; fundo: string; texto: string; redondo: boolean };
function matiz(cor: number, t: Tema): Matiz {
  const k = ((cor % 4) + 4) % 4;
  const base = k % 2 === 0 ? t.destaque : t.outra;
  const cheio = k < 2;
  return {
    borda: base, fundo: cheio ? base : tinta(base, 0.22, t.fundo), redondo: k === 1 || k === 2,
    texto: !cheio ? 'texto' : base === '#f1863d' ? 'sobre-marca' : 'branco',
  };
}

// ---- The display list ------------------------------------------------------------------------

type Extra = Partial<PecaDoWidget>;
type Tela = {
  pecas: PecaDoWidget[];
  caixa: (x: number, y: number, l: number, a: number, fundo: string, p?: Extra) => void;
  contorno: (x: number, y: number, l: number, a: number, borda: string, espessura: number, p?: Extra) => void;
  circulo: (cx: number, cy: number, r: number, fundo: string, p?: Extra) => void;
  /** Text in a box of `l` by `linhas` lines. */
  texto: (x: number, y: number, l: number, texto: string, p?: Extra) => void;
  /** A label on the page color beside a pin: from `x` to the right, or ending `l` after it. */
  etiqueta: (x: number, y: number, l: number, texto: string, p?: Extra) => void;
  /** One of the app's icons, `l` square, in a text role. */
  icone: (x: number, y: number, l: number, nome: string, cor: string) => void;
  /** A press over what was drawn under it. */
  toque: (x: number, y: number, l: number, a: number, acao: string, rotulo: string, ativa: boolean, raio: number) => void;
};

/** A display list: each call adds a piece, its sizes multiplied by the zoom. */
function novaTela(z: number, t: Tema): Tela {
  const pecas: PecaDoWidget[] = [];
  const por = (p: Extra) => {
    const b: PecaDoWidget = {
      id: pecas.length, tipo: 'caixa', x: 0, y: 0, l: 0, a: 0, raio: 0, fundo: t.fundo, borda: 'linha', espessura: 0,
      tracejada: false, texto: '', fonte: 'corpo', tamanho: 12, linha: 16, cor: 'texto', linhas: 1, alinhar: 'start', opacidade: 1,
      acao: '', rotulo: '', ativa: false, ...p,
    };
    pecas.push({
      ...b, x: b.x * z, y: b.y * z, l: Math.max(0, b.l * z), a: Math.max(0, b.a * z), raio: b.raio * z, tamanho: b.tamanho * z, linha: b.linha * z,
    });
  };
  return {
    pecas,
    caixa: (x, y, l, a, fundo, p) => por({ x, y, l, a, fundo, ...p }),
    contorno: (x, y, l, a, borda, espessura, p) => por({ tipo: 'contorno', x, y, l, a, borda, espessura, ...p }),
    circulo: (cx, cy, r, fundo, p) => por({ x: cx - r, y: cy - r, l: 2 * r, a: 2 * r, raio: r, fundo, ...p }),
    texto: (x, y, l, texto, p) => por({ tipo: 'texto', x, y, l, texto, a: (p?.linhas ?? 1) * (p?.linha ?? 16), ...p }),
    etiqueta: (x, y, l, texto, p) => por({ tipo: 'etiqueta', x, y, l, texto, a: p?.linha ?? 16, ...p }),
    icone: (x, y, l, nome, cor) => por({ tipo: 'icone', x, y, l, a: l, texto: nome, tamanho: l, cor }),
    toque: (x, y, l, a, acao, rotulo, ativa, raio) => por({ tipo: 'toque', x, y, l, a, acao, rotulo, ativa, raio }),
  };
}

const fila = (id: number, p: Partial<FilaDoWidget>): FilaDoWidget => ({
  id, tipo: '', acao: '', rotulo: '', numero: 0, a: '', b: '', c: '', d: '', valor: '', nota: '', cor: '#f1863d', fundo: '#f1863d',
  ativa: false, vivo: false, barra: 0, link: '', quesitos: [], ...p,
});

// ---- The campus map --------------------------------------------------------------------------

type Ponto = [number, number];
type Caixa = { x: number; y: number; l: number; a: number };
// assets/mapa/campus.json's origin, scale and box (scripts/mapa.py checks them).
const ORIGEM_LAT = -23.56, ORIGEM_LON = -46.725, ESCALA_X = 102041, ESCALA_Y = 110574;
const BASE: Readonly<Caixa> = Object.freeze({ x: -3163, y: -1990, l: 5714, a: 4201 });

const projetar = (lat: number, lon: number): Ponto => [(lon - ORIGEM_LON) * ESCALA_X, (ORIGEM_LAT - lat) * ESCALA_Y];
const doPar = (p: number[] | null): Ponto | null => (p && p.length === 2 ? projetar(p[0], p[1]) : null);

/** Google's encoded polyline (precision 5), projected to the base layer's meters. */
function decodificar(rota: string): Ponto[] {
  const pontos: Ponto[] = [];
  let i = 0, lat = 0, lon = 0;
  const numero = () => {
    let deslocamento = 0, resultado = 0, byte = 0;
    do {
      byte = rota.charCodeAt(i++) - 63;
      resultado |= (byte & 0x1f) << deslocamento;
      deslocamento += 5;
    } while (byte >= 0x20 && i < rota.length);
    return resultado & 1 ? ~(resultado >> 1) : resultado >> 1;
  };
  while (i < rota.length) {
    lat += numero();
    lon += numero();
    pontos.push(projetar(lat / 1e5, lon / 1e5));
  }
  return pontos;
}

/** The meters shown around `pontos`, at the box's aspect, never tighter than `minimo` across. */
function enquadrar(pontos: Ponto[], aspecto: number, minimo: number): Caixa {
  const xs = pontos.map((p) => p[0]), ys = pontos.map((p) => p[1]);
  const x1 = Math.min(...xs), x2 = Math.max(...xs), y1 = Math.min(...ys), y2 = Math.max(...ys);
  let l = Math.max(minimo, (x2 - x1) * 1.25);
  let a = Math.max(minimo / aspecto, (y2 - y1) * 1.25);
  if (l / a > aspecto) a = l / aspecto;
  else l = a * aspecto;
  return { x: (x1 + x2 - l) / 2, y: (y1 + y2 - a) / 2, l, a };
}

/** Points every `passo` along a line: a host with no drawn paths dots it. */
function pontilhar(linha: Ponto[], passo: number): Ponto[] {
  const saida: Ponto[] = [];
  let falta = 0;
  let antes: Ponto | null = null;
  for (const p of linha) {
    if (antes) {
      const dx = p[0] - antes[0], dy = p[1] - antes[1];
      const d = Math.sqrt(dx * dx + dy * dy);
      let s = falta;
      for (; s < d; s += passo) saida.push([antes[0] + (dx * s) / d, antes[1] + (dy * s) / d]);
      falta = s - d;
    }
    antes = p;
  }
  if (antes) saida.push(antes);
  return saida;
}

const caminho = (pontos: Ponto[]) => pontos.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');

/** `tipo`: the stroke's kind (ui/plataforma.contract draws it); the rest is how it is dotted. */
type Traco = { tipo: string; pontos: Ponto[]; cor: string; espessura: number; passo: number };
/** Strokes: drawn paths, or dots where the host has none (Android bakes its vectors at build time). */
function riscar(tela: Tela, riscos: RiscoDoWidget[], nativo: boolean, tracos: Traco[]): void {
  for (const r of tracos) {
    if (nativo) for (const p of pontilhar(r.pontos, r.passo)) tela.circulo(p[0], p[1], r.espessura / 2, r.cor);
    else riscos.push({ id: riscos.length, d: caminho(r.pontos), tipo: r.tipo });
  }
}

// ---- Weekdays and times ----------------------------------------------------------------------

const DIAS = Object.freeze(['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom']);
const NOMES = Object.freeze(['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']);
const MESES = Object.freeze(['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']);
const nomeDoDia = (dia: string) => item(NOMES, DIAS.indexOf(dia)) ?? '—';
const hora = (m: number) => `${doisDigitos(Math.floor(m / 60))}:${doisDigitos(m % 60)}`;
const minutos = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** 2026247 -> 'T47', as JupiterWeb writes it. */
const rotuloDaTurma = (codigo: string) => (/^\d{5,}$/.test(codigo) ? `T${Number(codigo.slice(-2))}` : `T${codigo}`);
const juntar = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} e ${xs.slice(-1).join('')}` : xs.join(''));
const duracao = (total: number) => `${Math.floor(total / 60)}h${total % 60 ? doisDigitos(total % 60) : ''}`;

/** An ISO date from a day number (days_from_civil's inverse), and its weekday (Monday = 0). */
function isoDoDia(dia: number): string {
  const z = dia + 719468;
  const era = Math.floor(z / 146097);
  const n = z - era * 146097;
  const ano = Math.floor((n - Math.floor(n / 1460) + Math.floor(n / 36524) - Math.floor(n / 146096)) / 365);
  const resto = n - (365 * ano + Math.floor(ano / 4) - Math.floor(ano / 100));
  const mp = Math.floor((5 * resto + 2) / 153);
  const m = mp < 10 ? mp + 3 : mp - 9;
  return `${ano + era * 400 + (m <= 2 ? 1 : 0)}-${doisDigitos(m)}-${doisDigitos(resto - Math.floor((153 * mp + 2) / 5) + 1)}`;
}
const semanaDoDia = (dia: number) => (((dia + 3) % 7) + 7) % 7;

// ---- One widget ------------------------------------------------------------------------------

/** What every layout gets. `largura` and `altura` (0: free) are unzoomed. */
type Vista = {
  p: PedidoDeWidget; d: DadosDoWidget; largura: number; altura: number; z: number; t: Tema; nativo: boolean; escolha: string;
  agora: number; buscando: boolean; hoje: number; datas: Datas;
  /** The minute of the day in the zone. */
  minuto: number;
};

const vazia: DadosDoWidget = Object.freeze({
  rota: null, embarque: null, desembarque: null, origem: null, destino: null, parada: null, atualizado_em: null, api_falhou: null, linhas: null,
  visao: null, de: null, ate: null, grupos: null, itens: null, fontes: null, avisos: null, pontos: null, codigo: null, nome: null, unidade: null,
  duracao: null, desde: null, parcial: null, ultimo: null, semestres: null, optativas: null, sigla: null, periodo: null, turmas: null,
  predios_lista: null, disciplinas: null, sem_avaliacao: null, fonte: null, passos: null, restaurante: null, refeicoes: null,
});

function quadroVazio(chave: string, estado: string, z: number): QuadroDoWidget {
  return {
    chave, tipo: '', estado, z, titulo: '', detalhe: '', fonte: '', falha: '', reserva: 120 * z, cabeca: '', sub: '', largura: 0, altura: 0,
    mapa: false, mx: 0, my: 0, ml: 0, ma: 0, metros: 1, pecas: [], riscos: [], chips: [], filas: [], legenda: [], notas: [], avisos: [], link: '', pergunta: '', copia: '',
  };
}

/** The campus base under the pins: the box shown, and where the whole layer goes so that it fills it. */
function comMapa(q: QuadroDoWidget, v: Vista, altura: number, caixa: Caixa): (p: Ponto) => Ponto {
  const metros = caixa.l / v.largura;
  q.mapa = true;
  q.largura = v.largura * v.z;
  q.altura = altura * v.z;
  q.metros = metros / v.z;
  q.mx = ((BASE.x - caixa.x) / metros) * v.z;
  q.my = ((BASE.y - caixa.y) / metros) * v.z;
  q.ml = (BASE.l / metros) * v.z;
  q.ma = (BASE.a / metros) * v.z;
  return (p) => [(p[0] - caixa.x) / metros, (p[1] - caixa.y) / metros];
}

function mapa(q: QuadroDoWidget, v: Vista): void {
  const { d, t } = v;
  const embarque = doPar(d.embarque), desembarque = doPar(d.desembarque), origem = doPar(d.origem), destino = doPar(d.destino);
  if (!embarque || !desembarque) {
    q.estado = 'sumiu';
    return;
  }
  const rota = decodificar(d.rota ?? '');
  const altura = v.altura > 0 ? Math.max(v.largura / 1.5, Math.min(v.largura * 1.25, v.altura - 44)) : Math.min(340, v.largura / 1.5);
  const todos = [...rota, embarque, desembarque];
  if (origem) todos.push(origem);
  if (destino) todos.push(destino);
  const naTela = comMapa(q, v, altura, enquadrar(todos, v.largura / altura, 600));
  const tela = novaTela(v.z, t);
  const linha = rota.map(naTela);
  const [a, b] = [naTela(embarque), naTela(desembarque)];
  const tracos: Traco[] = [];
  const pe = (de: Ponto, ate: Ponto) => tracos.push({ tipo: 'pe', pontos: [de, ate], cor: t.apoio, espessura: 2, passo: 5 });
  if (origem) pe(naTela(origem), a);
  if (destino) pe(b, naTela(destino));
  // A halo in the page color keeps the ride legible over streets and buildings.
  tracos.push({ tipo: 'halo', pontos: linha, cor: t.fundo, espessura: 7, passo: 3 }, { tipo: 'rota', pontos: linha, cor: t.destaque, espessura: 4, passo: 1.6 });
  riscar(tela, q.riscos, v.nativo, tracos);
  const marca = (p: Ponto, r: number, miolo: string, borda: string, e: number) => {
    tela.circulo(p[0], p[1], r + e / 2, borda);
    tela.circulo(p[0], p[1], r - e / 2, miolo);
  };
  if (origem) marca(naTela(origem), 4.5, t.fundo, t.texto, 2);
  marca(a, 6, t.destaque, t.fundo, 2);
  marca(b, 5.5, t.fundo, t.destaque, 3);
  if (destino) marca(naTela(destino), 6, t.texto, t.fundo, 2);
  q.pecas = tela.pecas;
  q.filas = passosDoTrajeto(d.passos ?? []);
}

/**
 * The ride as a metro line: a stop a row, its minutes from the one before on the right. `c` is the
 * line under the row: 'onibus' (solid) or 'pe' (dotted); a walk is written under the stop it leaves.
 */
function passosDoTrajeto(passos: { tipo: string; nome: string; minutos: number | null }[]): FilaDoWidget[] {
  const filas: FilaDoWidget[] = [];
  const minutos = (m: number | null) => (m === null ? '' : `${Math.max(1, Math.round(m))} min`);
  for (const p of passos.slice(0, 12)) {
    const ultima = filas.slice(-1).pop();
    if (p.tipo === 'pe') {
      if (ultima) {
        ultima.c = 'pe';
        ultima.b = `${minutos(p.minutos) || 'Um trecho'} a pé${p.nome ? ` até ${p.nome}` : ''}`;
      }
      continue;
    }
    if (ultima && ultima.c === '') ultima.c = 'onibus';
    filas.push(fila(filas.length, { tipo: p.tipo, a: p.nome || (p.tipo === 'chegada' ? 'Seu destino' : 'Parada'), valor: filas.length ? minutos(p.minutos) : '' }));
  }
  return filas;
}

/** A point on openstreetmap.org, to open outside the app. */
const osm = (lat: number, lon: number) => `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=18/${lat.toFixed(5)}/${lon.toFixed(5)}`;

/** A pin: a soft halo, a ring in the page color, the accent's dot. */
function pino(tela: Tela, t: Tema, p: Ponto, r: number): void {
  tela.circulo(p[0], p[1], r + 9, t.destaque, { opacidade: 0.22 });
  tela.circulo(p[0], p[1], r + 1.5, t.fundo);
  tela.circulo(p[0], p[1], r - 1, t.destaque);
}

function etiquetaDoPino(tela: Tela, v: Vista, p: Ponto, y: number, texto: string, e: Extra): void {
  const esquerda = p[0] > v.largura * 0.62;
  const l = Math.min(v.largura * 0.5, esquerda ? p[0] - 14 : v.largura - p[0] - 14);
  tela.etiqueta(esquerda ? p[0] - 14 - l : p[0] + 14, y, l, texto, { alinhar: esquerda ? 'end' : 'start', ...e });
}

type Alfinete = { ponto: Ponto; nome: string; pontos: PontoDoLugar[] };

function lugar(q: QuadroDoWidget, v: Vista): void {
  const { d, t } = v;
  const por = new Map<string, Alfinete>();
  for (const p of d.pontos ?? []) {
    const onde = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
    const atual = por.get(onde);
    if (atual) atual.pontos.push(p);
    else por.set(onde, { ponto: projetar(p.lat, p.lon), nome: p.nome, pontos: [p] });
  }
  const lista = [...por.values()];
  if (!lista.length) {
    q.estado = 'sumiu';
    return;
  }
  const altura = Math.min(280, v.largura / 1.6);
  const naTela = comMapa(q, v, altura, enquadrar(lista.map((a) => a.ponto), v.largura / altura, 500));
  const tela = novaTela(v.z, t);
  const varios = lista.length > 1;
  lista.forEach((a, i) => {
    const p = naTela(a.ponto);
    pino(tela, t, p, varios ? 9 : 6);
    if (varios) tela.texto(p[0] - 9, p[1] - 7, 18, String(i + 1), { fonte: 'mono', tamanho: 11, linha: 14, cor: 'folha', alinhar: 'center' });
    else etiquetaDoPino(tela, v, p, p[1] - 10, a.nome, { tamanho: 13, linha: 18 });
    q.filas.push(fila(i, {
      numero: varios ? i + 1 : 0, a: a.nome, cor: t.destaque,
      quesitos: a.pontos.filter((x) => x.rotulo !== a.nome).map((x, k) => ({ id: k, nome: x.rotulo, valor: x.detalhe, desvio: '', barra: 0, neutra: false, nivel: 0 })),
    }));
  });
  q.pecas = tela.pecas;
  const unico = (d.pontos ?? []).length === 1;
  if (lista.length === 1) {
    const [p] = lista[0].pontos;
    q.pergunta = `Como chego a ${lista[0].nome}?`;
    q.copia = [lista[0].nome, p.detalhe].filter((x) => x !== '').join(', ');
    q.link = osm(p.lat, p.lon);
  }
  q.titulo = unico ? lista[0].nome : 'Onde fica';
  q.detalhe = unico ? '' : `${(d.pontos ?? []).length} lugares`;
  q.fonte = (d.fontes ?? []).join(' · ');
  q.avisos = d.avisos ?? [];
}

function sala(q: QuadroDoWidget, v: Vista): void {
  const { d, t } = v;
  const turmas = d.turmas ?? [];
  const atual: TurmaDaSala | undefined = turmas.find((x) => x.codigo === v.escolha) ?? turmas[0];
  if (!atual) {
    q.estado = 'sumiu';
    return;
  }
  q.titulo = `Onde é a aula de ${d.sigla ?? v.p.sigla}`;
  q.fonte = `USPolis${d.periodo ? ` · ${d.periodo}` : ''}`;
  if (turmas.length > 1) {
    q.chips = turmas.map((x, i) => fila(i, { a: rotuloDaTurma(x.codigo), acao: x.codigo, ativa: x === atual,
      rotulo: `Turma ${rotuloDaTurma(x.codigo)}${x.professores[0] ? `, ${x.professores[0]}` : ''}` }));
  }
  const predios = new Map<string, { ponto: Ponto; lat: number; lon: number; salas: string[] }>();
  for (const h of atual.horarios) {
    const onde = (d.predios_lista ?? []).find((x) => x.nome === h.predio);
    if (!h.predio || !h.sala || !onde) continue;
    const predio = predios.get(h.predio) ?? { ponto: projetar(onde.lat, onde.lon), lat: onde.lat, lon: onde.lon, salas: [] };
    if (!predio.salas.includes(h.sala)) predio.salas.push(h.sala);
    predios.set(h.predio, predio);
  }
  if (predios.size) {
    const altura = Math.min(260, v.largura / 1.6);
    const naTela = comMapa(q, v, altura, enquadrar([...predios.values()].map((x) => x.ponto), v.largura / altura, 500));
    const tela = novaTela(v.z, t);
    for (const [nome, x] of predios) {
      const p = naTela(x.ponto);
      pino(tela, t, p, 6);
      etiquetaDoPino(tela, v, p, p[1] - 16, nome, { fonte: 'titulo', tamanho: 13, linha: 18 });
      etiquetaDoPino(tela, v, p, p[1] + 2, x.salas.join(', '), { fonte: 'mono', tamanho: 11, linha: 14, cor: 'apoio' });
    }
    q.pecas = tela.pecas;
  }
  if (predios.size === 1) {
    const [[nome, x]] = [...predios];
    q.pergunta = `Como chego ao ${nome}?`;
    q.copia = `${x.salas.join(', ')}, ${nome}`;
    q.link = osm(x.lat, x.lon);
  }
  // The agenda's format: the day and the time in mono, the room beside them.
  q.filas = atual.horarios.map((h, i) => fila(i, {
    tipo: 'item', a: `${h.dia ? nomeDoDia(h.dia).toLowerCase() : '—'} ${h.inicio ?? ''}`.trim(),
    b: h.sala ? `${h.sala}${h.predio ? ` · ${h.predio}` : ''}` : 'Sala ainda não alocada', c: h.fim ? `até ${h.fim}` : '',
  }));
  q.notas = [
    ...(atual.professores.length ? [atual.professores.join(', ')] : []),
    ...(atual.horarios.length ? [] : ['Sem horário publicado no USPolis.']), 'A sala pode mudar durante o semestre: vale conferir no dia.',
  ];
}

const nota = (n: number) => n.toFixed(1).replace('.', ',');

function avaliacao(q: QuadroDoWidget, v: Vista): void {
  const { d } = v;
  const disciplinas = d.disciplinas ?? [];
  const pedida = v.escolha || v.p.ficha;
  const atual: DisciplinaAvaliada | undefined = disciplinas.find((x) => String(x.ficha) === pedida) ?? disciplinas[0];
  if (!atual) {
    q.estado = 'sumiu';
    return;
  }
  q.titulo = `Avaliação de ${d.nome ?? 'professor'}`;
  q.fonte = 'USP Avalia · opinião de alunos';
  const partes = (x: DisciplinaAvaliada) => {
    const m = /^(.*?)\s+-\s+([A-Z0-9]{3}\d{4})$/.exec(x.nome.trim());
    return m ? [m[1], m[2]] : [x.nome.trim(), ''];
  };
  if (disciplinas.length > 1) {
    q.chips = disciplinas.map((x, i) => {
      const [nome, sigla] = partes(x);
      return fila(i, { a: sigla || nome, acao: String(x.ficha), ativa: x === atual, rotulo: `${nome}: média ${nota(x.nota)} de 10` });
    });
  }
  // The big number, how many voted, and each criterion as a thin bar.
  const [nome, sigla] = partes(atual);
  const votos = atual.votos;
  q.cabeca = d.nome ?? '';
  q.filas = [fila(0, {
    a: nome, valor: nota(atual.nota), ativa: true,
    b: `de 10${votos !== null ? `, em ${votos} ${votos === 1 ? 'voto' : 'votos'}` : ''}${votos !== null && votos <= 2 ? ' (poucos)' : ''}`,
    c: sigla,
    rotulo: `${nome}${sigla ? ` (${sigla})` : ''}: média ${nota(atual.nota)} de 10, ${votos ?? 'alguns'} votos`,
    quesitos: atual.quesitos.map((y, k) => ({
      id: k, nome: y.nome, valor: nota(y.media), desvio: y.desvio ? ` ±${nota(y.desvio)}` : '', barra: Math.max(0, Math.min(1, y.media / 10)),
      neutra: y.nome === 'Dificuldade', nivel: 0,
    })),
  })];
  const sem = d.sem_avaliacao ?? 0;
  q.notas = [`Opinião de alunos no USP Avalia, não é avaliação oficial da USP.${sem ? ` Mais ${sem} ${sem === 1 ? 'disciplina' : 'disciplinas'} sem nenhum voto.` : ''}`];
  q.link = /^https:\/\//.test(d.fonte ?? '') ? d.fonte ?? '' : '';
}

// The rule's track sits 18 px in from the left and 30 px from the right (ui/widgets.contract).
const REGUA_MARGENS = 48;
// Roboto Mono advances 0.6 em; the labels are 12 px, with room between two.
const LETRA_DO_ROTULO = 7.2, FOLGA_DO_ROTULO = 8;

/**
 * The rule's labels centered under their marks, each on the first line where it clears the ones
 * already there: buses a minute or two apart would otherwise print their times over each other.
 * `trilho` is the track's unzoomed width; everything scales with the zoom alike.
 */
export function empilharRotulos<T extends { nome: string; barra: number; nivel: number }>(rotulos: T[], trilho: number): T[] {
  // Where each line's last label ends.
  let fins: number[] = [];
  return rotulos.map((r) => {
    const meia = (r.nome.length * LETRA_DO_ROTULO) / 2, x = r.barra * Math.max(1, trilho);
    const livre = fins.findIndex((fim) => x - meia >= fim + FOLGA_DO_ROTULO);
    const nivel = livre < 0 ? fins.length : livre;
    fins = livre < 0 ? [...fins, x + meia] : fins.map((fim, k) => (k === nivel ? x + meia : fim));
    return { ...r, nivel };
  });
}

/**
 * The next buses as a time rule a direction: now at the left end, the bus at the next one (it rides
 * toward the end, and the following one takes its place), dots at the ones after, the time written
 * under each. Every rule shares one scale, so two directions compare at a glance.
 */
function onibus(q: QuadroDoWidget, v: Vista): void {
  const { d, agora, datas, buscando } = v;
  const faltam = (iso: string) => Math.max(0, Math.round((datas.ms(iso) - agora) / 60000));
  const porVir = (l: LinhaDaParada) => l.chegadas.filter((c) => datas.ms(c.instante) >= agora - 60000).slice(0, 4);
  const linhas = d.linhas ?? [];
  const todas = linhas.flatMap((l) => porVir(l).map((c) => faltam(c.instante)));
  const escala = Math.max(20, Math.ceil(Math.min(60, Math.max(0, ...todas)) / 10) * 10);
  q.titulo = 'Próximos ônibus';
  q.detalhe = d.parada ?? '';
  q.filas = linhas.map((l, i) => {
    const chegadas = porVir(l).filter((c) => faltam(c.instante) <= escala);
    const [primeira] = chegadas;
    const situacao = l.situacao === 'sem_servico' ? 'Não opera agora.' : l.situacao === 'sem_passagem' ? 'Não passa mais hoje.' : 'Sem horário agora.';
    const m = primeira ? faltam(primeira.instante) : 0;
    const daqui = m <= 0 ? 'agora' : `${m} min`;
    const volta = i > 0 && (item(linhas, i - 1)?.linha ?? '') === l.linha;
    return fila(i, {
      a: volta ? '' : l.linha, b: l.sentido, ativa: l.busp, vivo: !!primeira && primeira.ao_vivo && !buscando,
      nota: primeira ? '' : situacao,
      rotulo: `${l.linha} para ${l.sentido}: ${primeira ? `${daqui}${primeira.ao_vivo ? ', ao vivo' : ', agendado'}` : situacao}${chegadas.length > 1 ? `; depois às ${juntar(chegadas.slice(1).map((c) => c.instante.slice(11, 16)))}` : ''}`,
      quesitos: empilharRotulos(chegadas.map((c, k) => ({
        id: k, nome: k === 0 ? daqui : c.instante.slice(11, 16), valor: c.ao_vivo ? 'ao vivo' : 'agendado', desvio: '',
        barra: Math.min(1, faltam(c.instante) / escala), neutra: k > 0, nivel: 0,
      })), v.largura - REGUA_MARGENS),
    });
  });
  for (const f of q.filas) f.numero = Math.max(0, ...f.quesitos.map((k) => k.nivel));
  const chegadas = linhas.flatMap(porVir);
  const vivas = chegadas.some((c) => c.ao_vivo), agendadas = chegadas.some((c) => !c.ao_vivo);
  const origem = vivas && agendadas ? 'Ao vivo e agendados · SPTrans' : vivas ? 'Ao vivo · SPTrans' : agendadas ? 'Horários agendados · SPTrans' : 'SPTrans';
  q.fonte = buscando ? 'Consultando a SPTrans…'
    : `${origem}${d.api_falhou ? ' · consulta ao vivo indisponível' : ''} · atualizado ${(d.atualizado_em ?? '').slice(11, 16)}`;
}

const FIM_DO_ALMOCO = 15 * 60;

/** A restaurant's day: lunch and dinner behind two icons, the meal being served first. */
function cardapio(q: QuadroDoWidget, v: Vista): void {
  const { d } = v;
  const refeicoes = (d.refeicoes ?? []).filter((r) => r.prato || r.vegetal || r.acompanhamento || r.sobremesa);
  if (!refeicoes.length) {
    q.estado = 'sumiu';
    return;
  }
  // The first meal not over yet, else the last. RUCard publishes no hours: without `ate`, lunch is over at
  // 15h (the backend's /api/hoje uses the same line).
  const fim = (r: RefeicaoDoCardapio) => (r.ate ? minutos(r.ate) : r.periodo === 'almoco' ? FIM_DO_ALMOCO : 24 * 60);
  const servida = refeicoes.find((r) => fim(r) >= v.minuto) ?? refeicoes.slice(-1).pop();
  const atual = refeicoes.find((r) => r.periodo === v.escolha) ?? servida ?? refeicoes[0];
  const nome = (p: string) => (p === 'jantar' ? 'Jantar' : 'Almoço');
  q.titulo = `Cardápio${d.restaurante ? ` do ${d.restaurante}` : ''}`;
  q.fonte = (d.fontes ?? []).join(' · ') || 'Prefeitura do Campus';
  q.chips = refeicoes.map((r, i) => fila(i, { a: nome(r.periodo), d: r.periodo === 'jantar' ? 'lua' : 'sol', acao: r.periodo, ativa: r === atual, rotulo: nome(r.periodo) }));
  q.sub = [d.restaurante ?? '', atual.ate ? `até ${atual.ate.replace(':', 'h')}` : ''].filter((x) => x !== '').join(', ');
  q.filas = [['prato', atual.prato], ['vegetal', atual.vegetal], ['junto', atual.acompanhamento], ['sobremesa', atual.sobremesa]]
    .filter(([, x]) => !!x).map(([a, b], i) => fila(i, { tipo: 'item', a: a ?? '', b: b ?? '' }));
}

// ---- The curriculum --------------------------------------------------------------------------

type Cartao = { d: DisciplinaDoCurriculo; semestre: number; x: number; y: number };

function curriculo(q: QuadroDoWidget, v: Vista, requisitos: Requisito[], estadoDosRequisitos: string): void {
  const { d, t } = v;
  const semestres = d.semestres ?? [];
  if (!semestres.length) {
    q.estado = 'sumiu';
    return;
  }
  q.detalhe = `${semestres.length} semestres`;
  q.fonte = `JupiterWeb${d.desde ? ` · currículo desde ${d.desde}` : ''}`;
  q.cabeca = d.nome ?? '';
  q.sub = `${d.unidade ?? ''}${d.duracao ? ` · ${d.duracao} semestres` : ''}`;
  const ROTULO = 44, VAO = 6;
  const util = Math.max(182, v.largura - 32 - ROTULO);
  const comNome = Math.floor((util + VAO) / (148 + VAO));
  const nomes = comNome >= 2;
  const colunas = nomes ? comNome : Math.max(2, Math.floor((util + VAO) / (88 + VAO)));
  const w = (util - (colunas - 1) * VAO) / colunas, h = nomes ? 66 : 42;
  const cartoes: Cartao[] = [];
  const tela = novaTela(v.z, t);
  let y = 0;
  for (const s of semestres) {
    s.disciplinas.forEach((x, i) => cartoes.push({ d: x, semestre: s.numero, x: ROTULO + (i % colunas) * (w + VAO), y: y + Math.floor(i / colunas) * (h + VAO) }));
    tela.texto(0, y, ROTULO - 8, `${s.numero}º`, { fonte: 'mono', tamanho: 13, linha: 20, cor: 'apoio' });
    tela.texto(0, y + 26, ROTULO - 4, `${s.creditos} cr`, { fonte: 'mono', tamanho: 10, linha: 13, cor: 'apoio' });
    y += Math.max(1, Math.ceil(s.disciplinas.length / colunas)) * (h + VAO) - VAO + 14;
  }
  const altura = Math.max(0, y - 14);
  const creditos = (x: DisciplinaDoCurriculo) => (x.trabalho ? `${x.aula} + ${x.trabalho} trab.` : `${x.aula} créd.`);
  // The discipline picked, or the one the answer is about.
  const escolhida = cartoes.find((c) => c.d.sigla === (v.escolha || v.p.sigla));
  const precisa = escolhida ? requisitos.filter((r) => r.para === escolhida.d.sigla) : [];
  const libera = escolhida ? requisitos.filter((r) => r.de === escolhida.d.sigla) : [];
  const ligadas = new Set([...precisa.map((r) => r.de), ...libera.map((r) => r.para)]);
  const liberadas = new Set(libera.map((r) => r.para));
  for (const c of cartoes) {
    const { sigla } = c.d;
    const ativa = c === escolhida, ligada = ligadas.has(sigla);
    const opacidade = escolhida && !ativa && !ligada ? 0.35 : 1;
    // A pill: the asked discipline filled in orange, its path's in the accent's edge.
    tela.caixa(c.x, c.y, w, h, ativa ? '#f1863d' : t.peca, {
      raio: 10, espessura: ligada && !ativa ? 1.5 : 0, borda: 'destaque', tracejada: liberadas.has(sigla), opacidade,
    });
    tela.texto(c.x + 8, c.y + 5, w - 16, sigla, { fonte: 'mono', tamanho: 12, linha: 16, opacidade, cor: ativa ? 'sobre-marca' : 'texto' });
    if (nomes) tela.texto(c.x + 8, c.y + 21, w - 16, c.d.nome, { tamanho: 11, linha: 14, linhas: 2, opacidade, cor: ativa ? 'sobre-marca' : 'texto' });
    tela.texto(c.x + 8, c.y + (nomes ? 49 : 21), w - 16, `${creditos(c.d)}${c.d.anual ? ' · anual' : ''}`, {
      fonte: 'mono', tamanho: 10, linha: 13, cor: ativa ? 'sobre-marca' : 'apoio', opacidade,
    });
  }
  // Trails from what is required to what needs it, bent at 45° in the gap between rows, ending in a
  // dot: solid, dashed (weak) or dotted (a set).
  const tracos: Traco[] = [];
  const pontas: Ponto[] = [];
  for (const r of [...precisa, ...libera]) {
    const de = cartoes.find((c) => c.d.sigla === r.de), para = cartoes.find((c) => c.d.sigla === r.para);
    if (!de || !para) continue;
    const trilha: Ponto[] = [];
    if (Math.abs(de.y - para.y) < 1) {
      const direita = de.x < para.x, yy = de.y + h / 2;
      trilha.push([direita ? de.x + w : de.x, yy], [direita ? para.x : para.x + w, yy]);
    } else {
      const desce = de.y < para.y;
      const x1 = de.x + w / 2, y1 = desce ? de.y + h : de.y, x2 = para.x + w / 2, y2 = desce ? para.y : para.y + h;
      const meio = desce ? y1 + 7 : y1 - 7, s = desce ? 1 : -1, lado = x2 > x1 ? 1 : -1;
      const dobra = Math.min(6, Math.abs(x2 - x1) / 2);
      trilha.push([x1, y1]);
      if (dobra > 0.5) trilha.push([x1, meio - s * dobra], [x1 + lado * dobra, meio], [x2 - lado * dobra, meio], [x2, meio + s * dobra]);
      trilha.push([x2, y2]);
    }
    const fim = trilha.slice(-1).pop();
    if (fim) pontas.push(fim);
    tracos.push({ tipo: 'haloDaSeta', pontos: trilha, cor: t.fundo, espessura: 4, passo: 2 },
      { tipo: r.tipo === 'fraco' ? 'setaFraca' : r.tipo === 'conjunto' ? 'setaConjunto' : 'seta', pontos: trilha, cor: t.destaque, espessura: 1.8, passo: r.tipo === 'fraco' ? 4 : r.tipo === 'conjunto' ? 5 : 1 });
  }
  riscar(tela, q.riscos, v.nativo, tracos);
  for (const p of pontas) tela.circulo(p[0], p[1], 3.5, t.destaque);
  for (const c of cartoes) {
    tela.toque(c.x, c.y, w, h, c === escolhida ? '' : c.d.sigla, `${c.d.sigla}, ${c.d.nome}, ${creditos(c.d)}, ${c.semestre}º semestre`, c === escolhida, 8);
  }
  q.pecas = tela.pecas;
  q.largura = (ROTULO + util) * v.z;
  q.altura = altura * v.z;
  if (escolhida) {
    const tipo = (r: Requisito) => (r.tipo === 'fraco' ? ' (requisito fraco)' : r.tipo === 'conjunto' ? ' (indicação de conjunto)' : '');
    const lista = (rs: Requisito[], nome: (r: Requisito) => string) => {
      let saida = '', anterior = false;
      rs.forEach((r, i) => {
        saida += `${!i ? '' : r.alternativa && anterior ? ' ou ' : ', '}${nome(r)}`;
        anterior = r.alternativa;
      });
      return saida;
    };
    q.filas = [fila(0, {
      a: escolhida.d.sigla, b: escolhida.d.nome, c: `${escolhida.semestre}º semestre · ${creditos(escolhida.d)}${escolhida.d.anual ? ' · anual' : ''}`,
      d: `${precisa.length ? `Precisa de ${lista(precisa, (r) => `${r.de}${tipo(r)}`)}.` : 'Sem requisito dentro da grade.'}${libera.length ? ` Libera ${lista(libera, (r) => r.para)}.` : ''}`,
    })];
  }
  const eletivas = d.optativas?.eletivas ?? 0, livres = d.optativas?.livres ?? 0;
  q.notas = [
    estadoDosRequisitos === 'lendo' ? 'Carregando os requisitos…' : estadoDosRequisitos === 'falhou' ? 'Não consegui carregar os requisitos agora.'
      : requisitos.length ? 'Toque numa disciplina para ver o que ela pede e o que libera.' : 'O JupiterWeb não lista requisitos entre as disciplinas deste curso.',
    eletivas || livres ? `Fora daqui: ${[eletivas ? `${eletivas} optativas eletivas` : '', livres ? `${livres} livres` : ''].filter((s) => s !== '').join(' e ')}.` : '',
    d.parcial && d.ultimo ? `Currículo publicado até o ${d.ultimo}º semestre; os seguintes ainda não saíram.` : '',
  ].filter((s) => s !== '');
}

// ---- The calendar ----------------------------------------------------------------------------

type BlocoDaSemana = {
  coluna: number; inicio: number; fim: number; grupo: string; rotulo: string; titulo: string; codigo: boolean; cor: number; choque: boolean;
};
type Coluna = { dia: string; data: string };
const MESES_CURTOS = Object.freeze(['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']);
/** '2026-11-30' -> '30 nov'. */
const diaCurto = (iso: string) => `${Number(iso.slice(8, 10))} ${item(MESES_CURTOS, Number(iso.slice(5, 7)) - 1) ?? ''}`;
/** 8:00 -> '8h', 21:30 -> '21h30'. */
const horaCurta = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? doisDigitos(m % 60) : ''}`;

/** The week's columns (the weekend only when used) and its timed blocks, clashes marked. */
function blocosDaSemana(v: Vista, itens: ItemDoCalendario[], corDe: (g: string) => number) {
  const { d, datas } = v;
  const inicioDaSemana = d.de ? datas.dias(Number(d.de.slice(0, 4)), Number(d.de.slice(5, 7)), Number(d.de.slice(8, 10))) : 0;
  const colunas: Coluna[] = DIAS.map((dia, i): Coluna => (d.de
    ? { dia: item(DIAS, semanaDoDia(inicioDaSemana + i)) ?? dia, data: isoDoDia(inicioDaSemana + i) } : { dia, data: '' }))
    .filter((c) => (c.dia !== 'sab' && c.dia !== 'dom') || itens.some((x) => (c.data ? x.data === c.data : x.dia === c.dia)));
  const blocos: BlocoDaSemana[] = [];
  const diaInteiro: { coluna: number; rotulo: string; cor: number }[] = [];
  for (const x of itens) {
    const coluna = colunas.findIndex((c) => (c.data ? c.data === x.data : c.dia === x.dia));
    if (coluna < 0) continue;
    if (x.dia_inteiro || !x.inicio || !x.fim) {
      if (!diaInteiro.some((k) => k.coluna === coluna && k.rotulo === x.rotulo)) diaInteiro.push({ coluna, rotulo: x.rotulo, cor: corDe(x.grupo) });
      continue;
    }
    const inicio = minutos(x.inicio), fim = minutos(x.fim);
    if (!(fim > inicio)) continue;
    if (blocos.some((b) => b.grupo === x.grupo && b.coluna === coluna && b.inicio === inicio && b.fim === fim && b.rotulo === x.rotulo)) continue;
    blocos.push({ coluna, inicio, fim, grupo: x.grupo, rotulo: x.rotulo, titulo: x.titulo, codigo: x.tipo === 'aula', cor: corDe(x.grupo), choque: false });
  }
  const choques: string[] = [];
  const nomeDaColuna = (c: Coluna) => `${nomeDoDia(c.dia)}${c.data ? ` ${Number(c.data.slice(8, 10))}` : ''}`;
  colunas.forEach((c, coluna) => {
    const doDia = blocos.filter((b) => b.coluna === coluna).sort((a, b) => a.inicio - b.inicio);
    doDia.forEach((b, i) => doDia.slice(i + 1).filter((o) => o.inicio < b.fim).forEach((o) => {
      b.choque = true;
      o.choque = true;
      choques.push(`Choque ${nomeDaColuna(c)}, ${hora(o.inicio)}–${hora(Math.min(b.fim, o.fim))}: ${b.rotulo} × ${o.rotulo}`);
    }));
  });
  return { colunas, blocos, diaInteiro, choques, nomeDaColuna };
}

/**
 * The week: days across, and only the bands that have a class, each start time a band; a dotted cut
 * stands for a long empty stretch. A block is its group's color and corner, and its sigla.
 */
function semana(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[], corDe: (g: string) => number): number {
  const { t, largura } = v;
  const { colunas, blocos, diaInteiro, choques } = blocosDaSemana(v, itens, corDe);
  if (!blocos.length && !diaInteiro.length) {
    q.estado = 'sumiu';
    return 0;
  }
  const EIXO = 40, ALTO = 52, tela = novaTela(v.z, t);
  const coluna = (largura - EIXO) / colunas.length;
  const hoje = isoDoDia(v.hoje), diaDeHoje = item(DIAS, semanaDoDia(v.hoje)) ?? '';
  colunas.forEach((c, i) => tela.texto(EIXO + i * coluna, 0, coluna, c.data ? `${c.dia} ${Number(c.data.slice(8, 10))}` : c.dia, {
    fonte: 'mono', tamanho: 12, linha: 18, alinhar: 'center', cor: (c.data ? c.data === hoje : c.dia === diaDeHoje) ? 'destaque' : 'apoio',
  }));
  let y = 26, filas = 0;
  colunas.forEach((_, i) => diaInteiro.filter((k) => k.coluna === i).forEach((k, n) => {
    const m = matiz(k.cor, t);
    tela.caixa(EIXO + i * coluna + 2, y + n * 22, coluna - 4, 20, m.fundo, { raio: m.redondo ? 10 : 5 });
    tela.texto(EIXO + i * coluna + 7, y + 2 + n * 22, coluna - 12, k.rotulo, { tamanho: 10, linha: 16, cor: m.texto });
    filas = Math.max(filas, n + 1);
  }));
  if (filas) y += filas * 22 + 6;
  const inicios = [...new Set(blocos.map((b) => b.inicio))].sort((a, b) => a - b);
  let fimAntes = -1;
  for (const inicio of inicios) {
    const daFaixa = blocos.filter((b) => b.inicio === inicio);
    if (fimAntes >= 0) {
      // A long empty stretch is a dotted cut; a short one, a plain gap.
      if (inicio - fimAntes >= 90) for (let x = EIXO; x < largura - 4; x += 5) tela.circulo(x, y + 4, 0.9, t.apoio);
      y += 8;
    }
    tela.caixa(EIXO - 2, y, largura - EIXO + 2, ALTO, t.peca, { raio: 16 });
    tela.texto(0, y + 6, EIXO - 8, horaCurta(inicio), { fonte: 'mono', tamanho: 11, linha: 16, cor: 'apoio' });
    colunas.forEach((_, i) => {
      const aqui = daFaixa.filter((b) => b.coluna === i);
      const parte = coluna / Math.max(1, aqui.length);
      aqui.forEach((b, k) => {
        const m = matiz(b.cor, t);
        const l = Math.min(parte - 6, 58), a = ALTO - 8;
        const x = EIXO + i * coluna + k * parte + (parte - l) / 2, yy = y + 4;
        tela.caixa(x, yy, l, a, m.fundo, { raio: m.redondo ? Math.min(l, a) / 2 : 9 });
        // The sigla split after its letters (MAC / 0110), or a label in two lines.
        const partes = b.codigo && /^[A-Z]{3}\d{4}$/.test(b.rotulo) ? [b.rotulo.slice(0, 3), b.rotulo.slice(3)] : [b.rotulo];
        if (partes.length === 2) partes.forEach((s, n) => tela.texto(x, yy + a / 2 - 13 + n * 13, l, s, { fonte: 'mono', tamanho: 11, linha: 13, alinhar: 'center', cor: m.texto }));
        else tela.texto(x + 4, yy + 4, l - 8, b.rotulo, { tamanho: 10, linha: 13, linhas: 3, alinhar: 'center', cor: m.texto });
        if (b.choque) tela.contorno(x - 2, yy - 2, l + 4, a + 4, 'texto', 1.5, { raio: m.redondo ? Math.min(l, a) / 2 + 2 : 11, tracejada: true });
      });
    });
    fimAntes = Math.max(fimAntes, ...daFaixa.map((b) => b.fim));
    y += ALTO;
  }
  q.pecas = tela.pecas;
  q.largura = largura * v.z;
  q.altura = y * v.z;
  q.avisos = choques;
  return blocos.filter((b) => b.codigo).reduce((s, b) => s + b.fim - b.inicio, 0);
}

/** More than three disciplines: one day at a time, its classes in the agenda's format. */
function diaPorVez(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[], corDe: (g: string) => number): number {
  const { colunas, blocos, choques, nomeDaColuna } = blocosDaSemana(v, itens, corDe);
  const usadas = colunas.filter((_, i) => blocos.some((b) => b.coluna === i));
  if (!usadas.length) {
    q.estado = 'sumiu';
    return 0;
  }
  const chave = (c: Coluna) => c.data || c.dia;
  const hoje = isoDoDia(v.hoje), diaDeHoje = item(DIAS, semanaDoDia(v.hoje)) ?? '';
  const atual = usadas.find((c) => chave(c) === v.escolha) ?? usadas.find((c) => (c.data ? c.data === hoje : c.dia === diaDeHoje)) ?? usadas[0];
  q.chips = usadas.map((c, i) => fila(i, { a: c.dia, acao: chave(c), ativa: c === atual, rotulo: nomeDaColuna(c) }));
  const indice = colunas.indexOf(atual);
  q.filas = blocos.filter((b) => b.coluna === indice).sort((a, b) => a.inicio - b.inicio).map((b, i) => fila(i, {
    tipo: 'aula', a: hora(b.inicio), b: b.codigo && b.titulo ? b.titulo : b.rotulo,
    c: `até ${hora(b.fim)}${b.codigo && b.titulo ? ` · ${b.rotulo}` : ''}${b.choque ? ' · choca com outra' : ''}`, cor: matiz(b.cor, v.t).borda,
  }));
  q.avisos = choques;
  return blocos.filter((b) => b.codigo).reduce((s, b) => s + b.fim - b.inicio, 0);
}

/**
 * The month: the answer's day a square in orange, the other days with something round and light,
 * Sunday first; under it a short list, the answer's first.
 */
function mes(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[]): void {
  const { d, t, datas, largura } = v;
  const numero = (iso: string) => datas.dias(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10)));
  const de = d.de ? numero(d.de) : v.hoje, ate = d.ate ? numero(d.ate) : de + 30;
  const pedido = v.p.itens.split(',').filter((x) => x !== '');
  const daResposta = itens.filter((x) => x.id === pedido[0]);
  const dias = new Set(itens.map((x) => x.data ?? '')), dela = new Set(daResposta.map((x) => x.data ?? ''));
  const celula = (largura - 8) / 7, tela = novaTela(v.z, t), ALTO = 40;
  ['d', 's', 't', 'q', 'q', 's', 's'].forEach((n, i) => tela.texto(4 + i * celula, 0, celula, n, { fonte: 'mono', tamanho: 12, linha: 18, alinhar: 'center', cor: 'apoio' }));
  // Sunday first: Monday is 0 in `semanaDoDia`.
  const domingo = (dia: number) => (semanaDoDia(dia) + 1) % 7;
  let y = 26;
  for (let s = de - domingo(de); s <= ate; s += 7) {
    for (let i = 0; i < 7; i++) {
      const dia = s + i, iso = isoDoDia(dia);
      if (dia < de || dia > ate) continue;
      const cx = 4 + i * celula + celula / 2, cy = y + ALTO / 2, r = Math.min(17, celula / 2 - 2);
      const resposta = dela.has(iso), marcado = !resposta && dias.has(iso);
      if (resposta) tela.caixa(cx - r, cy - r, 2 * r, 2 * r, '#f1863d', { raio: 9 });
      else if (marcado) tela.circulo(cx, cy, r, t.escuro ? tinta(t.destaque, 0.24, t.fundo) : tinta(t.destaque, 0.12, t.fundo));
      tela.texto(cx - r, cy - 9, 2 * r, String(Number(iso.slice(8, 10))), {
        tamanho: 14, linha: 18, alinhar: 'center', fonte: dia === v.hoje ? 'titulo' : 'corpo',
        cor: resposta ? 'sobre-marca' : dia === v.hoje ? 'destaque' : 'texto',
      });
    }
    y += ALTO;
  }
  q.pecas = tela.pecas;
  q.largura = largura * v.z;
  q.altura = y * v.z;
  const porData = (a: ItemDoCalendario, b: ItemDoCalendario) => ((a.data ?? '') < (b.data ?? '') ? -1 : (a.data ?? '') > (b.data ?? '') ? 1 : 0);
  const lista = [...daResposta.sort(porData), ...itens.filter((x) => x.id !== pedido[0]).sort(porData)].slice(0, 4);
  q.filas = lista.map((x, i) => fila(i, { tipo: 'item', a: x.data ? diaCurto(x.data) : '', b: x.titulo, ativa: x.id === pedido[0] }));
}

/** The agenda: the date in mono on a day's first row, the title beside it, no box. */
function agenda(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[]): void {
  const vistos = new Map<string, FilaDoWidget>();
  const porData = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  const hoje = isoDoDia(v.hoje);
  let ultimoDia = '';
  const ordem = [...itens].filter((x) => !!x.data)
    .sort((a, b) => porData(a.data ?? '', b.data ?? '') || Number(!a.dia_inteiro) - Number(!b.dia_inteiro) || porData(a.inicio ?? '', b.inicio ?? ''));
  for (const x of ordem) {
    const data = x.data ?? '';
    const chave = `${x.id}|${x.inicio ?? ''}`;
    const visto = vistos.get(chave);
    // A span of days is one row: "até" its last.
    if (visto && x.dia_inteiro) {
      visto.c = [`até ${diaCurto(data)}`, ...visto.c.split(' · ').filter((s) => s !== '' && !s.startsWith('até '))].join(' · ');
      continue;
    }
    const aula = x.tipo === 'aula';
    const site = /^https?:\/\/([^/?#\s]+)\S*$/i.exec(x.url ?? '');
    const linha = fila(q.filas.length, {
      tipo: 'item', a: data !== ultimoDia ? diaCurto(data) : '', ativa: data === hoje,
      b: aula ? `${x.rotulo} ${x.titulo}` : x.titulo,
      c: [x.dia_inteiro || !x.inicio ? '' : `${x.inicio}–${x.fim ?? ''}`, x.local ?? '', aula ? '' : x.detalhe].filter((s) => s !== '').join(' · '),
      link: site ? x.url ?? '' : '', d: site ? site[1] : '',
    });
    ultimoDia = data;
    vistos.set(chave, linha);
    q.filas.push(linha);
  }
}

function calendario(q: QuadroDoWidget, v: Vista): void {
  const { d } = v;
  const itens = d.itens ?? [], grupos = d.grupos ?? [];
  const visao = d.visao ?? v.p.visao;
  if (!itens.length) {
    q.estado = 'sumiu';
    return;
  }
  const corDe = (g: string) => Math.max(0, grupos.findIndex((x) => x.chave === g));
  const disciplinas = grupos.filter((g) => g.tipo === 'aula').length;
  let aula = 0;
  if (visao === 'mes') mes(q, v, itens);
  else if (visao === 'agenda') agenda(q, v, itens);
  else if (disciplinas > 3) aula = diaPorVez(q, v, itens, corDe);
  else aula = semana(q, v, itens, corDe);
  const periodo = d.de ? (d.ate ? `${diaMes(d.de)} a ${diaMes(d.ate)}` : diaMes(d.de)) : '';
  const nomeDoMes = d.de ? item(MESES, Number(d.de.slice(5, 7)) - 1) ?? '' : '';
  q.titulo = visao === 'mes' && d.de ? `${nomeDoMes.slice(0, 1).toUpperCase()}${nomeDoMes.slice(1)} de ${d.de.slice(0, 4)}`
    : !d.de ? 'Grade horária' : visao === 'agenda' ? `Agenda · ${periodo}` : `Semana · ${periodo}`;
  const eventos = new Set(itens.filter((x) => x.tipo === 'evento').map((x) => x.id)).size;
  q.detalhe = [aula ? `${duracao(aula)} de aula${d.de ? '' : ' por semana'}` : '', eventos ? `${eventos} evento${eventos > 1 ? 's' : ''}` : ''].filter((s) => s !== '').join(' · ');
  q.fonte = (d.fontes ?? []).join(' · ');
  q.avisos = [...q.avisos, ...(d.avisos ?? [])];
}

// ---- The frame -------------------------------------------------------------------------------

/** The frame's title, the failure text and the room held while the data comes, by type. */
function moldura(q: QuadroDoWidget, p: PedidoDeWidget, largura: number, z: number): void {
  const por = (titulo: string, falha: string, reserva = 120) => {
    q.titulo = titulo;
    q.falha = falha;
    q.reserva = reserva * z;
  };
  if (p.tipo === 'mapa') {
    por('Trajeto', 'Não consegui carregar o mapa agora.', Math.min(340, largura / 1.5));
    q.detalhe = p.linha ? `linha ${p.linha}` : '';
    q.fonte = 'Mapa © OpenStreetMap';
  } else if (p.tipo === 'lugar') por('Onde fica', 'Não consegui consultar o mapa agora.');
  else if (p.tipo === 'sala') por('Onde é a aula', 'Não consegui consultar o USPolis agora.');
  else if (p.tipo === 'avaliacao') {
    por('Avaliação de alunos', 'Não consegui abrir o USP Avalia agora.');
    q.detalhe = 'USP Avalia';
    q.fonte = 'USP Avalia · opinião de alunos';
  } else if (p.tipo === 'onibus') por('Próximos ônibus', 'Não consegui atualizar os horários. Toque em atualizar para tentar novamente.', 72);
  else if (p.tipo === 'curriculo') por('Grade curricular', 'Não consegui consultar o JupiterWeb agora.', 160);
  else if (p.tipo === 'cardapio') por('Cardápio', 'Não consegui consultar o cardápio agora.', 160);
  else por(p.visao === 'mes' ? 'Mês' : p.visao === 'agenda' ? 'Agenda' : 'Semana', 'Não consegui carregar o calendário agora.', 160);
}

/**
 * One widget, ready to draw. `estado` is its reading's: 'lendo', 'pronto', 'sumiu' (the reference is
 * gone: nothing is drawn) or 'falhou'. `escolha` is what the person picked in it (a turma, a course,
 * a discipline); `nativo` draws strokes as dots. `agora` is ms since the epoch, `offset` the zone's minutes.
 */
export function quadroDoWidget(p: PedidoDeWidget, estado: string, buscando: boolean, dados: DadosDoWidget | null, requisitos: Requisito[],
  estadoDosRequisitos: string, escolha: string, largura: number, altura: number, z: number, tema: string, nativo: boolean, agora: number,
  offset: number, datas: Datas): QuadroDoWidget {
  const q = quadroVazio(p.chave, estado, z);
  q.tipo = p.tipo;
  moldura(q, p, largura, z);
  if (estado !== 'pronto') return q;
  const v: Vista = {
    p, d: dados ?? vazia, largura, altura, z, t: temaDe(tema), nativo, escolha, agora, buscando,
    hoje: Math.floor((agora + offset * 60000) / 86400000), datas,
    minuto: Math.floor((((agora + offset * 60000) / 60000) % 1440 + 1440) % 1440),
  };
  if (p.tipo === 'mapa') mapa(q, v);
  else if (p.tipo === 'lugar') lugar(q, v);
  else if (p.tipo === 'sala') sala(q, v);
  else if (p.tipo === 'avaliacao') avaliacao(q, v);
  else if (p.tipo === 'onibus') onibus(q, v);
  else if (p.tipo === 'curriculo') curriculo(q, v, requisitos, estadoDosRequisitos);
  else if (p.tipo === 'cardapio') cardapio(q, v);
  else calendario(q, v);
  return q;
}
