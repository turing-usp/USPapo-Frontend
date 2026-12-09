import React, { useState } from 'react';
import { Platform, Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { useTheme } from '../../theme';

/**
 * Titles, section labels (and buttons) are Changa; text is M PLUS 1p; details (addresses, versions,
 * tags) are Roboto Mono. Secondary text is the text color at a lower opacity, links take the accent.
 */
type VarianteTexto = 'titulo' | 'subtitulo' | 'secao' | 'corpo' | 'suave' | 'legenda' | 'detalhe' | 'link';

export function Texto({ v = 'corpo', cor, centro, style, ...props }: TextProps & {
  v?: VarianteTexto; cor?: string; centro?: boolean; style?: StyleProp<TextStyle>;
}) {
  const { colors, fonts, typography } = useTheme();
  // Web: a pressable text (a link) underlines under the mouse; react-native-web's Text takes mouse events.
  const [sobre, setSobre] = useState(false);
  const mouse = Platform.OS === 'web' && props.onPress ? { onMouseEnter: () => setSobre(true), onMouseLeave: () => setSobre(false) } : null;
  const base: Record<VarianteTexto, TextStyle> = {
    titulo: { fontFamily: fonts.title, ...typography['2xl'], color: colors.foreground },
    subtitulo: { fontFamily: fonts.title, ...typography.lg, color: colors.foreground },
    secao: { fontFamily: fonts.title, ...typography.xs, color: colors.mutedForeground, textTransform: 'uppercase', letterSpacing: 0.8 },
    corpo: { fontFamily: fonts.body, ...typography.base, color: colors.foreground },
    suave: { fontFamily: fonts.body, ...typography.sm, color: colors.mutedForeground },
    legenda: { fontFamily: fonts.body, ...typography.xs, color: colors.mutedForeground },
    detalhe: { fontFamily: fonts.mono, ...typography.xs, color: colors.mutedForeground },
    link: { fontFamily: fonts.body, ...typography.sm, color: colors.accent },
  };
  return (
    <Text {...props} {...mouse}
      style={[base[v], cor ? { color: cor } : null, centro && { textAlign: 'center' }, sobre && { textDecorationLine: 'underline' }, style]} />
  );
}
