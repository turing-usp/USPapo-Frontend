/**
 * The ```uspapo-calendario``` widget's data and layouts: one calendar for items of any source, each
 * with its group (a discipline, a sponsor's calendar), its time and, when dated, its day.
 *
 *     calendario visao=semana de=2026-10-26 ate=2026-11-01 itens=a:MAC0110:2026247,e:9dcf066450eb383d
 *
 * GET /api/calendario returns the items (the backend expands a turma's weekly classes into the days
 * and reads the events); three views lay them out: the week (a timetable: time running down in
 * proportion, overlapping items side by side, a clash, all-day items in a strip on top), the month
 * (a grid of days) and the agenda (a list by day). A week without `de` has weekdays instead of
 * dates: the timetable of a set of turmas, which is also how the older ```uspapo-grade``` fences
 * (`turmas=MAC0110:2026247,...`) draw. No React Native here, so the tests cover the layouts.
 */
import { DIA_POR_EXTENSO, NOME_DO_DIA, hora, naNo, type Dia } from './grade';
import { buscarDadosDoWidget } from './widgets';

export type Visao = 'semana' | 'mes' | 'agenda';
export type ItemDoCalendario = {
  id: string; tipo: 'aula' | 'evento'; grupo: string;
  /** What the block shows (a sigla, an event's title) and the full name. */
  rotulo: string; titulo: string;
  /** A turma's code, an event's entity. */
  detalhe: string;
  data: string | null; dia: Dia; inicio: string | null; fim: string | null; dia_inteiro: boolean;
  local: string | null; url: string | null;
};
export type GrupoDoCalendario = { chave: string; tipo: 'aula' | 'evento'; nome: string; detalhe: string; patrocinado: boolean };
export type DadosDoCalendario = {
  visao: Visao; de: string | null; ate: string | null; grupos: GrupoDoCalendario[]; itens: ItemDoCalendario[]; fontes: string[];
  /** A source that failed (the rest still shows): what is missing, in words. */
  avisos?: string[];
};

const VISOES: Visao[] = ['semana', 'mes', 'agenda'];

/** A fence's fields as /api/calendario takes them; an older `grade` fence is a week of its turmas. */
export function camposDoCalendario(tipo: string, campos: Record<string, string>): Record<string, string> {
  if (tipo !== 'grade') return campos;
  const itens = (campos.turmas ?? '').split(',').filter(Boolean).map((par) => `a:${par}`).join(',');
  return { visao: 'semana', itens };
}

/** The items behind a reference, or null when none of them exists any more (404). */
export function buscarCalendario(campos: Record<string, string>): Promise<DadosDoCalendario | null> {
  const consulta = ['visao', 'de', 'ate', 'itens'].filter((c) => campos[c]).map((c) => `${c}=${encodeURIComponent(campos[c])}`).join('&');
  return buscarDadosDoWidget<DadosDoCalendario>('/api/calendario', consulta);
}

export const visaoDe = (campos: Record<string, string>): Visao => (VISOES.includes(campos.visao as Visao) ? (campos.visao as Visao) : 'semana');

