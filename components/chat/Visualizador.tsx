/**
 * A widget full screen: drawn again for the room (an SVG redrawn, never a stretched picture) on a
 * sheet whose footer has the data's source and the USPapo mark, the way its image is saved. 100%
 * fits the sheet to the room between the bars, never below its own size (on a phone a tall
 * timetable pans instead); a pinch out shows all of it.
 *
 * The controls are the interface's floating glass (components/Glass): the close button with the
 * title, the actions and the zoom bar blur the sheet as it passes under them. The sheet takes the
 * whole screen; it is fitted to, and kept within, the room between the bars.
 *
 * The zoom is deliberately plain: lib/zoom has the math, lib/zoom-hooks the gestures, keys and
 * wheel, and BarraDeZoom the buttons. Only the zoom bar re-renders while a gesture runs.
 */
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, Platform, StyleSheet, View } from 'react-native';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Reanimated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarraDeZoom } from './BarraDeZoom';
import Glass, { CamadaDeVidro } from '../Glass';
import { BotaoDeIcone, MarcaDagua, Texto } from '../ui';
import { MARGEM, useRodaEteclas, useZoom } from '../../lib/zoom-hooks';
import { useFecharComVoltar } from '../../lib/voltar';
import { alfa, useTheme } from '../../theme';

/** The height the footer row (source and mark) takes under the widget. */
const ALTURA_DO_RODAPE = 24;
/** A glass bar's height (a 40 px button and its padding), and the gap around the bars. */
const BARRA = 50;
const FOLGA = 8;

/**
 * A widget's footer, the same in the chat, full screen and in the saved image: where the data comes
 * from on the left and the USPapo mark on the right, in one row (the mark adds no row of its own).
 */
export function RodapeDoWidget({ fonte }: { fonte?: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: fonte ? 'space-between' : 'flex-end', gap: spacing.md }}>
      {fonte ? <Texto v="detalhe" numberOfLines={2} style={{ flexShrink: 1 }}>{fonte}</Texto> : null}
      <MarcaDagua />
    </View>
  );
}


export function Visualizador({ aberto, aoFechar, titulo, detalhe, fonte, acoes, aviso, children }: {
  aberto: boolean; aoFechar: () => void; titulo: string;
  /** Under the title, in Roboto Mono (a line, a weekly total). */
  detalhe?: string;
  /** Where the data comes from, in the sheet's footer beside the mark. */
  fonte?: string;
  /** Buttons beside the title (save, share), and what the last one did. */
  acoes?: ReactNode; aviso?: string | null;
  /**
   * The widget for the room on screen: it takes the width it reads best at, up to `largura` (a
   * timetable keeps its chat width; an SVG map can take it all), and the viewer fits the sheet.
   */
  children: (largura: number, altura: number) => ReactNode;
}) {
  const { colors, escuro, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [livre, setLivre] = useState({ largura: 0, altura: 0 });
  const [no, setNo] = useState<HTMLElement | null>(null);
  // The bars float over the sheet: the room to fit it in starts under the top one and ends over the bottom one.
  const acima = insets.top + FOLGA + BARRA + FOLGA;
  const abaixo = insets.bottom + spacing.md + BARRA + FOLGA;
  const zoom = useZoom();
  const { gesto, movimento, s, limites, pinca, passo, voltar, mover, medirArea, medirConteudo, esquecer } = zoom;
  useRodaEteclas(aberto ? no : null, zoom, acima, abaixo);
  useFecharComVoltar(aberto, aoFechar);
  useEffect(() => {
    if (!aberto) esquecer();
  }, [aberto, esquecer]);
  const recuo = MARGEM + spacing.lg; // the margin, then the sheet's own padding
  const largura = livre.largura - 2 * recuo;
  const alturaDoWidget = livre.altura - 2 * recuo - ALTURA_DO_RODAPE;
  const folha = useMemo(() => (largura > 0 ? (
    <Reanimated.View onLayout={medirConteudo} style={[{ padding: spacing.lg, gap: spacing.sm, borderRadius: radius.lg,
      borderWidth: 1, borderColor: alfa(colors.foreground, 0.12), backgroundColor: colors.canvas }, movimento]}>
      {children(largura, alturaDoWidget)}
      <RodapeDoWidget fonte={fonte} />
    </Reanimated.View>
  ) : null), [largura, alturaDoWidget, children, fonte, medirConteudo, movimento, colors, radius, spacing]);

  return (
    <Modal visible={aberto} onRequestClose={aoFechar} animationType="fade" statusBarTranslucent navigationBarTranslucent>
      <StatusBar style={escuro ? 'light' : 'dark'} />
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.canvas }}>
        <CamadaDeVidro
          fundo={
            <GestureDetector gesture={gesto}>
              <View ref={Platform.OS === 'web' ? (n) => setNo(n as unknown as HTMLElement | null) : undefined} collapsable={false}
                accessibilityHint="Pince ou toque duas vezes para ampliar; arraste para mover"
                style={{ flex: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', paddingTop: acima, paddingBottom: abaixo }}
                onLayout={(e) => {
                  medirArea(e, acima, abaixo);
                  const { width, height } = e.nativeEvent.layout;
                  setLivre({ largura: Math.floor(width), altura: Math.floor(height - acima - abaixo) });
                }}>
                {folha}
              </View>
            </GestureDetector>
          }
          frente={
            <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
              <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + FOLGA, left: spacing.md, right: spacing.md,
                flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                <Glass desfoque radius={radius.full} style={{ flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
                  padding: 4, paddingRight: spacing.lg, minHeight: BARRA }}>
                  <BotaoDeIcone icone="fechar" rotulo="Fechar" lado={40} tamanho={20} onPress={aoFechar} />
                  <View style={{ flexShrink: 1 }}>
                    <Texto v="subtitulo" numberOfLines={1}>{titulo}</Texto>
                    {detalhe ? <Texto v="detalhe" numberOfLines={1}>{detalhe}</Texto> : null}
                  </View>
                </Glass>
                <View style={{ flex: 1 }} />
                {acoes ? (
                  <Glass desfoque radius={radius.full} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: 4, minHeight: BARRA }}>
                    {acoes}
                  </Glass>
                ) : null}
              </View>
              <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + spacing.md,
                alignItems: 'center', gap: spacing.sm }}>
                {aviso ? (
                  <Glass desfoque radius={radius.full} pointerEvents="none" style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm }}>
                    <Texto v="legenda" cor={colors.foreground} accessibilityLiveRegion="polite">{aviso}</Texto>
                  </Glass>
                ) : null}
                <BarraDeZoom s={s} limites={limites} pinca={pinca} passo={passo} voltar={voltar} mover={mover} />
              </View>
            </View>
          }
        />
      </GestureHandlerRootView>
    </Modal>
  );
}

