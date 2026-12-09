import React, { useState, type Ref } from 'react';
import { Platform, Pressable, type PressableProps, type View, type StyleProp, type ViewStyle } from 'react-native';

import { Icone, type NomeIcone } from '../icons';
import type { EstadoDoToque } from '../Movimento';
import { alfa, useTheme } from '../../theme';
import { Texto } from './Texto';

export type { EstadoDoToque };

/** The tint behind a pressable row or icon: light under the mouse, stronger while pressed. */
export function tintaDoToque({ pressed, hovered }: EstadoDoToque, cor: string): string {
  return pressed ? alfa(cor, 0.1) : hovered ? alfa(cor, 0.06) : 'transparent';
}

/** A row lit at rest (Novo chat, the profile with its menu open): the mouse and the finger still show on it. */
export function tintaDoDestaque({ pressed, hovered }: EstadoDoToque, cor: string): string {
  return alfa(cor, pressed ? 0.14 : hovered ? 0.1 : 0.06);
}

type LinhaTocavelProps = Omit<PressableProps, 'style'> & {
  /** Corner radius, from the theme's scale. */
  raio?: 'sm' | 'md' | 'lg' | 'full';
  /** The ink the tint is made of (the text color by default). */
  cor?: string;
  /** A fixed tint for a chosen row (selected, open): replaces the hover and pressed tints. */
  destaque?: string;
  /** Lit at rest (see `tintaDoDestaque`). */
  acesa?: boolean;
  /** Static layout style; the tint and the radius come from here. */
  style?: StyleProp<ViewStyle>;
  ref?: Ref<View>;
};

/**
 * The one pressable row (and icon, and toggle): a tint under the mouse, a stronger one while
 * pressed, and the same light tint under keyboard focus (the brand ring itself is drawn by the
 * web's `:focus-visible` rule). Rows with a chosen state pass `destaque`.
 */
export function LinhaTocavel({ raio = 'md', cor, destaque, acesa, style, onFocus, onBlur, ...props }: LinhaTocavelProps) {
  const { colors, radius } = useTheme();
  const [focado, setFocado] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      onFocus={(e) => {
        // Focus by keyboard only: a click also focuses, and must not leave the tint behind.
        if (Platform.OS === 'web') setFocado(!!(e.target as unknown as HTMLElement).matches?.(':focus-visible'));
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setFocado(false);
        onBlur?.(e);
      }}
      style={(estado) => [
        style,
        { borderRadius: radius[raio], backgroundColor: destaque ?? (acesa ? tintaDoDestaque : tintaDoToque)({ ...estado, hovered: estado.hovered || focado }, cor ?? colors.foreground) },
      ]}
    />
  );
}

/** A row of a pop-up menu (the account menu, the conversation actions), with an optional icon. */
export function ItemDeMenu({ rotulo, icone, onPress }: { rotulo: string; icone?: NomeIcone; onPress: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <LinhaTocavel onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44, paddingHorizontal: spacing.md }}>
      {icone ? <Icone nome={icone} cor={colors.mutedForeground} tamanho={18} /> : null}
      <Texto v="suave" cor={colors.foreground}>{rotulo}</Texto>
    </LinhaTocavel>
  );
}
