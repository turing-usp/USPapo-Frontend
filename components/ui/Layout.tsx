import React, { type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Glass from '../Glass';
import { Icone } from '../icons';
import { useTheme } from '../../theme';
import { Botao } from './Botoes';
import { Assinatura, Marca } from './Marca';
import { Texto } from './Texto';

/** An error or failure: the alert mark in the brand orange beside the text (the palette has no red). */
export function Erro({ children, centro, onPress }: { children: ReactNode; centro?: boolean; onPress?: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <View role="alert" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, alignSelf: centro ? 'center' : 'stretch', maxWidth: '100%' }}>
      <View style={{ paddingTop: 2 }}><Icone nome="alerta" cor={colors.brand} tamanho={16} traco={2} /></View>
      <Texto v="suave" cor={colors.foreground} onPress={onPress} style={{ flexShrink: 1, textAlign: centro ? 'center' : 'left' }}>{children}</Texto>
    </View>
  );
}

/** Content column: the old `.app-container` (or the narrower chat measure). */
export function Coluna({ children, chat, style, pointerEvents }: {
  children: ReactNode; chat?: boolean; style?: StyleProp<ViewStyle>; pointerEvents?: 'box-none' | 'auto';
}) {
  const { layout } = useTheme();
  const { width } = useWindowDimensions();
  return (
    <View pointerEvents={pointerEvents} style={[{ width: '100%', alignSelf: 'center', maxWidth: chat ? layout.chatMaxWidth : layout.containerMaxWidth,
      paddingHorizontal: layout.gutter(width) }, style]}>
      {children}
    </View>
  );
}

/** A glass card with an optional section title (settings, admin panels). */
export function Cartao({ titulo, children, style }: { titulo?: string; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { radius, spacing } = useTheme();
  return (
    <Glass radius={radius.lg} style={[{ gap: spacing.md, padding: spacing.lg }, style as ViewStyle]}>
      {titulo ? <Texto v="secao">{titulo}</Texto> : null}
      {children}
    </Glass>
  );
}

/** Centered message with an optional action (empty, error and not-found states). */
export function Estado({ titulo, mensagem, acao, aoAgir }: { titulo?: string; mensagem: string; acao?: string; aoAgir?: () => void }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: spacing.sm, padding: spacing.xl }}>
      {titulo ? <Texto v="subtitulo" centro>{titulo}</Texto> : null}
      <Texto v="suave" centro>{mensagem}</Texto>
      {acao && aoAgir ? <Botao v="secundario" compacto rotulo={acao} onPress={aoAgir} style={{ marginTop: spacing.sm }} /> : null}
    </View>
  );
}

/**
 * Centered, keyboard-aware single column for the auth screens (the old `max-w-md` card), between
 * the USPapo brand and the Turing signature, like the home.
 */
export function ColunaCentral({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
        <SafeAreaView style={{ width: '100%', maxWidth: 448, gap: spacing.lg }}>
          <View style={{ alignItems: 'center', marginBottom: spacing.sm }}><Marca logo={32} fonte={30} /></View>
          {children}
          <View style={{ marginTop: spacing.lg }}><Assinatura /></View>
        </SafeAreaView>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
