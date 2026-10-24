/**
 * Patrocínio: the files of the entities this account manages (sponsors such as a student union; the
 * developers manage every one). A calendar (.ics) becomes the events USPapo answers with and draws in
 * its calendar widget. Every action is checked by the backend (app/patrocinio.py): this screen only
 * shows what it allows. Choosing and saving files needs the browser's file picker (web).
 */
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ALTURA_CHROME } from '../../components/Chrome';
import { Icone } from '../../components/icons';
import { Botao, BotaoDeIcone, Campo, Cartao, Erro, Estado, Interruptor, Texto, tintaDoToque } from '../../components/ui';
import { haptics } from '../../lib/device';
import {
  ARQUIVOS_NO_APARELHO, apagarArquivo, baixarArquivo, carregarPainel, editarArquivo, enviarArquivo, escolherArquivo, formatarTamanho,
  substituirArquivo, type ArquivoDaEntidade, type Entidade, type Painel,
} from '../../lib/patrocinio';
import { alfa, useTheme } from '../../theme';

const mensagem = (err: unknown) => (err instanceof Error ? err.message : 'Não consegui concluir agora. Tente de novo.');

function Arquivo({ arquivo, limites, aoMudar, aoApagar }: {
  arquivo: ArquivoDaEntidade; limites: Painel['limites'];
  aoMudar: (novo: ArquivoDaEntidade) => void; aoApagar: () => void;
}) {
  const { colors, radius, spacing } = useTheme();
  const [ocupado, setOcupado] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [renomeando, setRenomeando] = useState(false);
  const [nome, setNome] = useState(arquivo.nome);
  const [confirmar, setConfirmar] = useState(false);

  async function agir(qual: string, fazer: () => Promise<ArquivoDaEntidade | void>) {
    setOcupado(qual);
    setErro(null);
    try {
      const novo = await fazer();
      if (novo) aoMudar(novo);
      void haptics.selection();
      return true;
    } catch (err) {
      setErro(mensagem(err));
      void haptics.error();
      return false;
    } finally {
      setOcupado('');
    }
  }

  async function substituir() {
    const escolhido = await escolherArquivo(limites.tipos);
    if (escolhido) await agir('substituir', () => substituirArquivo(arquivo.id, escolhido));
  }

  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: alfa(colors.foreground, 0.12) }}>
      {renomeando ? (
        <View style={{ gap: spacing.sm }}>
          <Campo value={nome} onChangeText={setNome} maxLength={80} placeholder="Nome do calendário" accessibilityLabel="Nome do calendário" />
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Botao compacto rotulo="Salvar" carregando={ocupado === 'nome'} desabilitado={!nome.trim()}
              onPress={() => void agir('nome', () => editarArquivo(arquivo.id, { nome })).then((ok) => ok && setRenomeando(false))} />
            <Botao compacto v="secundario" rotulo="Cancelar" onPress={() => { setNome(arquivo.nome); setRenomeando(false); }} />
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Texto>{arquivo.nome}</Texto>
            <Texto v="detalhe">
              {arquivo.eventos} evento{arquivo.eventos === 1 ? '' : 's'} · versão {arquivo.versao} · {formatarTamanho(arquivo.bytes)}
            </Texto>
            <Texto v="legenda">Atualizado em {new Date(arquivo.atualizado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</Texto>
          </View>
          <View style={{ flexDirection: 'row' }}>
            <BotaoDeIcone icone="editar" rotulo={`Renomear ${arquivo.nome}`} onPress={() => setRenomeando(true)} />
            {ARQUIVOS_NO_APARELHO ? (
              <>
                <BotaoDeIcone icone="atualizar" rotulo={`Enviar nova versão de ${arquivo.nome}`} desabilitado={!!ocupado} onPress={() => void substituir()} />
                <BotaoDeIcone icone="baixar" rotulo={`Baixar ${arquivo.nome}`} desabilitado={!!ocupado}
                  onPress={() => void agir('baixar', () => baixarArquivo(arquivo.id))} />
              </>
            ) : null}
            <BotaoDeIcone icone="lixo" rotulo={`Apagar ${arquivo.nome}`} ativo={confirmar} onPress={() => setConfirmar((v) => !v)} />
          </View>
        </View>
      )}
      <Interruptor ligado={arquivo.ativo} rotulo="Publicado no USPapo"
        onPress={() => void agir('ativo', () => editarArquivo(arquivo.id, { ativo: !arquivo.ativo }))} />
      {ocupado === 'substituir' ? <Texto v="legenda">Lendo e publicando a nova versão…</Texto> : null}
      {confirmar ? (
        <View style={{ gap: spacing.sm }}>
          <Texto v="legenda">Apagar remove o arquivo, as versões guardadas e os {arquivo.eventos} eventos do USPapo.</Texto>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Botao compacto icone="lixo" rotulo="Apagar arquivo" carregando={ocupado === 'apagar'}
              onPress={() => void agir('apagar', () => apagarArquivo(arquivo.id)).then((ok) => ok && aoApagar())} />
            <Botao compacto v="secundario" rotulo="Cancelar" onPress={() => setConfirmar(false)} />
          </View>
        </View>
      ) : null}
      {erro ? <Erro>{erro}</Erro> : null}
    </View>
  );
}

