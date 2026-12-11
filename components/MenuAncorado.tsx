/**
 * Small glass menus anchored to what opened them: the kebab button of a conversation in the drawer,
 * or a finger's long press (a conversation, a message). They pop out of that point, in the front of
 * their glass layer (NaFrente), blurring what they float over.
 */
import React, { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Reanimated from 'react-native-reanimated';

import Glass, { NaFrente, useAreaDaCamada, type AreaDaCamada } from './Glass';
import { Icone, type NomeIcone } from './icons';
import { useSurgimento } from './Movimento';
import { ItemDeMenu, LinhaTocavel } from './ui';
import { useFecharComVoltar } from '../lib/voltar';
import { useTheme } from '../theme';

const LARGURA = 220;
/** One 44pt row; the menu's padding adds 8. */
const LINHA = 44;

/** What opened the menu, in window coordinates: the menu opens below it (above when the bottom would clip), right-aligned to it. */
export type Ancora = { direita: number; topo: number; base: number };
export type ItemDoMenu = { icone: NomeIcone; rotulo: string; acao: () => void };
export type MenuAberto = { itens: ItemDoMenu[]; ancora: Ancora };

/** A long press at (x, y): the menu opens centered under the finger, or above it. */
export const ancoraDoToque = (x: number, y: number): Ancora => ({ direita: x + LARGURA / 2, topo: y - 12, base: y + 12 });

/** Gap kept between the menu and the edges of its area. */
const MARGEM = 8;

/**
 * Where a menu of `linhas` rows opens for `ancora`, kept inside `area` (its glass layer: the screen,
 * or the open drawer): below the anchor, or above it when the bottom would clip; right-aligned to it.
 * `origem` is the point it grows from, in its own box (the anchor, clamped to the menu).
 */
export function posicaoDoMenu(ancora: Ancora, linhas: number, area: AreaDaCamada) {
  const { direita, topo, base } = ancora;
  const altura = linhas * LINHA + 8;
  const left = Math.max(MARGEM, Math.min(direita - LARGURA, area.largura - LARGURA - MARGEM));
  const abaixo = base + altura + MARGEM < area.altura;
  const top = abaixo ? base + 4 : Math.max(MARGEM, topo - altura - 4);
  const origem = `${Math.round(Math.min(LARGURA, Math.max(0, direita - left)))}px ${abaixo ? 0 : altura}px`;
  return { left, top, origem };
}

/** The kebab button; `aoSobrevoar` tells its row whether the mouse is over it (web), so the row stays lit. */
export function BotaoAcoes({ rotulo, aoAbrir, aoSobrevoar, aberto = false }: {
  rotulo: string; aoAbrir: (ancora: Ancora) => void; aoSobrevoar?: (sobre: boolean) => void; aberto?: boolean;
}) {
  const { colors } = useTheme();
  const botao = useRef<View>(null);
  return (
    <LinhaTocavel ref={botao} accessibilityLabel={rotulo} aria-expanded={aberto} hitSlop={6}
      {...(Platform.OS === 'web' ? { dataSet: { 'acoes-conversa': '', aberto: String(aberto) } } : {})}
      onPress={() => botao.current?.measureInWindow((x, y, w, h) => aoAbrir({ direita: x + w, topo: y, base: y + h }))}
      onHoverIn={() => aoSobrevoar?.(true)} onHoverOut={() => aoSobrevoar?.(false)}
      style={{ padding: 6 }}>
      <Icone nome="kebab" cor={colors.mutedForeground} tamanho={18} />
    </LinhaTocavel>
  );
}

/**
 * Its glass layer must start at the window's origin (the anchor is in window coordinates): the
 * screens' layer and the open drawer's do. It stays inside that layer (`posicaoDoMenu`), so a menu
 * opened in the drawer never spills over the scrim. A new menu is a new anchor; while it leaves it
 * stays where it was. Choosing an item closes it.
 */
export function MenuAncorado({ aberto, aoFechar }: { aberto: MenuAberto | null; aoFechar: () => void }) {
  const { radius, spacing } = useTheme();
  const janela = useWindowDimensions();
  const area = useAreaDaCamada() ?? { largura: janela.width, altura: janela.height };
  const [ultimo, setUltimo] = useState(aberto);
  if (aberto && aberto.ancora !== ultimo?.ancora) setUltimo(aberto);
  const visivel = !!aberto;
  const { montado, movimento, conteudo } = useSurgimento(visivel, { de: 0.8 });

  useFecharComVoltar(visivel, aoFechar);

  const menu = aberto ?? ultimo;
  if (!menu || !montado) return null;
  const { left, top, origem } = posicaoDoMenu(menu.ancora, menu.itens.length, area);

  return (
    <NaFrente>
      <View pointerEvents={visivel ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
        <Pressable accessibilityLabel="Fechar menu" onPress={aoFechar} style={StyleSheet.absoluteFill} />
        <Glass desfoque radius={radius.lg} movimento={movimento} origem={origem}
          style={{ position: 'absolute', left, top, width: LARGURA, padding: spacing.xs }}>
          <Reanimated.View style={conteudo}>
            {menu.itens.map((item) => (
              <ItemDeMenu key={item.rotulo} icone={item.icone} rotulo={item.rotulo} onPress={() => {
                aoFechar();
                item.acao();
              }} />
            ))}
          </Reanimated.View>
        </Glass>
      </View>
    </NaFrente>
  );
}
