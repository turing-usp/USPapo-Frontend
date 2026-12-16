// The answer's widgets: each reference's data (GET /api/widget/{tipo}) laid out as a display list
// (docs/interface.md, "Widgets"). Contract draws it the same way on every host (ui/widgets.contract):
// `pecas` at absolute positions (a week, a month, a map's pins, a curriculum's cards), `filas` in the
// flow (what wraps). Colors leave here as opaque #RRGGBB, as the web takes no other runtime color:
// the palette's tints are mixed over the page color. Text and borders
// name a role instead (`texto`, `apagado`, `destaque`, `fundo`, `linha`): there those must be one of a known few. Every size is multiplied by `z`, the viewer's zoom.
import type {
  DadosDoWidget, DisciplinaAvaliada, DisciplinaDoCurriculo, FilaDoWidget, GrupoDoCalendario, ItemDoCalendario,
  LinhaDaParada, PecaDoWidget, PedidoDeWidget, PontoDoLugar, QuadroDoWidget, Requisito, RiscoDoWidget, TurmaDaSala,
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

const TIPOS = ' mapa onibus calendario grade lugar curriculo sala avaliacao ';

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
      linha: c('linha'), de: c('de'), ate: c('ate'), origem: c('origem'), destino: c('destino'),
      linhas: c('linhas'), paradas: c('paradas'),
      visao: grade || (visao !== 'mes' && visao !== 'agenda') ? 'semana' : visao,
      itens: grade ? c('turmas').split(',').filter((p) => p !== '').map((p) => `a:${p}`).join(',') : c('itens'),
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

type Tema = { escuro: boolean; fundo: string; texto: string; destaque: string; apagado: string };
function temaDe(nome: string): Tema {
  const escuro = nome !== 'claro';
  const fundo = nome === 'oled' ? '#000000' : escuro ? '#272830' : '#ededf5';
  const texto = escuro ? '#ffffff' : '#272830';
  return { escuro, fundo, texto, destaque: escuro ? '#f1863d' : '#0660a2', apagado: tinta(texto, 0.72, fundo) };
}

/** A calendar group's hue: the edge whole, the block at a lower opacity (AA for its text). */
function matiz(cor: number, t: Tema): { borda: string; fundo: string } {
  const claro: [string, number][] = [['#f1863d', 0.4], ['#0660a2', 0.3], ['#ffbf00', 0.55], ['#6d737c', 0.22], ['#2b4e72', 0.3]];
  const escuro: [string, number][] = [['#f1863d', 0.4], ['#0660a2', 0.55], ['#ffbf00', 0.3], ['#ededf5', 0.22], ['#6d737c', 0.25]];
  const [borda, a] = item(t.escuro ? escuro : claro, cor % 5) ?? ['#f1863d', 0.4];
  return { borda, fundo: tinta(borda, a, t.fundo) };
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
};

const vazia: DadosDoWidget = Object.freeze({
  rota: null, embarque: null, desembarque: null, origem: null, destino: null, parada: null, atualizado_em: null, api_falhou: null, linhas: null,
  visao: null, de: null, ate: null, grupos: null, itens: null, fontes: null, avisos: null, pontos: null, codigo: null, nome: null, unidade: null,
  duracao: null, desde: null, parcial: null, ultimo: null, semestres: null, optativas: null, sigla: null, periodo: null, turmas: null,
  predios_lista: null, disciplinas: null, sem_avaliacao: null, fonte: null,
});

function quadroVazio(chave: string, estado: string, z: number): QuadroDoWidget {
  return {
    chave, tipo: '', estado, z, titulo: '', detalhe: '', fonte: '', falha: '', reserva: 120 * z, cabeca: '', sub: '', largura: 0, altura: 0,
    mapa: false, mx: 0, my: 0, ml: 0, ma: 0, metros: 1, pecas: [], riscos: [], chips: [], filas: [], legenda: [], notas: [], avisos: [], link: '',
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
  const pe = (de: Ponto, ate: Ponto) => tracos.push({ tipo: 'pe', pontos: [de, ate], cor: t.apagado, espessura: 2, passo: 5 });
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
  q.legenda = [fila(0, { tipo: 'cheio', a: 'embarque', cor: t.destaque }), fila(1, { tipo: 'anel', a: 'desembarque', cor: t.destaque })];
  if (destino) q.legenda.push(fila(2, { tipo: 'cheio', a: 'destino', cor: t.texto }));
  q.legenda.push(fila(3, { tipo: 'pe', a: 'a pé', cor: t.apagado }));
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
    const r = varios ? 9 : 6;
    tela.circulo(p[0], p[1], 15, t.destaque, { opacidade: 0.22 });
    tela.circulo(p[0], p[1], r + 1, t.fundo);
    tela.circulo(p[0], p[1], r - 1, t.destaque);
    if (varios) tela.texto(p[0] - 9, p[1] - 7, 18, String(i + 1), { fonte: 'mono', tamanho: 11, linha: 14, cor: 'fundo', alinhar: 'center' });
    else etiquetaDoPino(tela, v, p, p[1] - 10, a.nome, { tamanho: 13, linha: 18 });
    q.filas.push(fila(i, {
      numero: varios ? i + 1 : 0, a: a.nome, cor: t.destaque,
      quesitos: a.pontos.filter((x) => x.rotulo !== a.nome).map((x, k) => ({ id: k, nome: x.rotulo, valor: x.detalhe, desvio: '', barra: 0, neutra: false })),
    }));
  });
  q.pecas = tela.pecas;
  const unico = (d.pontos ?? []).length === 1;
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
  q.detalhe = d.sigla ?? v.p.sigla;
  q.fonte = `USPolis${d.periodo ? ` · ${d.periodo}` : ''}`;
  q.cabeca = d.nome ?? '';
  if (turmas.length > 1) {
    q.chips = turmas.map((x, i) => fila(i, { a: rotuloDaTurma(x.codigo), acao: x.codigo, ativa: x === atual,
      rotulo: `Turma ${rotuloDaTurma(x.codigo)}${x.professores[0] ? `, ${x.professores[0]}` : ''}` }));
  }
  const predios = new Map<string, { ponto: Ponto; salas: string[] }>();
  for (const h of atual.horarios) {
    const onde = (d.predios_lista ?? []).find((x) => x.nome === h.predio);
    if (!h.predio || !h.sala || !onde) continue;
    const predio = predios.get(h.predio) ?? { ponto: projetar(onde.lat, onde.lon), salas: [] };
    if (!predio.salas.includes(h.sala)) predio.salas.push(h.sala);
    predios.set(h.predio, predio);
  }
  if (predios.size) {
    const altura = Math.min(260, v.largura / 1.6);
    const naTela = comMapa(q, v, altura, enquadrar([...predios.values()].map((x) => x.ponto), v.largura / altura, 500));
    const tela = novaTela(v.z, t);
    for (const [nome, x] of predios) {
      const p = naTela(x.ponto);
      tela.circulo(p[0], p[1], 11, t.destaque, { opacidade: 0.22 });
      tela.circulo(p[0], p[1], 7, t.fundo);
      tela.circulo(p[0], p[1], 5, t.destaque);
      etiquetaDoPino(tela, v, p, p[1] - 16, nome, { fonte: 'titulo', tamanho: 13, linha: 18 });
      etiquetaDoPino(tela, v, p, p[1] + 2, x.salas.join(', '), { fonte: 'mono', tamanho: 11, linha: 14, cor: 'apagado' });
    }
    q.pecas = tela.pecas;
  }
  q.sub = atual.professores.join(', ');
  q.filas = atual.horarios.map((h, i) => fila(i, {
    a: h.dia ? nomeDoDia(h.dia) : '—', b: h.inicio && h.fim ? `${h.inicio}–${h.fim}` : h.inicio || h.fim,
    c: h.sala ?? '', d: h.sala ? (h.predio ? ` · ${h.predio}` : '') : 'sala ainda não alocada',
  }));
  q.notas = [...(atual.horarios.length ? [] : ['Sem horário publicado no USPolis.']), 'A sala pode mudar durante o semestre: vale conferir no dia.'];
}

