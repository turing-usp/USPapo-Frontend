/**
 * The ```uspapo-lugar``` widget: places of any source (campus places, events' places, turmas' rooms)
 * on the campus base layer (lib/lugar).
 *
 * One pin per spot, in the accent; with several spots each is numbered, and the list below says what
 * each number is (a place's name, an event and when, a turma's rooms). Static: one SVG, cheap in a
 * scrolling chat; the frame (Moldura) expands it and saves it as an image.
 */
import React, { memo, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { BaseDoCampus } from './Mapa';
import { Carregando, Moldura, useDadosDoWidget } from './Moldura';
import { Erro, Texto } from '../ui';
import { alfinetes, buscarLugar, enquadrarAlfinetes, type Alfinete, type DadosDoLugar } from '../../lib/lugar';
import { alfa, useTheme } from '../../theme';

const ASPECTO = 1.6;
const ALTURA_MAXIMA = 280;
const RAIO = 9;

function Numero({ n, tamanho = 18 }: { n: number; tamanho?: number }) {
  const { colors, fonts } = useTheme();
  return (
    <View style={{ width: tamanho, height: tamanho, borderRadius: tamanho / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
      {/* The canvas color on the accent: 5.2:1 on light (blue), 5.7:1 on dark (orange). */}
      <Texto style={{ fontFamily: fonts.mono, fontSize: 11, lineHeight: 14, color: colors.canvas }}>{n}</Texto>
    </View>
  );
}

function Mapa({ lista, largura }: { lista: Alfinete[]; largura: number }) {
  const { colors } = useTheme();
  const altura = Math.min(ALTURA_MAXIMA, largura / ASPECTO);
  const caixa = useMemo(() => enquadrarAlfinetes(lista, largura / altura), [lista, largura, altura]);
  const px = caixa[2] / largura;
  const numerados = lista.length > 1;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`Mapa: ${lista.map((a) => a.nome).join(', ')}`}
      style={{ width: largura, height: altura, overflow: 'hidden', backgroundColor: alfa(colors.foreground, 0.03) }}>
      <Svg width={largura} height={altura} viewBox={caixa.join(' ')}>
        <BaseDoCampus px={px} />
        {lista.map((a) => (
          <React.Fragment key={a.numero}>
            <Circle cx={a.ponto[0]} cy={a.ponto[1]} r={(RAIO + 6) * px} fill={alfa(colors.accent, 0.22)} />
            <Circle cx={a.ponto[0]} cy={a.ponto[1]} r={(numerados ? RAIO : 6) * px} fill={colors.accent} stroke={colors.canvas} strokeWidth={2 * px} />
          </React.Fragment>
        ))}
      </Svg>
      {/* Numbers and names as text (fonts SVG text would not load). */}
      {lista.map((a) => {
        const [x, y] = [(a.ponto[0] - caixa[0]) / px, (a.ponto[1] - caixa[1]) / px];
        return numerados ? (
          <View key={a.numero} pointerEvents="none" style={{ position: 'absolute', left: x - RAIO, top: y - RAIO }}><Numero n={a.numero} tamanho={2 * RAIO} /></View>
        ) : (
          <View key={a.numero} pointerEvents="none" style={{ position: 'absolute', top: y - 10, maxWidth: largura * 0.5,
            ...(x > largura * 0.62 ? { right: largura - x + 14 } : { left: x + 14 }),
            paddingHorizontal: 5, borderRadius: 4, backgroundColor: alfa(colors.canvas, 0.85) }}>
            <Texto numberOfLines={1} style={{ fontSize: 13, lineHeight: 18, color: colors.foreground }}>{a.nome}</Texto>
          </View>
        );
      })}
      <Texto v="detalhe" style={{ position: 'absolute', right: 4, bottom: 2, fontSize: 9, lineHeight: 12 }}>© OpenStreetMap</Texto>
    </View>
  );
}

function Conteudo({ dados, largura }: { dados: DadosDoLugar; largura: number }) {
  const { colors, fonts, spacing, typography } = useTheme();
  const lista = useMemo(() => alfinetes(dados), [dados]);
  return (
    <View style={{ width: largura, gap: spacing.sm }}>
      <Mapa lista={lista} largura={largura} />
      <View style={{ paddingHorizontal: spacing.md, gap: spacing.sm }}>
        {lista.map((a) => (
          <View key={a.numero} style={{ flexDirection: 'row', gap: spacing.sm }}>
            {lista.length > 1 ? <Numero n={a.numero} /> : null}
            <View style={{ flex: 1 }}>
              <Texto style={{ fontFamily: fonts.title, ...typography.sm, color: colors.foreground }}>{a.nome}</Texto>
              {a.pontos.filter((p) => p.rotulo !== a.nome).map((p) => (
                <Texto key={p.id} v="legenda">
                  <Texto v="legenda" style={{ color: colors.foreground }}>{p.rotulo}</Texto>{p.detalhe ? ` · ${p.detalhe}` : ''}
                </Texto>
              ))}
            </View>
          </View>
        ))}
        {dados.avisos?.map((a) => <Erro key={a}>{a}</Erro>)}
      </View>
    </View>
  );
}

/** `pronto`: the block is complete. Items that no longer have a place leave no trace. */
export const Lugar = memo(function Lugar({ campos, pronto }: { campos: Record<string, string>; pronto: boolean }) {
  const { spacing } = useTheme();
  const estado = useDadosDoWidget(buscarLugar, campos, pronto);
  const [largura, setLargura] = useState(0);
  if (estado.tipo === 'sumiu') return null;
  const dados = estado.tipo === 'pronto' ? estado.dados : null;
  const unico = dados?.pontos.length === 1 ? dados.pontos[0] : null;
  return (
    <Moldura titulo={unico ? unico.nome : 'Onde fica'} detalhe={dados && !unico ? `${dados.pontos.length} lugares` : undefined}
      fonte={dados?.fontes.join(' · ')} arquivo="uspapo-lugar" pronto={!!dados && largura > 0}
      ampliado={(l) => (dados ? <Conteudo dados={dados} largura={Math.min(l, 640)} /> : null)}>
      <View onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width))} style={{ paddingTop: spacing.xs, minHeight: dados ? undefined : 120 }}>
        {dados && largura ? <Conteudo dados={dados} largura={largura} />
          : estado.tipo === 'falhou' ? (
            <View style={{ flex: 1, minHeight: 120, alignItems: 'center', justifyContent: 'center' }}>
              <Texto v="legenda">Não consegui consultar o mapa agora.</Texto>
            </View>
          ) : <Carregando altura={120} />}
      </View>
    </Moldura>
  );
});
