/**
 * Glass surfaces.
 *
 * `desfoque` panes (the small floating controls: menu button, aviso pill, composer, and every
 * popup menu) blur EVERYTHING behind them, content included, all with the same glass: the pane's
 * own CSS backdrop-filter on web, the native blur on iOS and, on Android, a hardware RenderEffect
 * blur of the nearest <CamadaDeVidro> background (a BlurView can never sample a target it lives
 * inside, so floating panes are rendered as siblings of what they blur: a popup opened from inside
 * the background goes to the layer's front with <NaFrente>). Large panes (drawer, announcements)
 * are `opaco` instead: the same tint and edges over the canvas, so they look like the glass over
 * the empty (flat) background and cost no blur. Other panes (bubbles, cards, pills inside scrolling
 * content) are a cheap translucent tint. A pressable pane gives under the finger and springs back,
 * and a pane with a `movimento` pops in and out with its blur (components/Movimento).
 *
 * On Android each blurred pane re-renders the whole screen into an offscreen layer every frame
 * anything moves, and the screen itself is re-drawn view by view: while the drawer slid over the
 * chrome and the composer, that took ~10 ms of GPU a frame and missed every other 120 Hz vsync.
 * While a large pane is in play (`useCongelarTela`: the drawer, the giant glass), the screen
 * beneath sits still under the scrim, so it is frozen into one GPU texture: the blurs keep running
 * over it (no visual change, ~5 ms a frame). Switching the blur off instead made the panes flicker.
 */
import { BlurTargetView, BlurView } from 'expo-blur';
import React, {
  createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore,
  type ReactNode, type RefObject,
} from 'react';
import { PixelRatio, Platform, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Reanimated from 'react-native-reanimated';

import { Backdrop } from './Cena';
import { Pressionavel, useEstiloDoMovimento, type EstadoDoToque, type Movimento } from './Movimento';
import { alfa, useTheme, type GlassVariant } from '../theme';

const Alvo = createContext<RefObject<View | null> | null>(null);
const Congelada = createContext(false);
const Congelar = createContext<(motivo: string, ativo: boolean) => void>(() => undefined);
/** Blur strength: one for every floating pane (a Gaussian sigma of INTENSIDADE / 2 dp). */
const INTENSIDADE = 36;
/**
 * Android: the blur clamps the target's edge pixels outward, so text crossing the screen edge would
 * pulse through the status bar and bottom panes while scrolling. The target overhangs the screen by
 * just over 3 sigma of the blur, and the overhang is still backdrop. Every blurred pane renders the
 * whole target (overhang included) into an offscreen layer each frame, whatever its own size, so the
 * overhang is no wider than that.
 */
const MARGEM_ANDROID = 56;
/**
 * The Android BlurView multiplies its radius by 4. (A color filter over it, a hardware layer,
 * re-rasterized every frame and dropped scrolling to ~12 fps.)
 */
const ESCALA_ANDROID = 4;

/** What a layer shows in its front for <NaFrente>, in mount order. */
type Hospedagem = {
  por: (id: string, no: ReactNode | null) => void;
  assinar: (aviso: () => void) => () => void;
  ler: () => ReadonlyMap<string, ReactNode>;
};

function criarHospedagem(): Hospedagem {
  let nos: ReadonlyMap<string, ReactNode> = new Map();
  const avisos = new Set<() => void>();
  return {
    por: (id, no) => {
      if (no === null ? !nos.has(id) : nos.get(id) === no) return;
      const novos = new Map(nos);
      if (no === null) novos.delete(id);
      else novos.set(id, no);
      nos = novos;
      avisos.forEach((aviso) => aviso());
    },
    assinar: (aviso) => {
      avisos.add(aviso);
      return () => avisos.delete(aviso);
    },
    ler: () => nos,
  };
}

const Frente = createContext<Hospedagem | null>(null);
/** A layer's size, in its own coordinates. */
export type AreaDaCamada = { largura: number; altura: number };
const Area = createContext<AreaDaCamada | null>(null);

/**
 * The size of the nearest <CamadaDeVidro> (null outside one, or before its first layout). A popup
 * shown with <NaFrente> keeps inside it: past the layer's edge (the drawer's, over the scrim) its
 * blur has nothing to sample and the pane would show through on Android.
 */
export function useAreaDaCamada(): AreaDaCamada | null {
  return useContext(Area);
}
/** The front of a layer: over the chrome's bar (30), under the drawer (40) and the giant glass (50). */
const Z_FRENTE = 35;

function Hospede({ hospedagem }: { hospedagem: Hospedagem }) {
  const nos = useSyncExternalStore(hospedagem.assinar, hospedagem.ler, hospedagem.ler);
  if (!nos.size) return null;
  return (
    <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { zIndex: Z_FRENTE }]}>
      {Array.from(nos, ([id, no]) => <React.Fragment key={id}>{no}</React.Fragment>)}
    </View>
  );
}

