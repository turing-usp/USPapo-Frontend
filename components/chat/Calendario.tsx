/**
 * The ```uspapo-calendario``` widget (and the older ```uspapo-grade```): items of any source in one
 * calendar (lib/calendario lays them out).
 *
 * - Semana: days across (today's in the accent), time down in proportion with the exact start and
 *   end times on the axis, long empty stretches folded into a thin band, all-day items in a strip on
 *   top. Without dates it is the timetable of a set of turmas.
 * - Mês: a grid of days, each with its first items and how many more.
 * - Agenda: a list by day, with the time, the place, the entity and the link.
 *
 * Each group (a discipline, a sponsor's calendar) takes a palette hue at a lower opacity with its edge
 * in the full hue; the text stays in the text color (7:1 or more on every tint), codes are Roboto
 * Mono. A clash is two blocks side by side with a dashed outline and a line under the grid with the
 * alert mark (the palette has no red). The legend names each group, and says when it is sponsored.
 * Static Views, cheap in a scrolling chat; the frame (Moldura) expands it and saves it as an image.
 */
import React, { memo, useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Linking, View } from 'react-native';

import { Carregando, Moldura, useDadosDoWidget } from './Moldura';
import { Icone } from '../icons';
import { Erro, Texto } from '../ui';
import {
  buscarCalendario, camposDoCalendario, descreverSemana, hojeIso, horarioDe, montarAgenda, montarMes, montarSemana,
  nomeDaColuna, tituloDoCalendario, tituloDoDia, visaoDe, type DadosDoCalendario, type Semana,
} from '../../lib/calendario';
import { duracao, hora, rotuloDasTurmas } from '../../lib/grade';
import { alfa, paleta, useTheme } from '../../theme';

/**
 * Each group's hue and its block's opacity, hues far apart first; the two neutrals differ in
 * lightness (scripted contrast: sigla ≥ 7:1, turmas ≥ 4.5:1).
 */
const TINTAS: Record<'claro' | 'escuro', readonly (readonly [string, number])[]> = {
  claro: [[paleta.laranja, 0.4], [paleta.azul, 0.3], [paleta.amarelo, 0.55], [paleta.cinzaClaro, 0.22], [paleta.azulEscuro, 0.3]],
  escuro: [[paleta.laranja, 0.4], [paleta.azul, 0.55], [paleta.amarelo, 0.3], [paleta.claro, 0.22], [paleta.cinzaClaro, 0.25]],
};
/** The time axis and the weekday row. */
const EIXO = 40;
const CABECALHO = 24;
const FAIXA_DIA_INTEIRO = 18;
/** Roboto Mono's advance is 0.6 em: a sigla's width is exact. */
const AVANCO = 0.6;
const SEMANA_DO_MES = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const POR_DIA_DO_MES = 2;

function useTintas() {
  const { escuro } = useTheme();
  const tintas = TINTAS[escuro ? 'escuro' : 'claro'];
  return (cor: number) => {
    const [matiz, opacidade] = tintas[cor % tintas.length];
    return { borda: matiz, fundo: alfa(matiz, opacidade) };
  };
}

/** A code's block: the sigla whole when it fits at 9.5 px, else split after its letters; the turmas below when there is room. */
function CodigoDoBloco({ sigla, marcas, largura, altura }: { sigla: string; marcas: string[]; largura: number; altura: number }) {
  const { colors, fonts } = useTheme();
  const util = largura - 9;
  const inteira = util >= 7 * AVANCO * 9.5;
  const fonte = Math.max(8, Math.min(12, Math.floor((util / ((inteira ? 7 : 4) * AVANCO)) * 2) / 2));
  const linha = Math.ceil(fonte * 1.2);
  const linhas = inteira ? [sigla] : [sigla.slice(0, 3), sigla.slice(3)];
  const cabem = Math.max(1, Math.floor((altura - 4) / linha));
  const estilo = { fontFamily: fonts.mono, fontSize: fonte, lineHeight: linha, color: colors.foreground };
  return (
    <>
      {linhas.slice(0, cabem).map((texto) => <Texto key={texto} numberOfLines={1} ellipsizeMode="clip" style={estilo}>{texto}</Texto>)}
      {cabem > linhas.length && marcas.length ? (
        <Texto numberOfLines={1} ellipsizeMode="clip" style={[estilo, { fontSize: Math.min(fonte, 10.5), color: alfa(colors.foreground, 0.8) }]}>
          {rotuloDasTurmas(marcas)}
        </Texto>
      ) : null}
    </>
  );
}