const nota = (n: number) => n.toFixed(1).replace('.', ',');

function avaliacao(q: QuadroDoWidget, v: Vista): void {
  const { d, t } = v;
  const disciplinas = d.disciplinas ?? [];
  const pedida = v.escolha || v.p.ficha;
  const atual: DisciplinaAvaliada | undefined = disciplinas.find((x) => String(x.ficha) === pedida) ?? disciplinas[0];
  if (!atual) {
    q.estado = 'sumiu';
    return;
  }
  q.cabeca = d.nome ?? '';
  q.sub = d.unidade ?? '';
  q.filas = disciplinas.map((x, i) => {
    const m = /^(.*?)\s+-\s+([A-Z0-9]{3}\d{4})$/.exec(x.nome.trim());
    const [nome, sigla] = m ? [m[1], m[2]] : [x.nome.trim(), ''];
    const ativa = x === atual;
    const votos = x.votos;
    return fila(i, {
      a: nome, acao: String(x.ficha), ativa, valor: nota(x.nota), barra: Math.max(0, Math.min(1, x.nota / 10)),
      b: [sigla, votos !== null ? `${votos} ${votos === 1 ? 'voto' : 'votos'}` : '', votos !== null && votos <= 2 ? 'poucos votos' : ''].filter((s) => s !== '').join(' · '),
      rotulo: `${nome}${sigla ? ` (${sigla})` : ''}: média ${nota(x.nota)} de 10, ${votos ?? 'alguns'} votos`,
      cor: ativa ? t.destaque : tinta(t.texto, 0.45, t.fundo),
      quesitos: ativa ? x.quesitos.map((y, k) => ({
        id: k, nome: y.nome, valor: nota(y.media), desvio: y.desvio ? ` ±${nota(y.desvio)}` : '', barra: Math.max(0, Math.min(1, y.media / 10)),
        neutra: y.nome === 'Dificuldade',
      })) : [],
    });
  });
  const sem = d.sem_avaliacao ?? 0;
  q.notas = [`Opinião de alunos no USP Avalia, não é avaliação oficial da USP.${sem ? ` Mais ${sem} ${sem === 1 ? 'disciplina' : 'disciplinas'} sem nenhum voto.` : ''}`];
  q.link = /^https:\/\//.test(d.fonte ?? '') ? d.fonte ?? '' : '';
}

