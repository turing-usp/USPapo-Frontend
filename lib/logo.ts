/**
 * The USPapo mark, still (LogoUSPapo, the icons) and animated (components/MarcaAnimada.tsx).
 *
 * The mark is the Torre do Relógio's two blades, drawn on the Turing manual's grid in 30° isometry
 * (data-manual/malha, "Lâminas"): two frames one module thick in the blades' plane, the front one
 * four modules nearer and two higher (a pure horizontal shift on screen), hiding the back one plus a
 * one-module gap; three ticks on the back blade; the two acute outer corners rounded (0.78 module).
 *
 * Everything is built in the blades' own plane ("face" coordinates i, j, in modules: i grows away
 * from the viewer, j down) out of axis-aligned rectangles, then projected to the screen. One path,
 * filled nonzero: overlapping rectangles merge with no seams.
 *
 * While loading, the blades go around one square (on screen) counterclockwise from opposite corners,
 * a step at a time, and swap places: the tower turning. From any point of that loop the mark can
 * settle back into the logo (`repouso`) or collapse into the answer's cursor (`colapso`); both blend
 * away from the loop as it keeps moving, so nothing stops short. Collapsing also turns the
 * projection upright, so the blades end as the cursor's plain bar. The ticks belong to the still
 * logo: they slide under the gap as the loop leaves it and come back out when the mark settles.
 *
 * The pose functions are worklets: Reanimated runs them on the UI thread every frame.
 */

export type Vetor = [number, number];
/** A rectangle on screen, in modules. */
export type Retangulo = { x: number; y: number; largura: number; altura: number };
/** A rectangle in the blades' plane: i0 < i1, j0 < j1. */
type Ret = { i0: number; j0: number; i1: number; j1: number };

const COS30 = Math.sqrt(3) / 2;
/** Width and height of a blade, and where the front one sits from the back one. */
const LARGURA = 6;
const ALTURA = 14;
const FRENTE: Vetor = [-4, -2];
const ESPESSURA = 1;
const VAO = 1;
/** The manual's rounding of an outer corner (data-manual/manual-idv-turing.md, p.7). */
const RAIO = 0.78;
/** The back blade's ticks: cells at i = 3, rows 3, 6 and 9. */
const TIQUE_I = 3;
const TIQUES = [3, 6, 9];
/** Half the loop's side, along j (vertical on screen): the square is as tall as the blades' shift is wide. */
const MEIO = 2 * COS30;
/** Fraction of each step a blade rests on its corner before moving on. */
const PAUSA = 0.18;
/**
 * Every pose fits in this box: the loop moves the blades MEIO up and down, and turning upright while
 * collapsing widens them a little.
 */
export const CAIXA: Retangulo = { x: -5.3, y: -3 - MEIO - 0.05, largura: 8.77, altura: 17 + 2 * MEIO + 0.1 };

/** Corners of the loop, for a blade's origin, counterclockwise on screen: top left, bottom left, bottom right, top right. */
const CANTOS: Vetor[] = [[0, -MEIO], [0, MEIO], [FRENTE[0], FRENTE[1] + MEIO], [FRENTE[0], FRENTE[1] - MEIO]];
/** The corner each blade reaches first: the back one goes down, the front one goes up. */
const PRIMEIRO_VERSO = 1;
const PRIMEIRO_FRENTE = 3;

function misturar(a: number, b: number, t: number): number {
  'worklet';
  return a + (b - a) * t;
}

function misturarV(a: Vetor, b: Vetor, t: number): Vetor {
  'worklet';
  return [misturar(a[0], b[0], t), misturar(a[1], b[1], t)];
}