/** Any other block: its text, as many lines as fit. */
function TextoDoBloco({ texto, altura }: { texto: string; altura: number }) {
  const { colors, fonts } = useTheme();
  const linha = 13;
  return (
    <Texto numberOfLines={Math.max(1, Math.floor((altura - 4) / linha))}
      style={{ fontFamily: fonts.body, fontSize: 10.5, lineHeight: linha, color: colors.foreground }}>{texto}</Texto>
  );
}

function DesenhoDaSemana({ semana, largura }: { semana: Semana; largura: number }) {
  const { colors, fonts, spacing, typography } = useTheme();
  const tinta = useTintas();
  const coluna = (largura - EIXO - spacing.sm) / semana.colunas.length;
  const hoje = hojeIso();
  const diaDeHoje = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'][new Date().getDay()];
  const ehHoje = (i: number) => (semana.colunas[i].data ? semana.colunas[i].data === hoje : semana.colunas[i].dia === diaDeHoje);
  const linha = alfa(colors.foreground, 0.08);
  const filas = semana.colunas.map((_, i) => semana.diaInteiro.filter((d) => d.coluna === i));
  const topo = Math.max(0, ...filas.map((f) => f.length)) * (FAIXA_DIA_INTEIRO + 2);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={descreverSemana(semana)} style={{ width: largura }}>
      <View style={{ flexDirection: 'row', height: CABECALHO, marginLeft: EIXO, alignItems: 'flex-end' }}>
        {semana.colunas.map((c, i) => (
          <Texto key={`${c.dia}${c.data}`} numberOfLines={1} style={{ width: coluna, textAlign: 'center', fontFamily: fonts.title, ...typography.xs,
            color: ehHoje(i) ? colors.accent : colors.mutedForeground }}>{nomeDaColuna(c)}</Texto>
        ))}
      </View>
      {topo ? (
        <View style={{ height: topo + 2, marginLeft: EIXO }}>
          {filas.map((fila, i) => fila.map((d, n) => {
            const { borda, fundo } = tinta(d.cor);
            return (
              <View key={`${i}${d.rotulo}`} style={{ position: 'absolute', top: 2 + n * (FAIXA_DIA_INTEIRO + 2), left: i * coluna + 1.5,
                width: coluna - 3, height: FAIXA_DIA_INTEIRO, borderRadius: 4, borderLeftWidth: 3, borderLeftColor: borda,
                backgroundColor: fundo, paddingHorizontal: 3, justifyContent: 'center', overflow: 'hidden' }}>
                <Texto numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 10, lineHeight: 13, color: colors.foreground }}>{d.rotulo}</Texto>
              </View>
            );
          }))}
        </View>
      ) : null}
      <View style={{ height: semana.altura }}>
        {semana.pausas.map((p) => (
          <View key={p.y} style={{ position: 'absolute', top: p.y, height: p.altura, left: EIXO, right: spacing.sm, backgroundColor: alfa(colors.foreground, 0.04) }} />
        ))}
        {semana.colunas.slice(1).map((c, i) => (
          <View key={`${c.dia}${c.data}`} style={{ position: 'absolute', top: 0, bottom: 0, width: 1, left: EIXO + (i + 1) * coluna, backgroundColor: linha }} />
        ))}
        {semana.marcas.map((m) => (
          <React.Fragment key={m.minuto}>
            <View style={{ position: 'absolute', top: m.y, height: 1, left: EIXO - 4, right: spacing.sm, backgroundColor: linha }} />
            <Texto v="detalhe" style={{ position: 'absolute', top: m.y - 7, left: 0, width: EIXO - 7, textAlign: 'right',
              fontSize: 10, lineHeight: 14 }}>{hora(m.minuto)}</Texto>
          </React.Fragment>
        ))}
        {semana.blocos.map((b) => {
          const { borda, fundo } = tinta(b.cor);
          const faixa = coluna / b.faixas;
          const y = semana.y(b.inicio) + 1;
          const altura = semana.y(b.fim) - y - 1;
          const larguraDoBloco = faixa - 3;
          return (
            <View key={`${b.coluna}${b.inicio}-${b.fim}${b.grupo}${b.rotulo}`} style={{
              position: 'absolute', top: y, height: altura, left: EIXO + b.coluna * coluna + b.faixa * faixa + 1.5,
              width: larguraDoBloco, borderRadius: 6, borderLeftWidth: 3, borderLeftColor: borda, backgroundColor: fundo,
              paddingLeft: 4, paddingRight: 2, paddingTop: 2, overflow: 'hidden',
            }}>
              {b.codigo ? <CodigoDoBloco sigla={b.rotulo} marcas={b.marcas} largura={larguraDoBloco} altura={altura} />
                : <TextoDoBloco texto={b.rotulo} altura={altura} />}
              {b.choque ? (
                <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: -3, borderRadius: 6,
                  borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.foreground }} />
              ) : null}
            </View>
          );
        })}
      </View>
      {semana.choques.map((c) => (
        <View key={`${c.coluna}${c.inicio}${c.rotulos.join()}`} style={{ flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm }}>
          <View style={{ paddingTop: 1 }}><Icone nome="alerta" cor={colors.brand} tamanho={15} traco={2} /></View>
          <Texto v="legenda" style={{ flex: 1, color: colors.foreground }}>
            Choque {nomeDaColuna(semana.colunas[c.coluna])}, {hora(c.inicio)}–{hora(c.fim)}: {c.rotulos[0]} × {c.rotulos[1]}
          </Texto>
        </View>
      ))}
    </View>
  );
}

