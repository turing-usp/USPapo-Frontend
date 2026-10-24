/**
 * Weekdays, clock times and turma labels, shared by the calendar (lib/calendario, which draws the
 * week of a set of turmas as a timetable) and the room widget (lib/sala).
 */

export type Dia = 'seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom';

export const NOME_DO_DIA: Record<Dia, string> = { seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb', dom: 'Dom' };
export const DIA_POR_EXTENSO: Record<Dia, string> = {
  seg: 'segunda', ter: 'terça', qua: 'quarta', qui: 'quinta', sex: 'sexta', sab: 'sábado', dom: 'domingo',
};

/** 'na segunda', 'no sábado'. */
export const naNo = (dia: Dia) => (dia === 'sab' || dia === 'dom' ? 'no' : 'na');

export const hora = (minuto: number) => `${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`;

/** 2026247 -> 'T47', as JupiterWeb's own timetable writes it (year, term, then the turma's number). */
export function rotuloDaTurma(codigo: string): string {
  return /^\d{5,}$/.test(codigo) ? `T${Number(codigo.slice(-2))}` : `T${codigo}`;
}

/** 'T2', 'T2 e T3', 'T1, T2 e T4'. */
export function rotuloDasTurmas(codigos: string[]): string {
  const rotulos = codigos.map(rotuloDaTurma);
  return rotulos.length > 1 ? `${rotulos.slice(0, -1).join(', ')} e ${rotulos.at(-1)}` : rotulos.join('');
}

/** 740 -> '12h20', 720 -> '12h'. */
export function duracao(total: number): string {
  const resto = total % 60;
  return `${Math.floor(total / 60)}h${resto ? String(resto).padStart(2, '0') : ''}`;
}
