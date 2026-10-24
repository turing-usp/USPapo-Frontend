/**
 * The ```uspapo-lugar``` widget's data: places of any source on the campus map.
 *
 *     lugar itens=l:poli,e:9dcf066450eb383d,a:MAC0110:2026247
 *
 * GET /api/lugar returns one point per item: a campus place (l:), the place of a sponsor's event
 * (e:, matched from its location text when it names a campus place), the buildings of a turma's
 * rooms (a:, USPolis). The map is the bundled campus base (lib/mapa); several points are numbered,
 * and the list below says what each one is.
 */
import { enquadrar, projetar, type Ponto } from './mapa';
import { buscarDadosDoWidget } from './widgets';

export type PontoDoLugar = { id: string; nome: string; rotulo: string; detalhe: string; lat: number; lon: number };
/** `avisos`: a source that failed (the rest still shows), in words. */
export type DadosDoLugar = { pontos: PontoDoLugar[]; fontes: string[]; avisos?: string[] };

export function buscarLugar(campos: Record<string, string>): Promise<DadosDoLugar | null> {
  return buscarDadosDoWidget<DadosDoLugar>('/api/lugar', `itens=${encodeURIComponent(campos.itens ?? '')}`);
}

/** A pin: where (the base layer's meters), its number and the points it stands for (two events in one building share it). */
export type Alfinete = { ponto: Ponto; numero: number; nome: string; pontos: PontoDoLugar[] };

export function alfinetes(dados: DadosDoLugar): Alfinete[] {
  const por = new Map<string, Alfinete>();
  for (const p of dados.pontos) {
    const chave = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
    const atual = por.get(chave) ?? { ponto: projetar([p.lat, p.lon]), numero: por.size + 1, nome: p.nome, pontos: [] };
    atual.pontos.push(p);
    por.set(chave, atual);
  }
  return [...por.values()];
}

/** The viewBox around the pins: 500 m at least, to show the streets around them. */
export const enquadrarAlfinetes = (lista: Alfinete[], aspecto: number) => enquadrar(lista.map((a) => a.ponto), aspecto, 500);
