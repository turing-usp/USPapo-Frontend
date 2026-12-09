/**
 * Inline widgets: a fenced block in an answer that the app draws instead of printing.
 *
 *     ```uspapo-mapa
 *     linha=8084-10 de=120010354 ate=1211429 origem=p1 destino=poli
 *     ```
 *
 * The block travels inside the answer text (the chat stream did not change) and is saved with it,
 * so a reopened conversation draws it again. The backend sends only a short reference; the widget
 * fetches what it needs (the map: GET /api/widget/mapa) and draws it. Copy, share and the KaTeX path drop
 * the blocks. Two are generic, drawing items of any source by their ids: `calendario` (turmas and
 * sponsors' events in a week, a month or an agenda; also the older `grade` fences) and `lugar`
 * (campus places, events' places, turmas' rooms on the map). The others: `mapa`, `onibus` (live,
 * refreshed), `curriculo`, `sala` and `avaliacao`; images and videos will add their own `tipo`.
 */
import { getJson } from './api';

const PREFIXO_WIDGET = 'uspapo-';

export type Widget = { tipo: string; campos: Record<string, string> };

/** The widget a fence (`info` = its language) describes, or null for an ordinary code block. */
export function lerWidget(info: string, corpo: string): Widget | null {
  const lingua = info.trim().split(/\s+/)[0] ?? '';
  if (!lingua.startsWith(PREFIXO_WIDGET)) return null;
  const campos: Record<string, string> = {};
  for (const par of corpo.trim().split(/\s+/)) {
    const igual = par.indexOf('=');
    if (igual > 0) campos[par.slice(0, igual)] = par.slice(igual + 1);
  }
  return { tipo: lingua.slice(PREFIXO_WIDGET.length), campos };
}

const BLOCO = /\n*```uspapo-[a-z]+\n[^`]*?\n```[ \t]*(?=\n|$)/g;

/** [the text without its widget blocks, the blocks]: KaTeX typesets the first, the app draws the second. */
export function separarWidgets(texto: string): [string, string] {
  const blocos = (texto.match(BLOCO) ?? []).map((b) => b.trim());
  return [texto.replace(BLOCO, '').trim(), blocos.join('\n\n')];
}

/** The text without its widget blocks (what is copied or shared). */
export function semWidgets(texto: string): string {
  return separarWidgets(texto)[0];
}

/**
 * The registry of widget data: fence name -> the backend's `GET /api/widget/{tipo}` and the fence
 * fields that go in its query (anything else in a fence is the widget's own state, not part of
 * the reference). `adaptar` rewrites an older fence into the current one. A new widget is a line
 * here and one in components/chat/widgets.ts.
 */
type Dados = { tipo: string; campos: readonly string[]; adaptar?: (campos: Record<string, string>) => Record<string, string> };

export const DADOS_DOS_WIDGETS = {
  mapa: { tipo: 'mapa', campos: ['linha', 'de', 'ate', 'origem', 'destino'] },
  onibus: { tipo: 'onibus', campos: ['linhas', 'paradas'] },
  calendario: { tipo: 'calendario', campos: ['visao', 'de', 'ate', 'itens'] },
  // The older `grade` fence: the week of its turmas.
  grade: {
    tipo: 'calendario', campos: ['visao', 'de', 'ate', 'itens'],
    adaptar: (campos) => ({ visao: 'semana', itens: (campos.turmas ?? '').split(',').filter(Boolean).map((par) => `a:${par}`).join(',') }),
  },
  lugar: { tipo: 'lugar', campos: ['itens'] },
  curriculo: { tipo: 'curriculo', campos: ['curso'] },
  // Not a fence: the requirements a `curriculo` widget asks for after its own data.
  requisitos: { tipo: 'requisitos', campos: ['curso'] },
  sala: { tipo: 'sala', campos: ['sigla'] },
  avaliacao: { tipo: 'avaliacao', campos: ['professor'] },
} as const satisfies Record<string, Dados>;

export type TipoDeWidget = keyof typeof DADOS_DOS_WIDGETS;

const registro: Record<string, Dados> = DADOS_DOS_WIDGETS;

/** A fence's fields as the backend takes them (the reference's own, after any `adaptar`). */
export function camposDaConsulta(tipo: string, campos: Record<string, string>): Record<string, string> {
  return registro[tipo]?.adaptar?.(campos) ?? campos;
}

/** `/api/widget/{tipo}?campo=valor&...`, only the registered fields, in registry order. */
export function caminhoDoWidget(tipo: string, campos: Record<string, string>): string {
  const dados = registro[tipo];
  if (!dados) throw new Error(`widget desconhecido: ${tipo}`);
  const usados = camposDaConsulta(tipo, campos);
  const consulta = dados.campos.filter((c) => usados[c]).map((c) => `${c}=${encodeURIComponent(usados[c])}`).join('&');
  return `/api/widget/${dados.tipo}${consulta ? `?${consulta}` : ''}`;
}

/** How long a widget's data is reused, and how many references are kept. */
export const VALIDADE_MS = 5 * 60_000;
export const LIMITE_DO_CACHE = 64;

const guardados = new Map<string, { pedido: Promise<unknown>; ate: number }>();

export function limparCacheDosWidgets(): void {
  guardados.clear();
}

/**
 * What a widget's reference stands for, from the backend: null when it is gone (404). Reused for
 * `VALIDADE_MS` per reference (a repeated card in a conversation asks once); a 404 or a failure is
 * never kept, so the next look asks again. `validadeMs: 0` skips the cache (the next buses).
 */
export function buscarWidget<T>(tipo: string, campos: Record<string, string>,
  { validadeMs = VALIDADE_MS, signal }: { validadeMs?: number; signal?: AbortSignal } = {}): Promise<T | null> {
  const caminho = caminhoDoWidget(tipo, campos);
  if (validadeMs <= 0) return getJson<T>(caminho, { nulo404: true, signal });
  const agora = Date.now();
  const guardado = guardados.get(caminho);
  if (guardado && guardado.ate > agora) return guardado.pedido as Promise<T | null>;
  const pedido = getJson<T>(caminho, { nulo404: true });
  const entrada = { pedido: pedido as Promise<unknown>, ate: Infinity };
  guardados.delete(caminho);
  guardados.set(caminho, entrada);
  for (const chave of guardados.keys()) {
    if (guardados.size <= LIMITE_DO_CACHE) break;
    guardados.delete(chave);
  }
  pedido.then((dados) => {
    if (dados === null) guardados.delete(caminho);
    else entrada.ate = Date.now() + validadeMs;
  }, () => guardados.delete(caminho));
  return pedido;
}