function CartaoDaEntidade({ entidade, limites, aoMudar }: { entidade: Entidade; limites: Painel['limites']; aoMudar: (e: Entidade) => void }) {
  const { spacing } = useTheme();
  const [nome, setNome] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const cheio = entidade.arquivos.length >= limites.arquivos;

  async function enviar() {
    const escolhido = await escolherArquivo(limites.tipos);
    if (!escolhido) return;
    if (escolhido.size > limites.bytes) {
      setErro(`O arquivo passa de ${formatarTamanho(limites.bytes)}.`);
      return;
    }
    setEnviando(true);
    setErro(null);
    setAviso(null);
    try {
      const novo = await enviarArquivo(entidade.id, nome.trim() || escolhido.name.replace(/\.ics$/i, ''), escolhido);
      aoMudar({ ...entidade, arquivos: [novo, ...entidade.arquivos] });
      setNome('');
      setAviso(`${novo.eventos} eventos publicados.`);
      void haptics.finished();
    } catch (err) {
      setErro(mensagem(err));
      void haptics.error();
    } finally {
      setEnviando(false);
    }
  }

  const marcas = [entidade.patrocinada ? 'conteúdo patrocinado' : '', entidade.ativa ? '' : 'desligada pela equipe do USPapo'].filter(Boolean);
  return (
    <Cartao titulo={entidade.nome}>
      {entidade.descricao ? <Texto v="legenda">{entidade.descricao}</Texto> : null}
      {marcas.length ? <Texto v="detalhe">{marcas.join(' · ')}</Texto> : null}
      {entidade.arquivos.map((a) => (
        <Arquivo key={a.id} arquivo={a} limites={limites}
          aoMudar={(novo) => aoMudar({ ...entidade, arquivos: entidade.arquivos.map((x) => (x.id === novo.id ? novo : x)) })}
          aoApagar={() => aoMudar({ ...entidade, arquivos: entidade.arquivos.filter((x) => x.id !== a.id) })} />
      ))}
      {!entidade.arquivos.length ? <Texto v="suave">Nenhum arquivo ainda.</Texto> : null}
      {ARQUIVOS_NO_APARELHO ? (
        <View style={{ gap: spacing.sm }}>
          <Campo value={nome} onChangeText={setNome} maxLength={80} placeholder="Nome do calendário (opcional)"
            accessibilityLabel="Nome do novo calendário" />
          <Botao icone="enviar" rotulo="Enviar calendário (.ics)" carregando={enviando} desabilitado={cheio} onPress={() => void enviar()} />
        </View>
      ) : <Texto v="legenda">Envie e baixe arquivos pelo site do USPapo, no computador.</Texto>}
      <Texto v="legenda">
        {cheio ? `Esta entidade já tem ${limites.arquivos} arquivos: apague um para enviar outro. ` : ''}
        Calendários .ics de até {formatarTamanho(limites.bytes)}, com eventos do último ano aos próximos 13 meses. Participantes,
        organizadores e alarmes do arquivo não são publicados.
      </Texto>
      {aviso ? <Texto v="legenda" accessibilityLiveRegion="polite">{aviso}</Texto> : null}
      {erro ? <Erro>{erro}</Erro> : null}
    </Cartao>
  );
}

export default function Patrocinio() {
  const router = useRouter();
  const { colors, layout, radius, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const [painel, setPainel] = useState<Painel | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  const buscar = useCallback(() => carregarPainel().then(setPainel, (err) => setErro(mensagem(err))), []);
  useEffect(() => {
    void buscar();
  }, [buscar]);
  const carregar = () => {
    setErro(null);
    void buscar();
  };

  return (
    <ScrollView contentContainerStyle={{ alignSelf: 'center', width: '100%', maxWidth: layout.containerMaxWidth, gap: spacing.lg,
      paddingHorizontal: spacing.lg, paddingTop: insets.top + ALTURA_CHROME + spacing.md, paddingBottom: insets.bottom + spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar às configurações" onPress={() => router.replace('/settings')} hitSlop={8}
          style={(estado) => ({ padding: 6, margin: -6, borderRadius: radius.md, backgroundColor: tintaDoToque(estado, colors.foreground) })}>
          <View style={{ transform: [{ rotate: '180deg' }] }}><Icone nome="seta" cor={colors.mutedForeground} /></View>
        </Pressable>
        <Texto v="titulo">Patrocínio</Texto>
      </View>
      <Texto v="suave">
        Os calendários publicados aqui viram eventos que o USPapo consulta e mostra aos alunos, sempre com o nome da entidade.
      </Texto>
      {erro ? <Estado mensagem={erro} acao="Tentar de novo" aoAgir={carregar} />
        : !painel ? <Texto v="suave">Carregando…</Texto>
          : !painel.entidades.length ? <Estado mensagem="Esta conta não gerencia nenhuma entidade. Fale com a equipe do USPapo." />
            : painel.entidades.map((e) => (
              <CartaoDaEntidade key={e.id} entidade={e} limites={painel.limites}
                aoMudar={(nova) => setPainel((p) => p && { ...p, entidades: p.entidades.map((x) => (x.id === nova.id ? nova : x)) })} />
            ))}
    </ScrollView>
  );
}