function onibus(q: QuadroDoWidget, v: Vista): void {
  const { d, t, agora, datas, buscando } = v;
  const faltam = (iso: string) => Math.max(0, Math.round((datas.ms(iso) - agora) / 60000));
  const porVir = (l: LinhaDaParada) => l.chegadas.filter((c) => datas.ms(c.instante) >= agora - 60000);
  const linhas = d.linhas ?? [];
  q.detalhe = d.parada ?? '';
  q.filas = linhas.map((l, i) => {
    const [primeira, ...depois] = porVir(l);
    const situacao = l.situacao === 'sem_servico' ? 'não opera agora' : l.situacao === 'sem_passagem' ? 'não passa mais hoje' : 'sem horário agora';
    const vivo = !!primeira && primeira.ao_vivo && !buscando;
    const seguintes = depois.map((c) => `${Math.max(1, faltam(c.instante))} min (${buscando ? 'atualizando' : c.ao_vivo ? 'ao vivo' : 'agendado'})`);
    const m = primeira ? faltam(primeira.instante) : 0;
    return fila(i, {
      a: l.linha, b: `para ${l.sentido}`, ativa: l.busp, vivo, cor: vivo ? t.destaque : t.texto,
      c: [seguintes.length ? `depois em ${juntar(seguintes)}` : '', l.intervalo_min ? `a cada ${l.intervalo_min} min` : ''].filter((s) => s !== '').join(' · '),
      valor: primeira ? (m <= 0 ? 'agora' : `${m} min`) : '',
      nota: !primeira ? situacao : buscando ? 'atualizando' : primeira.ao_vivo ? 'ao vivo' : `agendado ${primeira.instante.slice(11, 16)}`,
    });
  });
  const chegadas = linhas.flatMap(porVir);
  const vivas = chegadas.some((c) => c.ao_vivo), agendadas = chegadas.some((c) => !c.ao_vivo);
  const origem = vivas && agendadas ? 'Ao vivo e agendados · SPTrans' : vivas ? 'Ao vivo · SPTrans' : agendadas ? 'Horários agendados · SPTrans' : 'Sem próximas chegadas';
  q.fonte = buscando ? 'Consultando a SPTrans…'
    : `${origem}${d.api_falhou ? ' · consulta ao vivo indisponível' : ''} · atualizado ${(d.atualizado_em ?? '').slice(11, 16)}`;
  q.notas = ['O cartão é atualizado; o texto acima registra a consulta original.'];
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
    tela.texto(0, y, ROTULO - 8, `${s.numero}º`, { fonte: 'titulo', tamanho: 18, linha: 26 });
    tela.texto(0, y + 26, ROTULO - 4, `${s.creditos} cr`, { fonte: 'mono', tamanho: 10, linha: 13, cor: 'apagado' });
    y += Math.max(1, Math.ceil(s.disciplinas.length / colunas)) * (h + VAO) - VAO + 14;
  }
  const altura = Math.max(0, y - 14);
  const creditos = (x: DisciplinaDoCurriculo) => (x.trabalho ? `${x.aula} + ${x.trabalho} trab.` : `${x.aula} créd.`);
  const escolhida = cartoes.find((c) => c.d.sigla === v.escolha);
  const precisa = escolhida ? requisitos.filter((r) => r.para === escolhida.d.sigla) : [];
  const libera = escolhida ? requisitos.filter((r) => r.de === escolhida.d.sigla) : [];
  const ligadas = new Set([...precisa.map((r) => r.de), ...libera.map((r) => r.para)]);
  const liberadas = new Set(libera.map((r) => r.para));
  const comRelacao = new Set(requisitos.flatMap((r) => [r.de, r.para]));
  for (const c of cartoes) {
    const { sigla } = c.d;
    const ativa = c === escolhida, ligada = ligadas.has(sigla);
    const opacidade = escolhida && !ativa && !ligada ? 0.35 : 1;
    tela.caixa(c.x, c.y, w, h, ativa ? tinta(t.destaque, 0.16, t.fundo) : tinta(t.texto, 0.045, t.fundo), {
      raio: 8, espessura: ativa ? 1.5 : 1, borda: ativa || ligada ? 'destaque' : 'linha', tracejada: liberadas.has(sigla), opacidade,
    });
    tela.texto(c.x + 7, c.y + 5, w - 20, sigla, { fonte: 'mono', tamanho: 12, linha: 16, opacidade });
    if (comRelacao.has(sigla)) tela.circulo(c.x + w - 9, c.y + 13, 2.5, tinta(t.destaque, 0.7, t.fundo), { opacidade });
    if (nomes) tela.texto(c.x + 7, c.y + 21, w - 14, c.d.nome, { tamanho: 11, linha: 14, linhas: 2, opacidade: opacidade * 0.85 });
    tela.texto(c.x + 7, c.y + (nomes ? 49 : 21), w - 14, `${creditos(c.d)}${c.d.anual ? ' · anual' : ''}`, { fonte: 'mono', tamanho: 10, linha: 13, cor: 'apagado', opacidade });
  }
  // Arrows from what is required to what needs it: solid, dashed (weak) or dotted (a set).
  const tracos: Traco[] = [];
  for (const r of [...precisa, ...libera]) {
    const de = cartoes.find((c) => c.d.sigla === r.de), para = cartoes.find((c) => c.d.sigla === r.para);
    if (!de || !para) continue;
    const curva: Ponto[] = [];
    const ponta: Ponto[] = [];
    if (Math.abs(de.y - para.y) < 1) {
      const direita = de.x < para.x;
      const yy = de.y + h / 2, fim = direita ? para.x : para.x + w, s = direita ? -5 : 5;
      curva.push([direita ? de.x + w : de.x, yy], [fim, yy]);
      ponta.push([fim + s, yy - 5], [fim, yy], [fim + s, yy + 5]);
    } else {
      const desce = de.y < para.y;
      const x1 = de.x + w / 2, y1 = desce ? de.y + h : de.y, x2 = para.x + w / 2, y2 = desce ? para.y : para.y + h;
      const meio = (y1 + y2) / 2, s = desce ? -5 : 5;
      for (let k = 0; k <= 24; k++) {
        const u = k / 24, i = 1 - u;
        const a = i * i * i + 3 * i * i * u, b = 3 * i * u * u + u * u * u;
        curva.push([a * x1 + b * x2, i * i * i * y1 + 3 * i * u * meio + u * u * u * y2]);
      }
      ponta.push([x2 - 5, y2 + s], [x2, y2], [x2 + 5, y2 + s]);
    }
    const tipoDaSeta = r.tipo === 'fraco' ? 'setaFraca' : r.tipo === 'conjunto' ? 'setaConjunto' : 'seta';
    tracos.push({ tipo: 'haloDaSeta', pontos: curva, cor: t.fundo, espessura: 4, passo: 2 },
      { tipo: tipoDaSeta, pontos: curva, cor: t.destaque, espessura: 1.8, passo: r.tipo === 'fraco' ? 4 : r.tipo === 'conjunto' ? 5 : 1 },
      { tipo: 'seta', pontos: ponta, cor: t.destaque, espessura: 1.8, passo: 1 });
  }
  riscar(tela, q.riscos, v.nativo, tracos);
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
  coluna: number; inicio: number; fim: number; grupo: string; rotulo: string; codigo: boolean; marcas: string[]; cor: number;
  faixa: number; faixas: number; choque: boolean;
};
type Coluna = { dia: string; data: string };