/**
 * Shows its children in the front of the nearest <CamadaDeVidro>, over everything in it and in
 * that layer's coordinates (its top left): a popup opened from the background (a menu in a
 * message or in the drawer's list) floats over what it blurs, as Android's blur needs. Outside a
 * layer it renders in place. Children keep the props they were given, not the contexts between.
 */
export function NaFrente({ children }: { children: ReactNode }) {
  const hospedagem = useContext(Frente);
  const id = useId();
  useLayoutEffect(() => {
    hospedagem?.por(id, children);
  });
  useLayoutEffect(() => () => hospedagem?.por(id, null), [hospedagem, id]);
  return hospedagem ? null : <>{children}</>;
}

/** An opaque pane's own background, inside its blur target (see CamadaDeVidro's `painel`). */
function FundoDoPainel() {
  const { colors, glass } = useTheme();
  return (
    <>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: glass.tint.vidro }]} />
      <View style={[StyleSheet.absoluteFill, glass.hairline]} />
    </>
  );
}

/**
 * `fundo` (over the canvas) is what the floating glass in `frente` and in its <NaFrente> popups
 * blurs. The canvas lives inside the target so the blurred copy is opaque and fully covers the
 * sharp content underneath. `painel`: the layer of an opaque pane (the drawer), painted as `opaco`
 * glass and exactly its size, so its popups blur the pane.
 */
export function CamadaDeVidro({ fundo, frente, painel = false }: { fundo: ReactNode; frente?: ReactNode; painel?: boolean }) {
  const alvo = useRef<View | null>(null);
  const [hospedagem] = useState(criarHospedagem);
  const [area, setArea] = useState<AreaDaCamada | null>(null);
  // Frozen, the screen sits still under the scrim while a large pane slides over it: one GPU
  // texture, drawn once, instead of re-issuing every icon, text and shadow of it each frame. A
  // pane's own layer is the pane in use: never frozen.
  const congelada = useContext(Congelada) && !painel;
  const base = painel ? <FundoDoPainel /> : <Backdrop />;
  const medir = ({ nativeEvent: { layout } }: LayoutChangeEvent) => setArea((atual) => (
    atual?.largura === layout.width && atual.altura === layout.height ? atual : { largura: layout.width, altura: layout.height }
  ));
  return (
    <Frente.Provider value={hospedagem}>
      <Area.Provider value={area}>
        <View style={styles.flex} onLayout={medir}>
          {Platform.OS === 'android' ? (
            <BlurTargetView ref={alvo} style={painel ? StyleSheet.absoluteFill : styles.alvo}>
              <View style={StyleSheet.absoluteFill} renderToHardwareTextureAndroid={congelada}>
                {base}
                <View style={painel ? StyleSheet.absoluteFill : styles.tela}>{fundo}</View>
              </View>
            </BlurTargetView>
          ) : (
            <View style={styles.flex}>{base}{fundo}</View>
          )}
          <Alvo.Provider value={alvo}>
            {frente}
            <Hospede hospedagem={hospedagem} />
          </Alvo.Provider>
        </View>
      </Area.Provider>
    </Frente.Provider>
  );
}

