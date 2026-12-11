/**
 * A conversation: the thinking mark, streamed answers, sources, Copiar/Compartilhar and feedback, and
 * the composer floating over the list (its scrolling is lib/useScrollDoChat).
 */
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ALTURA_CHROME } from '../../../components/Chrome';
import { BotoesDaMensagem, MenuDasMensagens } from '../../../components/chat/AcoesDaMensagem';
import Andamento from '../../../components/chat/Andamento';
import Feedback from '../../../components/chat/Feedback';
import { BolhaAssistente, BolhaUsuario } from '../../../components/chat/Linhas';
import Composer from '../../../components/Composer';
import Glass, { CamadaDeVidro } from '../../../components/Glass';
import { Icone } from '../../../components/icons';
import { useSurgimento } from '../../../components/Movimento';
import { Coluna, Estado, Texto } from '../../../components/ui';
import { chatTemporario, useChat, type Linha } from '../../../lib/chat';
import { useAlturaDoTeclado } from '../../../lib/device';
import { feedbacksDaConversa, type Feedback as Salvo } from '../../../lib/feedback';
import { useScrollDoChat } from '../../../lib/useScrollDoChat';
import { focarConversa } from '../../../lib/notificacoes';
import { useTheme } from '../../../theme';

/** The arrow to the end: glass that pops in over the composer while there is more below. */
function IrAoFim({ visivel, base, aoTocar }: { visivel: boolean; base: number; aoTocar: () => void }) {
  const { colors, radius } = useTheme();
  const { montado, movimento } = useSurgimento(visivel, { de: 0.6 });
  if (!montado) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: base, alignItems: 'center' }}>
      <Glass desfoque radius={radius.full} movimento={movimento} aperto={0.88} onPress={aoTocar} accessibilityLabel="Ir para o fim da conversa"
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Icone nome="descer" cor={colors.foreground} tamanho={20} traco={2} />
      </Glass>
    </View>
  );
}

/**
 * A temporary chat's pill under the chrome. It floats in the front layer, like the composer, so the
 * messages scroll under it, and it is the aviso pill's glass (blurred, not opaque).
 */
function PilulaTemporaria() {
  const { colors, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: insets.top + ALTURA_CHROME, left: spacing.lg, right: spacing.lg, alignItems: 'center' }}>
      <Glass desfoque radius={radius.full} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.xs,
        height: 28, maxWidth: '100%', paddingHorizontal: spacing.md }}>
        <Icone nome="temporario" cor={colors.accent} tamanho={14} />
        <Texto v="legenda" cor={colors.foreground} numberOfLines={1} style={{ flexShrink: 1 }}>Chat temporário · fora do histórico e da memória</Texto>
      </Glass>
    </View>
  );
}

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <Conversa key={String(id)} id={String(id)} />;
}

