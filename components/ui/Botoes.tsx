import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import Glass from '../Glass';
import { Icone, type NomeIcone } from '../icons';
import { Pressionavel, Surgir, pulsar, type EstadoDoToque, type Movimento } from '../Movimento';
import { alfa, paleta, useTheme } from '../../theme';
import { Texto } from './Texto';
import { LinhaTocavel } from './Toque';

/**
 * An icon button with the tint behind it. `ativo` keeps the accent tint (a chosen thumb); `rente`
 * lets the tint spill past the icon without moving anything (a close button beside a title). A new
 * icon (Copiar's check) or a thumb just chosen pops in.
 */
export function BotaoDeIcone({ icone, rotulo, onPress, cor, tamanho = 17, lado = 32, ativo, rente, desabilitado, animar = true }: {
  icone: NomeIcone; rotulo: string; onPress: () => void; cor?: string; tamanho?: number; lado?: number;
  ativo?: boolean; rente?: boolean; desabilitado?: boolean; animar?: boolean;
}) {
  const { colors } = useTheme();
  const chave = `${icone}:${!!ativo}`;
  const [inicial] = useState({ chave, icone });
  const [mudou, setMudou] = useState(false);
  if (!mudou && chave !== inicial.chave) setMudou(true);
  return (
    <LinhaTocavel accessibilityLabel={rotulo} accessibilityState={{ selected: ativo, disabled: desabilitado }}
      onPress={onPress} disabled={desabilitado} hitSlop={4} destaque={ativo ? alfa(colors.accent, 0.14) : undefined}
      style={{ width: lado, height: lado, alignItems: 'center', justifyContent: 'center',
        margin: rente ? -(lado - tamanho) / 2 : 0, opacity: desabilitado ? 0.5 : 1 }}>
      {/* Plain until it first changes: a conversation has dozens of these. */}
      {mudou && animar ? (
        <Surgir key={chave} animar={!!ativo || icone !== inicial.icone} de={0.5}>
          <Icone nome={icone} cor={cor ?? (ativo ? colors.accent : colors.mutedForeground)} tamanho={tamanho} />
        </Surgir>
      ) : <Icone nome={icone} cor={cor ?? (ativo ? colors.accent : colors.mutedForeground)} tamanho={tamanho} />}
    </LinhaTocavel>
  );
}

type VarianteBotao = 'primario' | 'secundario';

/**
 * A pill button: orange with graphite text (primario) or glass (secundario), both with the glass
 * lift; pressed, it gives and springs back. Both variants are the same pressable with a different
 * fill, so a button that turns primario as it is pressed (a chosen theme) keeps its spring, and it
 * pops as it turns.
 */
export function Botao({ rotulo, onPress, v = 'primario', icone, carregando, desabilitado, compacto, style, accessibilityLabel }: {
  rotulo: string; onPress: () => void; v?: VarianteBotao; icone?: NomeIcone | ReactNode; carregando?: boolean;
  desabilitado?: boolean; compacto?: boolean; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const { colors, fonts, glass, radius, typography } = useTheme();
  const inativo = desabilitado || carregando;
  const primario = v === 'primario';
  const cor = primario ? colors.brandForeground : colors.foreground;
  const escala = useSharedValue(1);
  const [movimento] = useState<Movimento>(() => ({ escala }));
  const montado = useRef(false);
  useEffect(() => {
    if (montado.current && primario) pulsar(escala, 1.06);
    montado.current = true;
  }, [primario, escala]);
  const medidas: ViewStyle = {
    alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8,
    minHeight: compacto ? 36 : 48, paddingHorizontal: compacto ? 14 : 20, borderRadius: radius.full,
  };
  const conteudo = carregando ? <ActivityIndicator color={cor} /> : (
    <>
      {typeof icone === 'string' ? <Icone nome={icone as NomeIcone} cor={cor} tamanho={compacto ? 16 : 18} /> : icone}
      <Text style={{ color: cor, fontFamily: fonts.title, ...(compacto ? typography.sm : typography.base) }}>{rotulo}</Text>
    </>
  );
  // The fill sits behind the content (zIndex -1 inside the button's own stacking context, for the web).
  const fundo = [StyleSheet.absoluteFill, { borderRadius: radius.full, zIndex: -1 }];
  return (
    <Pressionavel accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? rotulo} accessibilityState={{ disabled: !!inativo }}
      onPress={onPress} disabled={inativo} desbotar={primario} aperto={compacto ? 0.94 : 0.96} opacidade={inativo ? 0.55 : 1}
      movimento={movimento} style={[medidas, glass.shadow, { zIndex: 0 }, style]}>
      {(estado: EstadoDoToque) => (
        <>
          {primario ? <View pointerEvents="none" style={[fundo, { backgroundColor: colors.brand }]} />
            : <Glass semSombra radius={radius.full} pointerEvents="none" style={fundo} />}
          {!primario && (estado.pressed || estado.hovered) ? (
            <View pointerEvents="none" style={[fundo, { backgroundColor: alfa(colors.foreground, estado.pressed ? 0.1 : 0.06) }]} />
          ) : null}
          {conteudo}
        </>
      )}
    </Pressionavel>
  );
}

/** The knob's travel: a 48pt track, 3pt of padding and a 22pt knob. */
const CURSO = 48 - 2 * 3 - 22;
/** The knob's spring: bubbly, but its bounce stays inside the track's padding. */
const MOLA_DO_BOTAO = { damping: 20, stiffness: 420, mass: 0.7 } as const;

/** The on/off pill with its label (settings toggles): orange when on, the text color at 25% when off; the knob springs across. */
export function Interruptor({ ligado, rotulo, onPress }: { ligado: boolean; rotulo: string; onPress: () => void }) {
  const { colors, radius, spacing } = useTheme();
  const posicao = useSharedValue(ligado ? 1 : 0);
  useEffect(() => {
    posicao.set(withSpring(ligado ? 1 : 0, MOLA_DO_BOTAO));
  }, [ligado, posicao]);
  const desligado = alfa(colors.foreground, 0.25);
  const trilho = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(Math.min(1, Math.max(0, posicao.value)), [0, 1], [desligado, colors.brand]),
  }), [desligado, colors.brand]);
  // Content on orange is graphite; off, the knob is the text color.
  const botao = useAnimatedStyle(() => ({
    transform: [{ translateX: posicao.value * CURSO }],
    backgroundColor: interpolateColor(Math.min(1, Math.max(0, posicao.value)), [0, 1], [colors.foreground, paleta.grafite]),
  }), [colors.foreground]);
  return (
    // The tint spills past the row (negative margins), so the card's layout stays put.
    <LinhaTocavel accessibilityRole="switch" accessibilityState={{ checked: ligado }} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, margin: -spacing.sm, padding: spacing.sm }}>
      <Reanimated.View style={[{ width: 48, height: 28, padding: 3, borderRadius: radius.full, justifyContent: 'center' }, trilho]}>
        <Reanimated.View style={[{ width: 22, height: 22, borderRadius: radius.full }, botao]} />
      </Reanimated.View>
      <Texto style={{ flex: 1 }}>{rotulo}</Texto>
    </LinhaTocavel>
  );
}