/** The week: days across, time down in proportion, empty stretches folded, clashes side by side. */
function semana(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[], corDe: (g: string) => number): number {
  const { d, t, datas, largura } = v;
  const inicioDaSemana = d.de ? datas.dias(Number(d.de.slice(0, 4)), Number(d.de.slice(5, 7)), Number(d.de.slice(8, 10))) : 0;
  const colunas: Coluna[] = DIAS.map((dia, i): Coluna => (d.de
    ? { dia: item(DIAS, semanaDoDia(inicioDaSemana + i)) ?? dia, data: isoDoDia(inicioDaSemana + i) } : { dia, data: '' }))
    .filter((c) => (c.dia !== 'sab' && c.dia !== 'dom') || itens.some((x) => (c.data ? x.data === c.data : x.dia === c.dia)));
  const nomeDaColuna = (c: Coluna) => `${nomeDoDia(c.dia)}${c.data ? ` ${Number(c.data.slice(8, 10))}` : ''}`;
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
    const aula = x.tipo === 'aula';
    const mesmo = blocos.find((b) => b.grupo === x.grupo && b.coluna === coluna && b.inicio === inicio && b.fim === fim && b.rotulo === x.rotulo);
    if (mesmo) {
      if (aula && x.detalhe && !mesmo.marcas.includes(x.detalhe)) mesmo.marcas.push(x.detalhe);
      continue;
    }
    blocos.push({ coluna, inicio, fim, grupo: x.grupo, rotulo: x.rotulo, codigo: aula, marcas: aula && x.detalhe ? [x.detalhe] : [], cor: corDe(x.grupo), faixa: 0, faixas: 1, choque: false });
  }

  const choques: string[] = [];
  colunas.forEach((c, coluna) => {
    const doDia = blocos.filter((b) => b.coluna === coluna).sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);
    let grupo: BlocoDaSemana[] = [];
    let fimDoGrupo = -1;
    const fechar = () => {
      const faixas = Math.max(...grupo.map((b) => b.faixa)) + 1;
      for (const b of grupo) b.faixas = faixas;
    };
    for (const bloco of doDia) {
      if (grupo.length && bloco.inicio >= fimDoGrupo) {
        fechar();
        grupo = [];
      }
      const abertos = grupo.filter((b) => b.fim > bloco.inicio);
      const ocupadas = new Set(abertos.map((b) => b.faixa));
      while (ocupadas.has(bloco.faixa)) bloco.faixa++;
      for (const outro of abertos) {
        outro.choque = true;
        bloco.choque = true;
        choques.push(`Choque ${nomeDaColuna(c)}, ${hora(bloco.inicio)}–${hora(Math.min(bloco.fim, outro.fim))}: ${outro.rotulo} × ${bloco.rotulo}`);
      }
      grupo.push(bloco);
      fimDoGrupo = Math.max(fimDoGrupo, bloco.fim);
    }
    if (grupo.length) fechar();
  });

  // The axis: 0.7 px a minute over the occupied stretches; an empty one of 90 min or more folds to 14 px.
  const trechos: { de: number; ate: number }[] = [];
  for (const b of [...blocos].sort((a, c) => a.inicio - c.inicio)) {
    const ultimo = trechos.slice(-1).pop();
    if (ultimo && b.inicio <= ultimo.ate) ultimo.ate = Math.max(ultimo.ate, b.fim);
    else trechos.push({ de: b.inicio, ate: b.fim });
  }
  const segmentos: { de: number; ate: number; y: number; px: number }[] = [];
  const pausas: { y: number; a: number }[] = [];
  let alto = 8, antes = -1;
  for (const s of trechos) {
    if (antes >= 0) {
      const vao = s.de - antes, dobra = vao >= 90;
      const tamanho = dobra ? 14 : vao * 0.7;
      if (dobra) pausas.push({ y: alto, a: tamanho });
      segmentos.push({ de: antes, ate: s.de, y: alto, px: tamanho / vao });
      alto += tamanho;
    }
    segmentos.push({ de: s.de, ate: s.ate, y: alto, px: 0.7 });
    alto += (s.ate - s.de) * 0.7;
    antes = s.ate;
  }
  alto = segmentos.length ? alto + 8 : 0;
  if (!alto && !diaInteiro.length) {
    q.estado = 'sumiu';
    return 0;
  }
  const yDe = (m: number) => {
    const s = segmentos.find((x) => m <= x.ate) ?? segmentos.slice(-1).pop();
    return s ? s.y + (Math.min(Math.max(m, s.de), s.ate) - s.de) * s.px : 0;
  };

  const EIXO = 40, tela = novaTela(v.z, t);
  const coluna = (largura - EIXO - 8) / colunas.length;
  const hoje = isoDoDia(v.hoje), diaDeHoje = item(DIAS, semanaDoDia(v.hoje)) ?? '';
  colunas.forEach((c, i) => tela.texto(EIXO + i * coluna, 7, coluna, nomeDaColuna(c), {
    fonte: 'titulo', tamanho: 12, linha: 17, alinhar: 'center', cor: (c.data ? c.data === hoje : c.dia === diaDeHoje) ? 'destaque' : 'apagado',
  }));
  let topo = 24, filas = 0;
  colunas.forEach((_, i) => diaInteiro.filter((k) => k.coluna === i).forEach((k, n) => {
    const m = matiz(k.cor, t);
    tela.caixa(EIXO + i * coluna + 1.5, topo + 2 + n * 20, coluna - 3, 18, m.borda, { raio: 4 });
    tela.caixa(EIXO + i * coluna + 4.5, topo + 2 + n * 20, coluna - 6, 18, m.fundo, { raio: 3 });
    tela.texto(EIXO + i * coluna + 7.5, topo + 4.5 + n * 20, coluna - 10, k.rotulo, { tamanho: 10, linha: 13 });
    filas = Math.max(filas, n + 1);
  }));
  if (filas) topo += filas * 20 + 2;
  const linha = tinta(t.texto, 0.08, t.fundo);
  for (const p of pausas) tela.caixa(EIXO, topo + p.y, largura - EIXO - 8, p.a, tinta(t.texto, 0.04, t.fundo));
  if (alto) colunas.slice(1).forEach((_, i) => tela.caixa(EIXO + (i + 1) * coluna, topo, 1, alto, linha));
  const inicios = [...new Set(blocos.map((b) => b.inicio))].sort((a, b) => a - b);
  const fins = [...new Set(blocos.map((b) => b.fim))].filter((m) => !inicios.includes(m)).sort((a, b) => a - b);
  const marcas: number[] = [];
  for (const m of [...inicios, ...fins]) {
    if (marcas.some((x) => Math.abs(yDe(x) - yDe(m)) < 14)) continue;
    marcas.push(m);
    tela.caixa(EIXO - 4, topo + yDe(m), largura - EIXO - 4, 1, linha);
    tela.texto(0, topo + yDe(m) - 7, EIXO - 7, hora(m), { fonte: 'mono', tamanho: 10, linha: 14, cor: 'apagado', alinhar: 'end' });
  }
  for (const b of blocos) {
    const m = matiz(b.cor, t);
    const faixa = coluna / b.faixas, l = faixa - 3;
    const x = EIXO + b.coluna * coluna + b.faixa * faixa + 1.5, y = topo + yDe(b.inicio) + 1;
    const a = topo + yDe(b.fim) - y - 1;
    tela.caixa(x, y, l, a, m.borda, { raio: 6 });
    tela.caixa(x + 3, y, l - 3, a, m.fundo, { raio: 5 });
    if (b.codigo) {
      // The sigla whole when it fits at 9.5 px (Roboto Mono advances 0.6 em), else split after its letters.
      const inteira = l - 9 >= 7 * 0.6 * 9.5;
      const fonte = Math.max(8, Math.min(12, Math.floor(((l - 9) / ((inteira ? 7 : 4) * 0.6)) * 2) / 2));
      const alt = Math.ceil(fonte * 1.2);
      const cabem = Math.max(1, Math.floor((a - 4) / alt));
      const partes = (inteira ? [b.rotulo] : [b.rotulo.slice(0, 3), b.rotulo.slice(3)]).slice(0, cabem);
      partes.forEach((s, i) => tela.texto(x + 7, y + 2 + i * alt, l - 8, s, { fonte: 'mono', tamanho: fonte, linha: alt }));
      const resta = Math.floor((a - 4 - partes.length * alt) / 12);
      if (b.marcas.length && resta >= 1) {
        tela.texto(x + 7, y + 2 + partes.length * alt, l - 8, juntar(b.marcas.map(rotuloDaTurma)), { fonte: 'mono', tamanho: Math.min(10, fonte), linha: 12, linhas: Math.min(2, resta) });
      }
    } else tela.texto(x + 7, y + 2, l - 9, b.rotulo, { tamanho: 10.5, linha: 13, linhas: Math.max(1, Math.floor((a - 4) / 13)) });
    if (b.choque) tela.contorno(x, y, l, a, 'texto', 1.5, { raio: 6, tracejada: true });
  }
  q.pecas = tela.pecas;
  q.largura = largura * v.z;
  q.altura = (topo + alto) * v.z;
  q.avisos = choques;
  return blocos.filter((b) => b.codigo).reduce((s, b) => s + b.fim - b.inicio, 0);
}