function Conversa({ id }: { id: string }) {
  const router = useRouter();
  const { layout, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const teclado = useAlturaDoTeclado();
  const [texto, setTexto] = useState('');
  const [alturaComposer, setAlturaComposer] = useState(120);
  const [feedbacks, setFeedbacks] = useState<Record<number, Salvo>>({});
  const topo = insets.top + ALTURA_CHROME + spacing.xl + (chatTemporario(String(id)) ? 32 : 0);
  const fundo = alturaComposer + spacing.lg;
  const rolagem = useScrollDoChat(topo);
  const { janela, longe } = rolagem;

  const chat = useChat(String(id), {
    aoSessaoExpirada: () => router.replace('/login'),
    pertoDoFim: rolagem.pertoDoFim,
  });
  const respondendo = chat.status === 'respondendo';
  // The live turn: its progress line stands in for the answer until the mark has become its cursor.
  const vivo = chat.ordem;
  const comecou = chat.linhas.some((l) => l.autor === 'assistant' && l.ordem === vivo && l.texto.length > 0);
  const pensando = respondendo && !comecou;
  const [cursor, setCursor] = useState<number | null>(null);
  const aguardando = comecou && cursor !== vivo && chat.status !== 'errou';
  if (pensando && cursor === vivo) setCursor(null); // a new attempt at the same turn collapses again
  // The question asked on the home is live from the start: it stays at the top like one sent here.
  const [veioDoInicio] = useState(respondendo);
  const { deixarDeSeguir } = rolagem;
  useEffect(() => {
    if (veioDoInicio) deixarDeSeguir();
  }, [veioDoInicio, deixarDeSeguir]);

  useEffect(() => {
    if (!chat.temporario && chat.userId && chat.status === 'idle') void feedbacksDaConversa(chat.userId, String(id)).then(setFeedbacks);
  }, [chat.userId, chat.status, chat.temporario, id]);

  // While this conversation is on screen its own "answer ready" push stays silent.
  const { descartar } = chat;
  useFocusEffect(useCallback(() => {
    focarConversa(String(id));
    return () => { focarConversa(null); descartar(); };
  }, [id, descartar]));

  // Keyed lines, so the progress line keeps its instance (and its animation) when the turn starts
  // writing, fails or is retried; an error or note after a partial answer gets a line of its own.
  const andamento = `andamento:${vivo}`;
  const renderizar = (item: Linha) => {
    switch (item.autor) {
      case 'user':
        return <BolhaUsuario key={item.id} texto={item.texto} nova={respondendo && item.id === `user:${vivo}`} />;
      case 'assistant':
        if (item.ordem === vivo && aguardando) return null;
        return (
          <BolhaAssistente key={item.id} linha={item} escrevendo={respondendo && !item.completo} revelar={item.ordem === vivo}>
            {!item.completo ? null : chat.userId && !chat.temporario ? (
              <Feedback userId={chat.userId} conversaId={String(id)} ordem={item.ordem} inicial={feedbacks[item.ordem] ?? null}
                acoes={<BotoesDaMensagem texto={item.texto} />} />
            ) : <BotoesDaMensagem texto={item.texto} style={{ marginTop: spacing.sm }} />}
          </BolhaAssistente>
        );
      case 'erro':
        return (
          <Andamento key={comecou ? item.id : andamento} estado="erro" texto={item.mensagem}
            aoTentar={respondendo || item.tipo === 'sessao' ? undefined : () => chat.send(chat.pergunta)} />
        );
      default:
        return <Andamento key={comecou ? item.id : andamento} estado="parado" texto={item.texto} />;
    }
  };
  // One group per turn (see the header): a question starts one, and everything after it joins it.
  const turnos: { chave: string; itens: ReactNode[] }[] = [];
  for (const item of chat.linhas) {
    if (item.autor === 'user' || !turnos.length) turnos.push({ chave: item.autor === 'user' ? item.id : 'inicio', itens: [] });
    turnos[turnos.length - 1].itens.push(renderizar(item));
  }
  if ((pensando || aguardando) && turnos.length) {
    turnos[turnos.length - 1].itens.push(
      <Andamento key={andamento} estado={aguardando ? 'escrevendo' : 'pensando'} texto={chat.etapa ?? 'Pensando'}
        aoConcluir={() => setCursor(vivo)} />,
    );
  }

  function enviar() {
    if (!texto.trim()) return;
    rolagem.aoEnviar(turnos[turnos.length - 1]?.chave ?? '');
    chat.send(texto);
    setTexto('');
  }

  if (chat.carregou && !chat.linhas.length && chat.status === 'idle') {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <Estado titulo={chat.temporario ? 'Chat temporário encerrado' : 'Conversa'}
          mensagem={chat.temporario ? 'O conteúdo foi descartado. Inicie uma nova conversa para continuar.' : 'Não encontrei esta conversa.'}
          acao="Novo chat" aoAgir={() => router.replace('/')} />
      </View>
    );
  }

  const minimoDoUltimo = Math.max(0, janela - topo - fundo);

  // The messages' long-press menu covers the screen, so it wraps everything.
  return (
    <MenuDasMensagens>
      <CamadaDeVidro
        fundo={
          // A ScrollView, not a FlatList: a conversation is short, and scrollToEnd must reach the real end
          // (a virtualized list estimates the unmeasured rows and stops short).
          <ScrollView
            {...rolagem.propsDaLista}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={{
              alignSelf: 'center', width: '100%', maxWidth: layout.chatMaxWidth, gap: spacing.lg,
              paddingHorizontal: spacing.lg, paddingTop: topo, paddingBottom: fundo,
            }}
          >
            {turnos.map((turno, i) => {
              const ultimo = i === turnos.length - 1;
              return (
                <View key={turno.chave} style={{ gap: spacing.lg, minHeight: ultimo ? minimoDoUltimo : undefined }}
                  onLayout={ultimo ? (e) => rolagem.aoMedirTurno(turno.chave, e.nativeEvent.layout.y) : undefined}>
                  {turno.itens}
                </View>
              );
            })}
          </ScrollView>
        }
        frente={
          // Only the composer (and a temporary chat's pill) floats: the messages scroll under it, blurred,
          // and stay reachable around it.
          <>
            {chat.temporario ? <PilulaTemporaria /> : null}
            <IrAoFim visivel={longe} base={alturaComposer + spacing.sm} aoTocar={rolagem.aoTocarFim} />
            <View onLayout={(e) => setAlturaComposer(e.nativeEvent.layout.height)} pointerEvents="box-none"
              style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: spacing.sm,
                paddingBottom: insets.bottom + (teclado ? teclado + spacing.sm : spacing.md) }}>
              <Coluna chat pointerEvents="box-none">
                <Composer desfoque value={texto} onChange={setTexto} onSubmit={enviar} respondendo={respondendo} onStop={chat.stop} />
              </Coluna>
            </View>
          </>
        }
      />
    </MenuDasMensagens>
  );
}