/** Lets large panes freeze the screen beneath them (see the header); wraps a screen group. */
export function CongelamentoDaTela({ children }: { children: ReactNode }) {
  const [motivos, setMotivos] = useState<ReadonlySet<string>>(() => new Set());
  const congelar = useCallback((motivo: string, ativo: boolean) => setMotivos((atual) => {
    if (atual.has(motivo) === ativo) return atual;
    const novo = new Set(atual);
    if (ativo) novo.add(motivo);
    else novo.delete(motivo);
    return novo;
  }), []);
  return (
    <Congelar.Provider value={congelar}>
      <Congelada.Provider value={motivos.size > 0}>{children}</Congelada.Provider>
    </Congelar.Provider>
  );
}

/** While `ativo`, the screen beneath is frozen into a GPU texture (Android). */
export function useCongelarTela(motivo: string, ativo: boolean): void {
  const congelar = useContext(Congelar);
  useEffect(() => {
    congelar(motivo, ativo);
    return () => congelar(motivo, false);
  }, [motivo, ativo, congelar]);
}

/** Native blur layer (web blurs through the pane's own style: see Glass). */
function Desfoque({ intensidade }: { intensidade: number }) {
  const { escuro } = useTheme();
  const alvo = useContext(Alvo);
  const raio = useMemo(() => {
    // The web's blur(intensidade * 0.5 dp) is a Gaussian sigma; RenderEffect takes a radius with
    // sigma = 0.57735 * radius + 0.5, in device px. The effect radius is intensity / reduction * 4,
    // and expo-blur paints a white overlay proportional to intensity, so intensity stays at 1
    // (~0.4% overlay) and the reduction factor carries the radius.
    const sigma = intensidade * 0.5 * (PixelRatio.get() || 1);
    return Math.max(1, (sigma - 0.5) / 0.57735);
  }, [intensidade]);
  if (Platform.OS === 'android') {
    if (!alvo) return null;
    return (
      <BlurView blurTarget={alvo} blurMethod="dimezisBlurViewSdk31Plus" intensity={1}
        blurReductionFactor={ESCALA_ANDROID / raio} tint="default" style={StyleSheet.absoluteFill} />
    );
  }
  return <BlurView intensity={intensidade} tint={escuro ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />;
}

export type GlassProps = {
  children?: ReactNode;
  variante?: GlassVariant;
  desfoque?: boolean;
  /** Opaque glass over the canvas (large panes), instead of a blur. */
  opaco?: boolean;
  radius?: number;
  semBorda?: boolean;
  semSombra?: boolean;
  /** Extra edge styling over the hairline (focus/brand rings). */
  borda?: ViewStyle;
  style?: StyleProp<ViewStyle>;
  /** Moves the whole pane, its blur included: entrances, exits and pops (see Movimento). */
  movimento?: Movimento;
  /** Where its scale grows from (a transformOrigin, e.g. 'right top'). */
  origem?: string;
  /** How far a press squeezes a pressable pane (1: not at all). */
  aperto?: number;
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  testID?: string;
  pointerEvents?: 'auto' | 'none' | 'box-none' | 'box-only';
};

/** A pane that moves (`movimento`): its own style animates, so on the web its blur fades and scales with it. */
function PainelMovel({ movimento, base, style, children, ...props }: {
  movimento: Movimento; base: number; style: StyleProp<ViewStyle>; children: ReactNode;
  testID?: string; pointerEvents?: GlassProps['pointerEvents']; accessibilityLabel?: string;
}) {
  const estilo = useEstiloDoMovimento(movimento, undefined, base);
  return <Reanimated.View {...props} style={[style, estilo]}>{children}</Reanimated.View>;
}

export default function Glass({
  children, desfoque = false, opaco = false, variante = desfoque || opaco ? 'vidro' : 'surface', radius, semBorda, semSombra, borda, style,
  movimento, origem, aperto, onPress, onLongPress, disabled, accessibilityLabel, testID, pointerEvents,
}: GlassProps) {
  const { colors, glass } = useTheme();
  // Android blurs only a layer's background: a blurred pane outside a layer's front gets the
  // opaque glass instead, so sharp content never shows through it.
  const alvo = useContext(Alvo);
  const semAlvo = desfoque && Platform.OS === 'android' && !alvo;
  const plano = StyleSheet.flatten(style) ?? {};
  const raio = radius ?? (plano.borderRadius as number | undefined) ?? 0;
  const sombra = semSombra ? null : glass.shadow;
  // Web: the blur is the pane's own backdrop-filter. An ancestor with opacity < 1 (a fade on a
  // wrapper) cuts a backdrop-filter off from what is behind it, and Chrome keeps it cut off after
  // the fade ends; the pane's own opacity (`movimento`) fades it with its blur. A plain blur, like
  // Android's: saturating it would push the colors behind the glass off the palette.
  const filtro = desfoque && Platform.OS === 'web'
    ? ({ backdropFilter: `blur(${Math.round(INTENSIDADE * 0.5)}px)` } as ViewStyle) : null;
  // zIndex 0 makes the pane its own stacking context so the layers (zIndex -1) sit behind every
  // child on web too, including static ones like <svg> and <input>.
  const base = [plano, sombra, filtro, { borderRadius: raio, zIndex: plano.zIndex ?? 0 }, origem ? { transformOrigin: origem } : null];
  // A moving pane's opacity is animated: the style's own opacity (a disabled button) rests under it.
  const repouso = typeof plano.opacity === 'number' ? plano.opacity : 1;
  // The hairline colors each side, and a side's color beats `borderColor`: an edge color (the
  // composer's orange, a focus ring) has to go on every side to show.
  const cor = borda?.borderColor;
  const contorno = cor ? { ...borda, borderTopColor: cor, borderRightColor: cor, borderBottomColor: cor, borderLeftColor: cor } : borda;

  // A pressable pane takes a tint of the text color under the mouse (web) and the finger, as rows and icons do.
  const camadas = (estado?: EstadoDoToque) => (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.atras, { borderRadius: raio, overflow: 'hidden' }]}>
        {desfoque && Platform.OS !== 'web' ? <Desfoque intensidade={INTENSIDADE} /> : null}
        {opaco || semAlvo ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} /> : null}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: glass.tint[variante] }]} />
        {estado?.pressed || estado?.hovered ? (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: alfa(colors.foreground, estado.pressed ? 0.1 : 0.06) }]} />
        ) : null}
      </View>
      {semBorda ? null : (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.atras, { borderRadius: raio }, glass.hairline, contorno]} />
      )}
      {children}
    </>
  );

  // Pressed, it gives under the finger and springs back (Movimento).
  if (onPress || onLongPress) {
    return (
      <Pressionavel
        onPress={onPress}
        onLongPress={onLongPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        testID={testID}
        aperto={aperto}
        movimento={movimento}
        opacidade={repouso}
        style={base}
      >
        {(estado: EstadoDoToque) => camadas(estado)}
      </Pressionavel>
    );
  }
  if (movimento) {
    return (
      <PainelMovel movimento={movimento} base={repouso} style={base} testID={testID}
        pointerEvents={pointerEvents} accessibilityLabel={accessibilityLabel}>
        {camadas()}
      </PainelMovel>
    );
  }
  return (
    <View style={base} testID={testID} pointerEvents={pointerEvents} accessibilityLabel={accessibilityLabel}>
      {camadas()}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  atras: { zIndex: -1 },
  alvo: { position: 'absolute', top: -MARGEM_ANDROID, right: -MARGEM_ANDROID, bottom: -MARGEM_ANDROID, left: -MARGEM_ANDROID },
  tela: { position: 'absolute', top: MARGEM_ANDROID, right: MARGEM_ANDROID, bottom: MARGEM_ANDROID, left: MARGEM_ANDROID },
});