function mes(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[], corDe: (g: string) => number): void {
  const { d, t, datas, largura } = v;
  const numero = (iso: string) => datas.dias(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10)));
  const de = d.de ? numero(d.de) : v.hoje, ate = d.ate ? numero(d.ate) : de + 30;
  const celula = (largura - 16) / 7, tela = novaTela(v.z, t);
  NOMES.forEach((n, i) => tela.texto(8 + i * celula, 0, celula, n, { fonte: 'titulo', tamanho: 12, linha: 17, alinhar: 'center', cor: 'apagado' }));
  let y = 19;
  for (let s = de - semanaDoDia(de); s <= ate; s += 7) {
    tela.caixa(8, y, largura - 16, 1, tinta(t.texto, 0.08, t.fundo));
    let alto = 54;
    for (let i = 0; i < 7; i++) {
      const dia = s + i, x = 8 + i * celula, iso = isoDoDia(dia);
      const doDia = itens.filter((k) => k.data === iso);
      const opacidade = dia >= de && dia <= ate ? 1 : 0.35;
      tela.texto(x + 2, y + 3, celula - 4, String(Number(iso.slice(8, 10))), { fonte: 'mono', tamanho: 10, linha: 13, cor: dia === v.hoje ? 'destaque' : 'apagado', opacidade });
      doDia.slice(0, 2).forEach((k, n) => {
        const m = matiz(corDe(k.grupo), t), topo = y + 18 + n * 14;
        tela.caixa(x + 2, topo, celula - 4, 12, m.borda, { raio: 3, opacidade });
        tela.caixa(x + 4, topo, celula - 6, 12, m.fundo, { raio: 2, opacidade });
        tela.texto(x + 6, topo, celula - 9, k.rotulo, { fonte: k.tipo === 'aula' ? 'mono' : 'corpo', tamanho: 9, linha: 12, opacidade });
      });
      if (doDia.length > 2) {
        tela.texto(x + 2, y + 46, celula - 4, `+${doDia.length - 2}`, { fonte: 'mono', tamanho: 9, linha: 12, cor: 'apagado', opacidade });
        alto = 60;
      }
    }
    y += alto;
  }
  q.pecas = tela.pecas;
  q.largura = largura * v.z;
  q.altura = y * v.z;
}

