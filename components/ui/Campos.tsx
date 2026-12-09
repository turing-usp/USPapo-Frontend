import React, { useState, type ReactNode } from 'react';
import { Platform, TextInput, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';

import Glass from '../Glass';
import { Icone, type NomeIcone } from '../icons';
import { alfa, useTheme } from '../../theme';

/**
 * The ink of every text field: placeholder, and the caret, selection handles and selection in the
 * brand orange (Android would otherwise use the system's accent). Android paints `selectionColor`
 * opaque over the text, so there it is a tint; elsewhere it also colors the caret.
 */
export function useTintaDeCampo() {
  const { colors } = useTheme();
  return {
    placeholderTextColor: colors.mutedForeground,
    selectionColor: Platform.OS === 'android' ? alfa(colors.brand, 0.35) : colors.brand,
    cursorColor: colors.brand,
    selectionHandleColor: colors.brand,
  };
}

/** The ring a focused field shows: the brand orange on every edge. */
export const ANEL_DE_FOCO = 2;

/** The glass pill text field (focus lights the edge in the brand color). */
export function Campo({ icone, final, style, multiline, ...props }: TextInputProps & {
  icone?: NomeIcone; final?: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const { colors, fonts, radius, typography } = useTheme();
  const tinta = useTintaDeCampo();
  const [focado, setFocado] = useState(false);
  return (
    <Glass radius={multiline ? radius.lg : radius.full} borda={focado ? { borderColor: colors.brand, borderWidth: ANEL_DE_FOCO } : undefined}
      style={[{ alignItems: multiline ? 'flex-start' : 'center', flexDirection: 'row', gap: 12, minHeight: 52, paddingHorizontal: 18, paddingVertical: multiline ? 12 : 0 }, style as ViewStyle]}>
      {icone ? <Icone nome={icone} cor={colors.mutedForeground} /> : null}
      <TextInput
        {...tinta}
        multiline={multiline}
        {...props}
        onFocus={(e) => { setFocado(true); props.onFocus?.(e); }}
        onBlur={(e) => { setFocado(false); props.onBlur?.(e); }}
        // position: relative lifts the web <input> above the glass layers; outlineStyle drops the browser ring;
        // minWidth 0 lets it shrink below the width the browser derives from the font (icons stay visible).
        style={{ flex: 1, minWidth: 0, color: colors.foreground, fontFamily: fonts.body, fontSize: typography.base.fontSize, minHeight: multiline ? 66 : 48,
          textAlignVertical: multiline ? 'top' : 'center', position: 'relative', outlineStyle: 'none' } as object}
      />
      {final}
    </Glass>
  );
}