const minutos = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const ORDEM: Dia[] = ['seg', 'ter', 'qua', 'qui', 'sex', 'sab', 'dom'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

/** '2026-10-27' -> '27/10'. */
export const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** '2026-10-01' -> 'outubro de 2026'. */
export const nomeDoMes = (iso: string) => `${MESES[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
/** The ISO date `n` days after `iso` (dates, not instants: no time zone involved). */
export function somarDias(iso: string, n: number): string {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d + n)).toISOString().slice(0, 10);
}
/** Monday = 0 ... Sunday = 6. */
export const diaDaSemana = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
/** Today in São Paulo, as an ISO date. */
export function hojeIso(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

// ── the week ────────────────────────────────────────────────────────────

/** A column: a weekday, and its date when the week has dates. */
export type Coluna = { dia: Dia; data: string | null };
/** One block: an item's slot. Two items of the same group at the very same slot share it ('T2 e T3'). */
export type Bloco = {
  coluna: number; inicio: number; fim: number; grupo: string; rotulo: string;
  /** A code (a sigla), drawn in Roboto Mono and split to fit; else text that wraps. */
  codigo: boolean;
  /** The items' codes inside the block (turmas). */
  marcas: string[];
  cor: number; faixa: number; faixas: number; choque: boolean;
};
export type GrupoNaSemana = GrupoDoCalendario & { cor: number; marcas: string[] };
export type Choque = { coluna: number; inicio: number; fim: number; rotulos: [string, string] };
export type Marca = { minuto: number; y: number };
export type Semana = {
  colunas: Coluna[]; grupos: GrupoNaSemana[]; blocos: Bloco[]; choques: Choque[];
  /** Items with no time (or spanning days), on top of their column. */
  diaInteiro: { coluna: number; rotulo: string; cor: number }[];
  marcas: Marca[];
  pausas: { y: number; altura: number }[];
  altura: number;
  /** Height of a minute of the day (piecewise: folded stretches are short). */
  y: (minuto: number) => number;
  minutosDeAula: number;
  eventos: number;
};

/**
 * Pixels per minute (42 per hour: a 50-minute class still fits two lines), the folded band, the
 * margin above and below, the shortest empty stretch worth folding, and how close two times on
 * the axis may be (starts win over ends).
 */
export const ESCALA = { pxPorMinuto: 0.7, pausa: 14, folga: 8, pausaMinima: 90, distanciaMarcas: 14 };

export function montarSemana(dados: DadosDoCalendario, escala = ESCALA): Semana {
  const grupos: GrupoNaSemana[] = dados.grupos.map((g, cor) => ({ ...g, cor, marcas: [] }));
  const corDe = (chave: string) => grupos.find((g) => g.chave === chave)?.cor ?? 0;
  for (const item of dados.itens) {
    const grupo = grupos.find((g) => g.chave === item.grupo);
    if (grupo && item.tipo === 'aula' && item.detalhe && !grupo.marcas.includes(item.detalhe)) grupo.marcas.push(item.detalhe);
  }

  // Columns: the week's dates (or the weekdays of a timetable); the weekend only when something is on it.
  const datas = dados.de ? Array.from({ length: 7 }, (_, i) => somarDias(dados.de as string, i)) : null;
  const usada = (dia: Dia, data: string | null) => dados.itens.some((i) => (data ? i.data === data : i.dia === dia));
  const colunas: Coluna[] = (datas
    ? datas.map((data) => ({ dia: ORDEM[diaDaSemana(data)], data }))
    : ORDEM.map((dia) => ({ dia, data: null }))
  ).filter((c) => !['sab', 'dom'].includes(c.dia) || usada(c.dia, c.data));
  const colunaDe = (item: ItemDoCalendario) => colunas.findIndex((c) => (c.data ? c.data === item.data : c.dia === item.dia));

  const blocos: Bloco[] = [];
  const diaInteiro: Semana['diaInteiro'] = [];
  for (const item of dados.itens) {
    const coluna = colunaDe(item);
    if (coluna < 0) continue;
    if (item.dia_inteiro || !item.inicio || !item.fim) {
      if (!diaInteiro.some((d) => d.coluna === coluna && d.rotulo === item.rotulo)) diaInteiro.push({ coluna, rotulo: item.rotulo, cor: corDe(item.grupo) });
      continue;
    }
    const [inicio, fim] = [minutos(item.inicio), minutos(item.fim)];
    if (!(fim > inicio)) continue;
    const mesmo = blocos.find((b) => b.grupo === item.grupo && b.coluna === coluna && b.inicio === inicio && b.fim === fim && b.rotulo === item.rotulo);
    const marca = item.tipo === 'aula' ? item.detalhe : '';
    if (mesmo) {
      if (marca && !mesmo.marcas.includes(marca)) mesmo.marcas.push(marca);
      continue;
    }
    blocos.push({ coluna, inicio, fim, grupo: item.grupo, rotulo: item.rotulo, codigo: item.tipo === 'aula', marcas: marca ? [marca] : [],
      cor: corDe(item.grupo), faixa: 0, faixas: 1, choque: false });
  }

  // Lanes: each block takes the first lane free at its start; a group of overlapping blocks splits the column.
  const choques: Choque[] = [];
  colunas.forEach((_, coluna) => {
    const doDia = blocos.filter((b) => b.coluna === coluna).sort((a, b) => a.inicio - b.inicio || b.fim - a.fim);
    let grupo: Bloco[] = [];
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
        outro.choque = bloco.choque = true;
        choques.push({ coluna, inicio: bloco.inicio, fim: Math.min(bloco.fim, outro.fim), rotulos: [outro.rotulo, bloco.rotulo] });
      }
      grupo.push(bloco);
      fimDoGrupo = Math.max(fimDoGrupo, bloco.fim);
    }
    if (grupo.length) fechar();
  });

  // The time axis: the occupied stretches of the week in proportion; a long empty one folds into a band.
  const trechos: [number, number][] = [];
  for (const b of [...blocos].sort((x, z) => x.inicio - z.inicio)) {
    const ultimo = trechos.at(-1);
    if (ultimo && b.inicio <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], b.fim);
    else trechos.push([b.inicio, b.fim]);
  }
  const segmentos: { de: number; ate: number; y: number; px: number }[] = [];
  const pausas: Semana['pausas'] = [];
  let altura = escala.folga;
  trechos.forEach(([de, ate], i) => {
    if (i > 0) {
      const antes = trechos[i - 1][1];
      const vao = de - antes;
      const dobra = vao >= escala.pausaMinima;
      const tamanho = dobra ? escala.pausa : vao * escala.pxPorMinuto;
      if (dobra) pausas.push({ y: altura, altura: tamanho });
      segmentos.push({ de: antes, ate: de, y: altura, px: tamanho / vao });
      altura += tamanho;
    }
    segmentos.push({ de, ate, y: altura, px: escala.pxPorMinuto });
    altura += (ate - de) * escala.pxPorMinuto;
  });
  altura += escala.folga;
  const y = (minuto: number) => {
    const s = segmentos.find((seg) => minuto <= seg.ate) ?? segmentos.at(-1);
    return s ? s.y + (Math.min(Math.max(minuto, s.de), s.ate) - s.de) * s.px : 0;
  };

  const inicios = [...new Set(blocos.map((b) => b.inicio))].sort((a, b) => a - b);
  const fins = [...new Set(blocos.map((b) => b.fim))].filter((m) => !inicios.includes(m)).sort((a, b) => a - b);
  const marcas: Marca[] = [];
  for (const minuto of [...inicios, ...fins]) {
    const topo = y(minuto);
    if (marcas.every((m) => Math.abs(m.y - topo) >= escala.distanciaMarcas)) marcas.push({ minuto, y: topo });
  }
  marcas.sort((a, b) => a.minuto - b.minuto);

  return {
    colunas, grupos, blocos, choques, diaInteiro, marcas, pausas, altura: segmentos.length ? altura : 0, y,
    minutosDeAula: blocos.filter((b) => b.codigo).reduce((total, b) => total + b.fim - b.inicio, 0),
    eventos: new Set(dados.itens.filter((i) => i.tipo === 'evento').map((i) => i.id)).size,
  };
}

/** 'na segunda (27/10)' or, in a timetable, 'na segunda'. */
const quando = (c: Coluna) => `${naNo(c.dia)} ${DIA_POR_EXTENSO[c.dia]}${c.data ? ` (${diaMes(c.data)})` : ''}`;

/** The week in words, for screen readers. */
export function descreverSemana(semana: Semana): string {
  const faixa = (b: { coluna: number; inicio: number; fim: number }) => `${quando(semana.colunas[b.coluna])}, das ${hora(b.inicio)} às ${hora(b.fim)}`;
  const partes = semana.grupos.map((g) => {
    const blocos = semana.blocos.filter((b) => b.grupo === g.chave).sort((a, b) => a.coluna - b.coluna || a.inicio - b.inicio);
    const dias = semana.diaInteiro.filter((d) => semana.grupos[d.cor]?.chave === g.chave);
    return `${g.nome}: ${[...blocos.map((b) => `${b.codigo ? '' : `${b.rotulo} `}${faixa(b)}`),
      ...dias.map((d) => `${d.rotulo} ${quando(semana.colunas[d.coluna])}, o dia todo`)].join('; ')}`;
  });
  const choques = semana.choques.map((c) => `choque entre ${c.rotulos[0]} e ${c.rotulos[1]} ${faixa(c)}`);
  return `${semana.colunas[0]?.data ? 'Semana' : 'Grade horária'}. ${[...partes, ...choques].join('. ')}.`;
}

export const nomeDaColuna = (c: Coluna) => `${NOME_DO_DIA[c.dia]}${c.data ? ` ${Number(c.data.slice(8, 10))}` : ''}`;

// ── the month and the agenda ────────────────────────────────────────────

export type DiaDoMes = { data: string; doMes: boolean; itens: ItemDoCalendario[] };

/** The weeks (Monday first) covering [de, ate]; days outside it are only placeholders. */
export function montarMes(dados: DadosDoCalendario): DiaDoMes[][] {
  const de = dados.de ?? dados.itens[0]?.data ?? hojeIso();
  const ate = dados.ate ?? somarDias(de, 30);
  const semanas: DiaDoMes[][] = [];
  for (let dia = somarDias(de, -diaDaSemana(de)); dia <= ate; dia = somarDias(dia, 7)) {
    semanas.push(Array.from({ length: 7 }, (_, i) => {
      const data = somarDias(dia, i);
      return { data, doMes: data >= de && data <= ate, itens: dados.itens.filter((it) => it.data === data) };
    }));
  }
  return semanas;
}

/** An agenda row: an item, and its last day when it spans several (the backend sends one item per day). */
export type ItemDaAgenda = ItemDoCalendario & { ate: string | null };

/** The dated items by day, in time order (all-day items first); an item over several days is one row on its first. */
export function montarAgenda(dados: DadosDoCalendario): { data: string; itens: ItemDaAgenda[] }[] {
  const dias = new Map<string, ItemDaAgenda[]>();
  const primeiro = new Map<string, ItemDaAgenda>();
  for (const item of [...dados.itens].sort((a, b) => (a.data ?? '').localeCompare(b.data ?? ''))) {
    if (!item.data) continue;
    const chave = `${item.id}|${item.inicio}`;
    const visto = primeiro.get(chave);
    if (visto && item.dia_inteiro) {
      visto.ate = item.data;
      continue;
    }
    const linha = { ...item, ate: null };
    primeiro.set(chave, linha);
    dias.set(item.data, [...(dias.get(item.data) ?? []), linha]);
  }
  return [...dias.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([data, itens]) => ({
    data, itens: [...itens].sort((a, b) => Number(!a.dia_inteiro) - Number(!b.dia_inteiro) || (a.inicio ?? '').localeCompare(b.inicio ?? '')),
  }));
}

/** 'Ter, 27/10'. */
export const tituloDoDia = (iso: string) => `${NOME_DO_DIA[ORDEM[diaDaSemana(iso)]]}, ${diaMes(iso)}`;
/** '12:30–13:30', 'dia todo' or, over several days, 'até 07/12'. */
export function horarioDe(item: ItemDoCalendario & { ate?: string | null }): string {
  if (item.ate) return `até ${diaMes(item.ate)}`;
  return item.dia_inteiro || !item.inicio ? 'dia todo' : `${item.inicio}–${item.fim}`;
}

/** The frame's title: what the calendar covers. */
export function tituloDoCalendario(dados: DadosDoCalendario): string {
  if (dados.visao === 'mes' && dados.de) return nomeDoMes(dados.de).replace(/^./, (c) => c.toUpperCase());
  if (!dados.de) return 'Grade horária';
  const periodo = dados.ate ? `${diaMes(dados.de)} a ${diaMes(dados.ate)}` : diaMes(dados.de);
  return dados.visao === 'agenda' ? `Agenda · ${periodo}` : `Semana · ${periodo}`;
}