function suave(t: number): number {
  'worklet';
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/**
 * Where a blade's origin is at `fase` (in steps). Over the first half step it leaves its place in
 * the logo (the middle of a side) for its first corner; then it moves corner to corner.
 */
function canto(fase: number, primeiro: number): Vetor {
  'worklet';
  if (fase < 0.5) {
    const antes = CANTOS[(primeiro + 3) % 4];
    const depois = CANTOS[primeiro];
    return misturarV(misturarV(antes, depois, 0.5), depois, suave(Math.max(0, fase) / 0.5));
  }
  const passo = Math.floor(fase - 0.5);
  const f = Math.min(1, Math.max(0, (fase - 0.5 - passo - PAUSA) / (1 - PAUSA)));
  return misturarV(CANTOS[(primeiro + passo) % 4], CANTOS[(primeiro + passo + 1) % 4], suave(f));
}

/** The four bars of a frame `t` thick (a thick enough frame is the whole rectangle). They overlap at the corners. */
function barras(r: Ret, t: number): Ret[] {
  'worklet';
  const e = Math.min(t, (r.i1 - r.i0) / 2, (r.j1 - r.j0) / 2);
  return [
    { i0: r.i0, j0: r.j0, i1: r.i1, j1: r.j0 + e },
    { i0: r.i0, j0: r.j1 - e, i1: r.i1, j1: r.j1 },
    { i0: r.i0, j0: r.j0, i1: r.i0 + e, j1: r.j1 },
    { i0: r.i1 - e, j0: r.j0, i1: r.i1, j1: r.j1 },
  ];
}

/** `r` minus `h`, as up to four overlapping rectangles that keep r's outer edges. */
function menos(r: Ret, h: Ret): Ret[] {
  'worklet';
  if (r.i1 <= h.i0 || r.i0 >= h.i1 || r.j1 <= h.j0 || r.j0 >= h.j1) return [r];
  const partes: Ret[] = [];
  if (h.i0 > r.i0) partes.push({ i0: r.i0, j0: r.j0, i1: h.i0, j1: r.j1 });
  if (h.i1 < r.i1) partes.push({ i0: h.i1, j0: r.j0, i1: r.i1, j1: r.j1 });
  if (h.j0 > r.j0) partes.push({ i0: r.i0, j0: r.j0, i1: r.i1, j1: h.j0 });
  if (h.j1 < r.j1) partes.push({ i0: r.i0, j0: h.j1, i1: r.i1, j1: r.j1 });
  return partes;
}

const n2 = (x: number) => {
  'worklet';
  return Math.round(x * 100) / 100;
};

/**
 * One rectangle as a closed subpath on screen. `a` is the projection's i column (j maps straight
 * down); a corner listed in `redondos` gets the manual's quarter circle (a cubic, which the
 * projection turns into the right ellipse arc).
 */
function subcaminho(r: Ret, a: Vetor, redondos: Vetor[], raio: number): string {
  'worklet';
  const w = r.i1 - r.i0;
  const h = r.j1 - r.j0;
  if (w < 1e-3 || h < 1e-3) return '';
  const cantos: Vetor[] = [[r.i0, r.j0], [r.i1, r.j0], [r.i1, r.j1], [r.i0, r.j1]];
  const marcado = cantos.map((c) => redondos.some((p) => Math.abs(p[0] - c[0]) < 1e-6 && Math.abs(p[1] - c[1]) < 1e-6));
  const quantos = marcado.filter(Boolean).length;
  const rr = Math.min(raio, w, h) / (quantos > 1 ? 2 : 1);
  const tela = (p: Vetor) => `${n2(a[0] * p[0])} ${n2(a[1] * p[0] + p[1])}`;
  let d = '';
  for (let k = 0; k < 4; k++) {
    const c = cantos[k];
    if (!marcado[k] || rr < 1e-3) {
      d += `${k ? 'L' : 'M'}${tela(c)}`;
      continue;
    }
    const antes = cantos[(k + 3) % 4];
    const depois = cantos[(k + 1) % 4];
    const ua: Vetor = [Math.sign(c[0] - antes[0]), Math.sign(c[1] - antes[1])];
    const ub: Vetor = [Math.sign(depois[0] - c[0]), Math.sign(depois[1] - c[1])];
    const K = 0.5523;
    const p: Vetor = [c[0] - rr * ua[0], c[1] - rr * ua[1]];
    const c1: Vetor = [c[0] - rr * (1 - K) * ua[0], c[1] - rr * (1 - K) * ua[1]];
    const c2: Vetor = [c[0] + rr * (1 - K) * ub[0], c[1] + rr * (1 - K) * ub[1]];
    const q: Vetor = [c[0] + rr * ub[0], c[1] + rr * ub[1]];
    d += `${k ? 'L' : 'M'}${tela(p)}C${tela(c1)} ${tela(c2)} ${tela(q)}`;
  }
  return `${d}Z`;
}

/** The answer's cursor (in px, from the top left of a mark `escala` px per module) on screen, in modules. */
export function cursorNaMarca(escala: number, cursor: { x: number; y: number; largura: number; altura: number }): Retangulo {
  return { x: CAIXA.x + cursor.x / escala, y: CAIXA.y + cursor.y / escala, largura: cursor.largura / escala, altura: cursor.altura / escala };
}

/** The mark's path for one frame, on screen, in modules (the still logo: `quadro(0, 1, 0, …)`). */
export function quadro(fase: number, repouso: number, colapso: number, cursor: Retangulo): string {
  'worklet';
  // The projection's i column: isometric, turning upright (and mirrored, so i still runs left) as it collapses.
  const a: Vetor = [misturar(-COS30, -1, colapso), misturar(-0.5, 0, colapso)];
  // The cursor in the blades' plane, under the upright projection.
  const alvo: Ret = { i0: -(cursor.x + cursor.largura), j0: cursor.y, i1: -cursor.x, j1: cursor.y + cursor.altura };
  const blade = (o: Vetor): Ret => ({
    i0: misturar(o[0], alvo.i0, colapso), j0: misturar(o[1], alvo.j0, colapso),
    i1: misturar(o[0] + LARGURA, alvo.i1, colapso), j1: misturar(o[1] + ALTURA, alvo.j1, colapso),
  });
  const ov = misturarV(canto(fase, PRIMEIRO_VERSO), [0, 0], repouso);
  const of = misturarV(canto(fase, PRIMEIRO_FRENTE), FRENTE, repouso);
  const verso = blade(ov);
  const frente = blade(of);
  // Collapsing, the gap closes, and a frame narrower than two modules is solid: both end as the cursor's bar.
  const vao = VAO * (1 - colapso);
  const oculto: Ret = { i0: frente.i0 - vao, j0: frente.j0 - vao, i1: frente.i1 + vao, j1: frente.j1 + vao };
  const redondos: Vetor[] = [[verso.i1, verso.j0], [frente.i0, frente.j1]];

  let d = '';
  for (const barra of barras(verso, ESPESSURA)) {
    for (const parte of menos(barra, oculto)) d += subcaminho(parte, a, redondos, RAIO);
  }
  // How much of the ticks shows: all of it in the logo, none once the loop is under way.
  const tiques = Math.max(repouso, 1 - suave(Math.min(1, Math.max(0, fase) / 0.5))) * (1 - colapso);
  if (tiques > 1e-3) {
    for (const j of TIQUES) {
      const tique: Ret = { i0: ov[0] + TIQUE_I, j0: ov[1] + j, i1: ov[0] + TIQUE_I + tiques, j1: ov[1] + j + 1 };
      for (const parte of menos(tique, oculto)) d += subcaminho(parte, a, [], 0);
    }
  }
  for (const barra of barras(frente, ESPESSURA)) d += subcaminho(barra, a, redondos, RAIO);
  return d || 'M0 0';
}

/** The still logo, cropped to its own box (LogoUSPapo, scripts/icones.mjs). */
export const MARCA = {
  d: quadro(0, 1, 0, { x: 0, y: 0, largura: 1, altura: 1 }),
  caixa: { x: -3 * 2 * COS30, y: -3, largura: 10 * COS30, altura: 17 } satisfies Retangulo,
};
