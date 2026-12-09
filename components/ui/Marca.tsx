import React from 'react';
import { Text, View } from 'react-native';

import { LogoUSPapo, TuringWordmark } from '../icons';
import { useTheme } from '../../theme';
import { Texto } from './Texto';

/** The USPapo brand: its orange mark and its name in Changa, in the accent (the manual's two primaries on light). */
export function Marca({ logo, fonte, coluna }: { logo: number; fonte: number; coluna?: boolean }) {
  const { colors, fonts, spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', flexDirection: coluna ? 'column' : 'row', gap: coluna ? spacing.xs : spacing.sm }}>
      <LogoUSPapo size={logo} />
      <Text style={{ fontFamily: fonts.title, fontSize: fonte, lineHeight: Math.round(fonte * 1.25), color: colors.accent }}>USPapo</Text>
    </View>
  );
}

/**
 * The USPapo mark on a widget (the right end of its footer, beside the data's source: in the chat,
 * full screen and in the saved PNG): the mark and the name, quiet. Screen readers skip it.
 */
export function MarcaDagua() {
  const { colors, fonts } = useTheme();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start' }}>
      <LogoUSPapo size={13} />
      <Text style={{ fontFamily: fonts.title, fontSize: 12, lineHeight: 16, color: colors.mutedForeground }}>USPapo</Text>
    </View>
  );
}

/** "Desenvolvido por" and the Turing imagotype (its colors on light, its white form on dark). */
export function Assinatura({ inicio }: { inicio?: boolean }) {
  const { escuro, spacing } = useTheme();
  return (
    <View accessibilityLabel="Desenvolvido pelo Turing USP"
      style={{ flexDirection: 'row', alignItems: 'center', justifyContent: inicio ? 'flex-start' : 'center', gap: spacing.sm }}>
      <Texto v="suave">Desenvolvido por</Texto>
      <TuringWordmark size={104} branco={escuro} />
    </View>
  );
}
