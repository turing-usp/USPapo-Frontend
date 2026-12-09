/**
 * The widget registry of the screen: fence name (```uspapo-<tipo>```) -> the component that draws
 * it. What each one fetches is in lib/widgets (DADOS_DOS_WIDGETS); TypeScript keeps the two in step,
 * so a widget is one line there and one here. A fence the app does not know (a newer app's) is left out.
 */
import React, { type ComponentType } from 'react';

import { Avaliacao } from './Avaliacao';
import { Calendario } from './Calendario';
import { Curriculo } from './Curriculo';
import { Lugar } from './Lugar';
import { Mapa } from './Mapa';
import { Onibus } from './Onibus';
import { Sala } from './Sala';
import type { TipoDeWidget } from '../../lib/widgets';

/** What a widget gets: its fence's name and fields, and whether the block is complete (an answer still streaming may hold half a reference). */
export type PropsDoWidget = { tipo: string; campos: Record<string, string>; pronto: boolean };

export const COMPONENTES_DE_WIDGET: Record<Exclude<TipoDeWidget, 'requisitos'>, ComponentType<PropsDoWidget>> = {
  mapa: Mapa, onibus: Onibus, calendario: Calendario, grade: Calendario, lugar: Lugar, curriculo: Curriculo, sala: Sala, avaliacao: Avaliacao,
};

/** The widget a fence's `tipo` names; one this app does not draw leaves no trace. */
export function WidgetRegistrado({ tipo, campos, pronto }: PropsDoWidget) {
  if (!Object.hasOwn(COMPONENTES_DE_WIDGET, tipo)) return null;
  const Componente = COMPONENTES_DE_WIDGET[tipo as keyof typeof COMPONENTES_DE_WIDGET];
  return <Componente tipo={tipo} campos={campos} pronto={pronto} />;
}
