import React, { useEffect } from 'react';
import { View } from 'react-native';
import { act, create, type ReactTestInstance } from 'react-test-renderer';

import { CamadaDeVidro, NaFrente, useAreaDaCamada } from '../components/Glass';
import { ancoraDoToque, posicaoDoMenu } from '../components/MenuAncorado';
import { ThemeProvider } from '../theme';

const dentroDe = (pai: ReactTestInstance, testID: string) => pai.findAll((n) => n.props.testID === testID).length > 0;

function Lista({ aberto = true }: { aberto?: boolean }) {
  return <View testID="lista">{aberto ? <NaFrente><View testID="menu" /></NaFrente> : null}</View>;
}
const camada = (aberto: boolean) => <ThemeProvider><CamadaDeVidro fundo={<Lista aberto={aberto} />} frente={<View testID="frente" />} /></ThemeProvider>;

test('a popup opened in the background floats in the layer\'s front, and leaves with its opener', async () => {
  let tela!: ReturnType<typeof create>;
  await act(async () => {
    tela = create(camada(true));
  });
  const lista = tela.root.findByProps({ testID: 'lista' });
  expect(dentroDe(tela.root, 'menu')).toBe(true);
  expect(dentroDe(lista, 'menu')).toBe(false);
  await act(async () => tela.update(camada(false)));
  expect(dentroDe(tela.root, 'menu')).toBe(false);
  await act(async () => tela.update(camada(true)));
  expect(dentroDe(tela.root, 'menu')).toBe(true);
  await act(async () => tela.unmount());
});

test('outside a glass layer, a popup renders in place', async () => {
  let tela!: ReturnType<typeof create>;
  await act(async () => {
    tela = create(<ThemeProvider><Lista /></ThemeProvider>);
  });
  expect(dentroDe(tela.root.findByProps({ testID: 'lista' }), 'menu')).toBe(true);
  await act(async () => tela.unmount());
});

test('a layer tells what is inside it its size, and anchored menus stay inside it', async () => {
  const aoLer = jest.fn();
  function Sonda() {
    const area = useAreaDaCamada();
    useEffect(() => aoLer(area), [area]);
    return null;
  }
  let tela!: ReturnType<typeof create>;
  await act(async () => {
    tela = create(<ThemeProvider><CamadaDeVidro painel fundo={<Sonda />} /></ThemeProvider>);
  });
  expect(aoLer).toHaveBeenLastCalledWith(null);
  const raiz = tela.root.findAll((n) => typeof n.props.onLayout === 'function')[0];
  await act(async () => raiz.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 304, height: 800 } } }));
  expect(aoLer).toHaveBeenLastCalledWith({ largura: 304, altura: 800 });
  await act(async () => tela.unmount());

  // A long press near the drawer's right edge: centered on the finger, the menu would spill over the scrim.
  const gaveta = { largura: 304, altura: 800 };
  for (const [x, y] of [[290, 100], [10, 100], [150, 790]]) {
    const { left, top } = posicaoDoMenu(ancoraDoToque(x, y), 3, gaveta);
    expect(left).toBeGreaterThanOrEqual(8);
    expect(left + 220).toBeLessThanOrEqual(gaveta.largura - 8);
    expect(top).toBeGreaterThanOrEqual(8);
    expect(top + 3 * 44 + 8).toBeLessThanOrEqual(gaveta.altura - 8);
  }
});