function DesenhoDoMes({ dados, largura }: { dados: DadosDoCalendario; largura: number }) {
  const { colors, fonts, spacing, typography } = useTheme();
  const tinta = useTintas();
  const semanas = useMemo(() => montarMes(dados), [dados]);
  const cor = (grupo: string) => Math.max(0, dados.grupos.findIndex((g) => g.chave === grupo));
  const celula = (largura - 2 * spacing.sm) / 7;
  const hoje = hojeIso();
  return (
    <View accessible accessibilityRole="image" style={{ width: largura, paddingHorizontal: spacing.sm }}
      accessibilityLabel={montarAgenda(dados).map((d) => `${tituloDoDia(d.data)}: ${d.itens.map((i) => i.titulo).join(', ')}`).join('. ')}>
      <View style={{ flexDirection: 'row' }}>
        {SEMANA_DO_MES.map((d) => (
          <Texto key={d} style={{ width: celula, textAlign: 'center', fontFamily: fonts.title, ...typography.xs, color: colors.mutedForeground }}>{d}</Texto>
        ))}
      </View>
      {semanas.map((semana) => (
        <View key={semana[0].data} style={{ flexDirection: 'row', borderTopWidth: 1, borderTopColor: alfa(colors.foreground, 0.08) }}>
          {semana.map((dia) => (
            <View key={dia.data} style={{ width: celula, minHeight: 54, padding: 2, gap: 2, opacity: dia.doMes ? 1 : 0.35 }}>
              <Texto v="detalhe" style={{ fontSize: 10, lineHeight: 13, color: dia.data === hoje ? colors.accent : colors.mutedForeground }}>
                {Number(dia.data.slice(8, 10))}
              </Texto>
              {dia.itens.slice(0, POR_DIA_DO_MES).map((item) => {
                const { borda, fundo } = tinta(cor(item.grupo));
                return (
                  <View key={`${item.id}${item.inicio}`} style={{ borderRadius: 3, borderLeftWidth: 2, borderLeftColor: borda, backgroundColor: fundo, paddingHorizontal: 2 }}>
                    <Texto numberOfLines={1} style={{ fontFamily: item.tipo === 'aula' ? fonts.mono : fonts.body, fontSize: 9, lineHeight: 12, color: colors.foreground }}>
                      {item.rotulo}
                    </Texto>
                  </View>
                );
              })}
              {dia.itens.length > POR_DIA_DO_MES ? (
                <Texto v="detalhe" style={{ fontSize: 9, lineHeight: 12 }}>+{dia.itens.length - POR_DIA_DO_MES}</Texto>
              ) : null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

function ListaDaAgenda({ dados, largura }: { dados: DadosDoCalendario; largura: number }) {
  const { colors, fonts, spacing, typography } = useTheme();
  const tinta = useTintas();
  const cor = (grupo: string) => Math.max(0, dados.grupos.findIndex((g) => g.chave === grupo));
  const hoje = hojeIso();
  return (
    <View style={{ width: largura, paddingHorizontal: spacing.md, gap: spacing.md }}>
      {montarAgenda(dados).map(({ data, itens }) => (
        <View key={data} style={{ gap: spacing.xs }}>
          <Texto style={{ fontFamily: fonts.title, ...typography.sm, color: data === hoje ? colors.accent : colors.foreground }}>{tituloDoDia(data)}</Texto>
          {itens.map((item) => {
            const { borda } = tinta(cor(item.grupo));
            const lugar = [item.local, item.tipo === 'evento' ? item.detalhe : null].filter(Boolean).join(' · ');
            return (
              <View key={`${item.id}${item.inicio}`} style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ width: 3, borderRadius: 2, backgroundColor: borda }} />
                <View style={{ flex: 1 }}>
                  <Texto v="detalhe" style={{ color: colors.foreground }}>{horarioDe(item)}</Texto>
                  <Texto style={{ ...typography.sm }}>{item.tipo === 'aula' ? `${item.rotulo} ${item.titulo}` : item.titulo}</Texto>
                  {lugar ? <Texto v="legenda">{lugar}</Texto> : null}
                  {item.url ? (
                    <Texto v="link" accessibilityRole="link" onPress={() => void Linking.openURL(item.url as string)}>
                      {new URL(item.url).hostname}
                    </Texto>
                  ) : null}
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function Legenda({ dados, largura }: { dados: DadosDoCalendario; largura: number }) {
  const { colors, spacing } = useTheme();
  const tinta = useTintas();
  // Two columns where they fit (the web, a tablet, the full-screen viewer on a wide screen).
  const colunas = largura >= 560 ? 2 : 1;
  const item = (largura - 2 * spacing.md - (colunas - 1) * spacing.lg) / colunas;
  const marcas = (chave: string) => [...new Set(dados.itens.filter((i) => i.grupo === chave && i.tipo === 'aula').map((i) => i.detalhe))];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.lg, rowGap: spacing.sm, padding: spacing.md, paddingBottom: spacing.sm }}>
      {dados.grupos.map((g, i) => {
        const { borda, fundo } = tinta(i);
        return (
          <View key={g.chave} style={{ width: item, flexDirection: 'row', gap: spacing.sm }}>
            <View style={{ width: 12, height: 12, marginTop: 3, borderRadius: 3, borderLeftWidth: 3, borderLeftColor: borda, backgroundColor: fundo }} />
            <View style={{ flex: 1 }}>
              <Texto v="legenda" style={{ color: colors.foreground }}>
                {g.tipo === 'aula' ? (
                  <Texto v="detalhe" style={{ color: colors.foreground }}>{g.nome.split(' ')[0]} {rotuloDasTurmas(marcas(g.chave))}  </Texto>
                ) : null}
                {g.tipo === 'aula' ? g.nome.split(' ').slice(1).join(' ') : g.nome}
              </Texto>
              {g.detalhe || g.patrocinado ? (
                <Texto v="legenda" numberOfLines={2}>{[g.detalhe, g.patrocinado ? 'patrocinado' : ''].filter(Boolean).join(' · ')}</Texto>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Conteudo({ dados, semana, largura }: { dados: DadosDoCalendario; semana: Semana | null; largura: number }) {
  // A fixed width: the legend's wrapping rows would otherwise take all the room the viewer offers.
  return (
    <View style={{ width: largura }}>
      {dados.visao === 'semana' && semana ? <DesenhoDaSemana semana={semana} largura={largura} />
        : dados.visao === 'mes' ? <DesenhoDoMes dados={dados} largura={largura} />
          : <ListaDaAgenda dados={dados} largura={largura} />}
      <Legenda dados={dados} largura={largura} />
      {dados.avisos?.length ? (
        <View style={{ paddingHorizontal: 16, gap: 4 }}>{dados.avisos.map((a) => <Erro key={a}>{a}</Erro>)}</View>
      ) : null}
    </View>
  );
}

/** '4h10 de aula por semana', '3 eventos', or both. */
function detalheDe(dados: DadosDoCalendario, semana: Semana | null): string | undefined {
  const aulas = semana?.minutosDeAula ? `${duracao(semana.minutosDeAula)} de aula${dados.de ? '' : ' por semana'}` : '';
  const quantos = new Set(dados.itens.filter((i) => i.tipo === 'evento').map((i) => i.id)).size;
  return [aulas, quantos ? `${quantos} evento${quantos > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') || undefined;
}

/**
 * `tipo`: 'calendario', or 'grade' for the older timetable fences. `pronto`: the block is complete.
 * A reference whose items no longer exist leaves no trace; until they arrive the box holds a
 * placeholder height.
 */
export const Calendario = memo(function Calendario({ tipo, campos, pronto }: { tipo: string; campos: Record<string, string>; pronto: boolean }) {
  const { layout, spacing } = useTheme();
  const consulta = useMemo(() => camposDoCalendario(tipo, campos), [tipo, campos]);
  const estado = useDadosDoWidget(buscarCalendario, consulta, pronto);
  const dados = estado.tipo === 'pronto' ? estado.dados : null;
  const semana = useMemo(() => (dados && dados.visao === 'semana' ? montarSemana(dados) : null), [dados]);
  const [largura, setLargura] = useState(0);
  const [entrada] = useState(() => new Animated.Value(0));
  const vazio = !!dados && (semana ? !semana.altura && !semana.diaInteiro.length : !dados.itens.length);
  const desenhado = !!dados && !vazio && largura > 0;
  useEffect(() => {
    if (desenhado) Animated.timing(entrada, { toValue: 1, duration: 280, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [desenhado, entrada]);
  if (estado.tipo === 'sumiu' || vazio) return null;

  const titulo = dados ? tituloDoCalendario(dados) : visaoDe(consulta) === 'mes' ? 'Mês' : visaoDe(consulta) === 'agenda' ? 'Agenda' : 'Semana';
  return (
    <Moldura titulo={titulo} detalhe={dados ? detalheDe(dados, semana) : undefined} fonte={dados?.fontes.join(' · ')}
      arquivo={`uspapo-${dados?.de ? `${dados.visao}-${dados.de}` : 'grade'}`} pronto={desenhado}
      // Full screen it keeps the chat's width (time runs at a fixed scale: wider would only stretch
      // the blocks); the viewer scales it up evenly.
      ampliado={(l) => (dados ? <Conteudo dados={dados} semana={semana} largura={Math.min(l, layout.chatMaxWidth)} /> : null)}>
      <View onLayout={(e) => setLargura(Math.floor(e.nativeEvent.layout.width))} style={{ minHeight: desenhado ? undefined : 160 }}>
        {desenhado && dados ? (
          <Animated.View style={{ opacity: entrada, paddingTop: spacing.xs }}><Conteudo dados={dados} semana={semana} largura={largura} /></Animated.View>
        ) : estado.tipo === 'falhou' ? (
          <View style={{ flex: 1, minHeight: 160, alignItems: 'center', justifyContent: 'center' }}>
            <Texto v="legenda">Não consegui carregar o calendário agora.</Texto>
          </View>
        ) : <Carregando altura={160} />}
      </View>
    </Moldura>
  );
});
