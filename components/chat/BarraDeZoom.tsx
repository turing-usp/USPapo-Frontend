/** The full-screen viewer's controls: the zoom bar, and the pan arrows once zoomed in. */
import React, { memo, useState } from 'react';
import { runOnJS, useAnimatedReaction, type SharedValue } from 'react-native-reanimated';

import Glass from '../Glass';
import { BotaoDeIcone, Texto } from '../ui';
import { PASSO_DO_MOVER, type Limites, type Pinca } from '../../lib/zoom-hooks';
import { useTheme } from '../../theme';

/**
 * The zoom bar: −, the percentage (100% is the fitted sheet; pressed, it goes back there) and +.
 * It follows the zoom once a pinch ends (to the nearest 5%), and only it re-renders.
 */
export const BarraDeZoom = memo(function BarraDeZoom({ s, limites, pinca, passo, voltar, mover }: {
  s: SharedValue<number>; limites: SharedValue<Limites>; pinca: SharedValue<Pinca>;
  passo: (d: 1 | -1) => void; voltar: () => void; mover: (dx: number, dy: number) => void;
}) {
  const { radius, spacing } = useTheme();
  const [estado, setEstado] = useState({ percentual: 100, noMinimo: true, noMaximo: false });
  useAnimatedReaction(() => {
    if (pinca.get().ativa) return null;
    const { base, minimo, maximo } = limites.get();
    const escala = s.get();
    return { percentual: Math.round((escala / base) * 20) * 5, noMinimo: escala <= minimo * 1.01, noMaximo: escala >= maximo * 0.99 };
  }, (agora, antes) => {
    if (agora && (!antes || agora.percentual !== antes.percentual || agora.noMinimo !== antes.noMinimo || agora.noMaximo !== antes.noMaximo)) {
      runOnJS(setEstado)(agora);
    }
  });
  return (
    <>
      {/* Zoomed in, the drag has buttons too: each one moves the sheet to show what lies that way. */}
      {estado.percentual > 100 ? (
        <Glass desfoque radius={radius.full} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: 4 }}>
          <BotaoDeIcone icone="setaEsquerda" rotulo="Ver mais à esquerda" lado={40} tamanho={20} onPress={() => mover(PASSO_DO_MOVER, 0)} />
          <BotaoDeIcone icone="enviar" rotulo="Ver mais acima" lado={40} tamanho={20} onPress={() => mover(0, PASSO_DO_MOVER)} />
          <BotaoDeIcone icone="descer" rotulo="Ver mais abaixo" lado={40} tamanho={20} onPress={() => mover(0, -PASSO_DO_MOVER)} />
          <BotaoDeIcone icone="seta" rotulo="Ver mais à direita" lado={40} tamanho={20} onPress={() => mover(-PASSO_DO_MOVER, 0)} />
        </Glass>
      ) : null}
      <Glass desfoque radius={radius.full} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs, padding: 4 }}>
        <BotaoDeIcone icone="zoomMenos" rotulo="Diminuir o zoom" lado={40} tamanho={22} desabilitado={estado.noMinimo}
          onPress={() => passo(-1)} />
        <Texto v="detalhe" accessibilityRole="button" accessibilityLabel={`Zoom de ${estado.percentual}%: voltar a 100%`}
          onPress={voltar} style={{ minWidth: 52, textAlign: 'center' }}>{estado.percentual}%</Texto>
        <BotaoDeIcone icone="zoomMais" rotulo="Aumentar o zoom" lado={40} tamanho={22} desabilitado={estado.noMaximo}
          onPress={() => passo(1)} />
      </Glass>
    </>
  );
});