type LinhaDoDia = { x: ItemDoCalendario; ate: string };

function agenda(q: QuadroDoWidget, v: Vista, itens: ItemDoCalendario[], corDe: (g: string) => number): void {
  const { t, datas } = v;
  const dias = new Map<string, LinhaDoDia[]>(), primeiro = new Map<string, LinhaDoDia>();
  const porData = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  for (const x of [...itens].sort((a, b) => porData(a.data ?? '', b.data ?? ''))) {
    if (!x.data) continue;
    const chave = `${x.id}|${x.inicio ?? ''}`;
    const visto = primeiro.get(chave);
    if (visto && x.dia_inteiro) {
      visto.ate = x.data;
      continue;
    }
    const linha: LinhaDoDia = { x, ate: '' };
    primeiro.set(chave, linha);
    dias.set(x.data, [...(dias.get(x.data) ?? []), linha]);
  }
  const hoje = isoDoDia(v.hoje);
  for (const [data, linhas] of dias) {
    const semanal = semanaDoDia(datas.dias(Number(data.slice(0, 4)), Number(data.slice(5, 7)), Number(data.slice(8, 10))));
    q.filas.push(fila(q.filas.length, { tipo: 'dia', a: `${item(NOMES, semanal) ?? ''}, ${diaMes(data)}`, ativa: data === hoje }));
    const ordem = [...linhas].sort((a, b) => Number(!a.x.dia_inteiro) - Number(!b.x.dia_inteiro) || porData(a.x.inicio ?? '', b.x.inicio ?? ''));
    for (const { x, ate } of ordem) {
      const aula = x.tipo === 'aula';
      const site = /^https?:\/\/([^/?#\s]+)\S*$/i.exec(x.url ?? '');
      q.filas.push(fila(q.filas.length, {
        tipo: 'item', cor: matiz(corDe(x.grupo), t).borda, a: ate ? `até ${diaMes(ate)}` : x.dia_inteiro || !x.inicio ? 'dia todo' : `${x.inicio}–${x.fim ?? ''}`,
        b: aula ? `${x.rotulo} ${x.titulo}` : x.titulo, c: [x.local ?? '', aula ? '' : x.detalhe].filter((s) => s !== '').join(' · '),
        link: site ? x.url ?? '' : '', d: site ? site[1] : '',
      }));
    }
  }
}

function calendario(q: QuadroDoWidget, v: Vista): void {
  const { d, t } = v;
  const itens = d.itens ?? [], grupos = d.grupos ?? [];
  const visao = d.visao ?? v.p.visao;
  if (!itens.length) {
    q.estado = 'sumiu';
    return;
  }
  const corDe = (g: string) => Math.max(0, grupos.findIndex((x) => x.chave === g));
  let aula = 0;
  if (visao === 'mes') mes(q, v, itens, corDe);
  else if (visao === 'agenda') agenda(q, v, itens, corDe);
  else aula = semana(q, v, itens, corDe);
  const periodo = d.de ? (d.ate ? `${diaMes(d.de)} a ${diaMes(d.ate)}` : diaMes(d.de)) : '';
  const nomeDoMes = d.de ? item(MESES, Number(d.de.slice(5, 7)) - 1) ?? '' : '';
  q.titulo = visao === 'mes' && d.de ? `${nomeDoMes.slice(0, 1).toUpperCase()}${nomeDoMes.slice(1)} de ${d.de.slice(0, 4)}`
    : !d.de ? 'Grade horária' : visao === 'agenda' ? `Agenda · ${periodo}` : `Semana · ${periodo}`;
  const eventos = new Set(itens.filter((x) => x.tipo === 'evento').map((x) => x.id)).size;
  q.detalhe = [aula ? `${duracao(aula)} de aula${d.de ? '' : ' por semana'}` : '', eventos ? `${eventos} evento${eventos > 1 ? 's' : ''}` : ''].filter((s) => s !== '').join(' · ');
  q.fonte = (d.fontes ?? []).join(' · ');
  q.legenda = grupos.map((g: GrupoDoCalendario, i) => {
    const m = matiz(i, t), deAula = g.tipo === 'aula', corte = g.nome.indexOf(' ');
    const turmas = [...new Set(itens.filter((x) => x.grupo === g.chave && x.tipo === 'aula').map((x) => x.detalhe))];
    return fila(i, {
      tipo: 'grupo', cor: m.borda, fundo: m.fundo, a: deAula ? `${corte < 0 ? g.nome : g.nome.slice(0, corte)} ${juntar(turmas.map(rotuloDaTurma))}` : '',
      b: deAula ? (corte < 0 ? '' : g.nome.slice(corte + 1)) : g.nome, c: [g.detalhe, g.patrocinado ? 'patrocinado' : ''].filter((s) => s !== '').join(' · '),
    });
  });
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
  };
  if (p.tipo === 'mapa') mapa(q, v);
  else if (p.tipo === 'lugar') lugar(q, v);
  else if (p.tipo === 'sala') sala(q, v);
  else if (p.tipo === 'avaliacao') avaliacao(q, v);
  else if (p.tipo === 'onibus') onibus(q, v);
  else if (p.tipo === 'curriculo') curriculo(q, v, requisitos, estadoDosRequisitos);
  else calendario(q, v);
  return q;
}
