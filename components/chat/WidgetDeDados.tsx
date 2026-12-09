/**
 * What every data widget shares: fetching its reference (lib/widgets, through the backend's
 * `GET /api/widget/{tipo}`), measuring the width it can draw in, the loading and failure states,
 * the fade-in, and the frame (Moldura). A widget keeps only its rendering: `desenhar(dados, largura)`.
 * `sumiu` (the reference is gone: a newer timetable, a course JupiterWeb dropped) or `vazio` leaves
 * no trace in the answer.
 */
import React, { useEffect, useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { Carregando, Moldura } from './Moldura';
import { Entrada } from '../Movimento';
import { Texto } from '../ui';
import { buscarWidget } from '../../lib/widgets';
import { useTheme } from '../../theme';

export type EstadoDoWidget<T> = { tipo: 'carregando' } | { tipo: 'pronto'; dados: T } | { tipo: 'sumiu' } | { tipo: 'falhou' };

/**
 * The data behind a widget's reference, fetched once its block is complete (`ativo`: an answer still
 * streaming may hold half a reference).
 */
export function useDadosDoWidget<T>(tipo: string, campos: Record<string, string>, ativo: boolean): EstadoDoWidget<T> {
  const [estado, setEstado] = useState<EstadoDoWidget<T>>({ tipo: 'carregando' });
  const chave = JSON.stringify(campos);
  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    buscarWidget<T>(tipo, JSON.parse(chave)).then(
      (dados) => vivo && setEstado(dados ? { tipo: 'pronto', dados } : { tipo: 'sumiu' }),
      () => vivo && setEstado({ tipo: 'falhou' }),
    );
    return () => {
      vivo = false;
    };
  }, [tipo, chave, ativo]);
  return estado;
}

/** What the frame shows; the data is null until it arrives. */
export type Quadro = { titulo: string; detalhe?: string; fonte?: string; arquivo: string };

export function WidgetDeDados<T>({ tipo, campos, pronto, quadro, desenhar, ampliar, larguraAmpliada = 640, altura = 120, falha, vazio }: {
  /** The registry's name (lib/widgets): what to fetch. */
  tipo: string;
  campos: Record<string, string>;
  /** The block is complete. */
  pronto: boolean;
  quadro: (dados: T | null) => Quadro;
  desenhar: (dados: T, largura: number) => ReactNode;
  /** Full screen: the widget at the room's width and height; by default `desenhar` at `larguraAmpliada` at most. */
  ampliar?: (dados: T, largura: number, altura: number) => ReactNode;
  larguraAmpliada?: number;
  /** The room held while the data comes (a number, or one from the measured width). */
  altura?: number | ((largura: number) => number);
  /** Shown when the data cannot be fetched. */
  falha: string;
  /** True when the data has nothing to draw. */
  vazio?: (dados: T) => boolean;
}) {
  const { spacing } = useTheme();
  const estado = useDadosDoWidget<T>(tipo, campos, pronto);
  const [largura, setLargura] = useState(0);
  const dados = estado.tipo === 'pronto' ? estado.dados : null;
  const nada = !!dados && !!vazio?.(dados);
  const desenhado = !!dados && !nada && largura > 0;
  if (estado.tipo === 'sumiu' || nada) return null;

  const reservada = typeof altura === 'function' ? altura(largura) : altura;
  return (
    <Moldura {...quadro(dados)} pronto={desenhado}
      ampliado={(l, livre) => (dados ? (ampliar ? ampliar(dados, l, livre) : desenhar(dados, Math.min(l, larguraAmpliada))) : null)}>
      <View onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width))}
        style={{ paddingTop: spacing.xs, minHeight: desenhado ? undefined : reservada }}>
        {desenhado && dados ? <Entrada>{desenhar(dados, largura)}</Entrada>
          : estado.tipo === 'falhou' ? (
            <View style={{ flex: 1, minHeight: reservada, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md }}>
              <Texto v="legenda">{falha}</Texto>
            </View>
          ) : <Carregando altura={reservada} />}
      </View>
    </Moldura>
  );
}
