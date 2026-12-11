/**
 * The composer: a brand-edged glass pill with an auto-growing input, voice
 * dictation (mic) and send/stop, which pops in once there is something to send. Enter sends on
 * web (Shift+Enter breaks the line).
 */
import React, { useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, TextInput, View, type NativeSyntheticEvent, type TextInputKeyPressEventData } from 'react-native';

import Glass from './Glass';
import { Icone } from './icons';
import { Pressionavel, Surgir } from './Movimento';
import { Erro, LinhaTocavel, useTintaDeCampo } from './ui';
import { useDitado } from '../lib/device';
import { alfa, useTheme } from '../theme';

const ALVO = 44;
/** The pill's padding; its corners are concentric with the round buttons inside (half a target plus this). */
const RECUO = 8;
const RAIO = ALVO / 2 + RECUO;
const LINHA = 24;
const PADDING_V = 10;
const ALTURA_MAX = LINHA * 6 + PADDING_V * 2;
const limitar = (h: number) => (Number.isFinite(h) && h > 0 ? Math.min(Math.max(ALVO, Math.ceil(h)), ALTURA_MAX) : ALVO);

export type ComposerProps = {
  value: string;
  onChange: (texto: string) => void;
  onSubmit: (texto: string) => void;
  placeholder?: string;
  respondendo?: boolean;
  onStop?: () => void;
  desfoque?: boolean;
};

export default function Composer({ value, onChange, onSubmit, placeholder = 'Pergunte sobre a USP', respondendo, onStop, desfoque }: ComposerProps) {
  const { colors, fonts, radius, typography } = useTheme();
  const tinta = useTintaDeCampo();
  const [altura, setAltura] = useState(ALVO);
  const entrada = useRef<TextInput | null>(null);
  const ultimoEnvio = useRef(0);
  const ditado = useDitado(onChange);
  const temTexto = value.trim().length > 0;
  const enviar = () => {
    // One question per press: a hardware Enter (key down and up) or a double tap would send it twice.
    if (!temTexto || respondendo || Date.now() - ultimoEnvio.current < 800) return;
    ultimoEnvio.current = Date.now();
    if (ditado.ouvindo) void ditado.alternar(value);
    onSubmit(value);
  };

  // Web: release the height before reading scrollHeight, or every keystroke ratchets the box up.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const no = entrada.current as unknown as HTMLTextAreaElement | null;
    if (!no?.style) return;
    const anterior = no.style.height;
    no.style.height = 'auto';
    const conteudo = no.scrollHeight;
    no.style.height = anterior;
    setAltura(limitar(conteudo));
  }, [value]);

  const aoTeclar = (e: NativeSyntheticEvent<TextInputKeyPressEventData>) => {
    const tecla = e.nativeEvent as TextInputKeyPressEventData & { shiftKey?: boolean; isComposing?: boolean };
    if (Platform.OS !== 'web' || tecla.key !== 'Enter' || tecla.shiftKey || tecla.isComposing) return;
    (e as unknown as { preventDefault: () => void }).preventDefault();
    enviar();
  };

  // Send is the brand orange; Parar is the text color (the palette has no red), each with its own ink.
  const acao = respondendo
    ? { rotulo: 'Parar', icone: 'parar' as const, fundo: colors.foreground, tinta: colors.canvas }
    : temTexto
      ? { rotulo: 'Enviar pergunta', icone: 'enviar' as const, fundo: colors.brand, tinta: colors.brandForeground }
      : null;

  return (
    <View>
      <Glass desfoque={desfoque} radius={RAIO} borda={{ borderColor: colors.brand, borderWidth: 1.5 }} style={styles.pilula}>
        <TextInput
          ref={entrada}
          {...(Platform.OS === 'web' ? { rows: 1 } : null)}
          value={value}
          onChangeText={onChange}
          // iOS reports the content with its padding; Android without it (the web measures above).
          onContentSizeChange={(e) => Platform.OS !== 'web'
            && setAltura(limitar(e.nativeEvent.contentSize.height + (Platform.OS === 'ios' ? 0 : PADDING_V * 2)))}
          onKeyPress={aoTeclar}
          onSubmitEditing={enviar}
          submitBehavior="submit"
          editable={!respondendo}
          multiline
          maxLength={4000}
          placeholder={ditado.ouvindo ? 'Ouvindo…' : placeholder}
          {...tinta}
          accessibilityLabel="Pergunta"
          style={[styles.entrada, { color: colors.foreground, fontFamily: fonts.body, fontSize: typography.base.fontSize, height: altura }]}
        />
        {ditado.disponivel && !respondendo ? (
          <LinhaTocavel raio="full" accessibilityLabel={ditado.ouvindo ? 'Parar ditado' : 'Ditar pergunta'}
            onPress={() => void ditado.alternar(value)} destaque={ditado.ouvindo ? alfa(colors.brand, 0.15) : undefined} style={styles.alvo}>
            <Icone nome="microfone" cor={ditado.ouvindo ? colors.brand : colors.mutedForeground} tamanho={22} traco={2} />
          </LinhaTocavel>
        ) : null}
        {acao ? (
          <Surgir key={acao.icone} de={0.4}>
            <Pressionavel accessibilityRole="button" accessibilityLabel={acao.rotulo} onPress={respondendo ? onStop : enviar}
              desbotar aperto={0.86} style={styles.alvo}>
              <View style={[styles.disco, { backgroundColor: acao.fundo, borderRadius: radius.full }]}>
                <Icone nome={acao.icone} cor={acao.tinta} tamanho={20} traco={2.5} />
              </View>
            </Pressionavel>
          </Surgir>
        ) : null}
      </Glass>
      {ditado.erro ? <View style={{ marginTop: 6 }}><Erro centro>{ditado.erro}</Erro></View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  pilula: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: RECUO, paddingLeft: 2 * RECUO, width: '100%' },
  alvo: { width: ALVO, height: ALVO, alignItems: 'center', justifyContent: 'center' },
  disco: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  // position: relative lifts the web textarea above the glass layers.
  entrada: { flex: 1, minWidth: 0, position: 'relative', paddingVertical: PADDING_V, lineHeight: LINHA, textAlignVertical: 'center', outlineStyle: 'none' } as object,
});
