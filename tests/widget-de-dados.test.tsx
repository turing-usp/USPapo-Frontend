import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text, View } from 'react-native';

import { WidgetRegistrado } from '../components/chat/widgets';
import { WidgetDeDados } from '../components/chat/WidgetDeDados';
import { buscarWidget } from '../lib/widgets';

jest.mock('../lib/supabase', () => ({ supabase: {} }));
jest.mock('../lib/auth', () => ({ sessaoAtual: async () => ({ token: 't' }) }));
jest.mock('../lib/widgets', () => ({ ...jest.requireActual('../lib/widgets'), buscarWidget: jest.fn() }));
jest.mock('../components/chat/Moldura', () => {
  const { Text, View } = require('react-native');
  return { Carregando: () => <Text>carregando</Text>, Moldura: ({ titulo, pronto, children }: any) => <View><Text>{`${titulo}|${pronto}`}</Text>{children}</View> };
});
jest.mock('../components/ui', () => {
  const { Text } = require('react-native');
  return { Texto: ({ children }: any) => <Text>{children}</Text> };
});
jest.mock('../theme', () => ({ ...jest.requireActual('../theme'), useTheme: () => ({ spacing: { xs: 4, md: 12 }, layout: { chatMaxWidth: 700, containerMaxWidth: 900 } }) }));

const textos = (t: ReturnType<typeof create>) => t.root.findAllByType(Text).map((n) => [n.props.children].flat().join('')).join('\n');
const Quadro = ({ campos = { sigla: 'X' }, pronto = true }) => (
  <WidgetDeDados<{ n: number }> tipo="sala" campos={campos} pronto={pronto} falha="deu ruim"
    quadro={(d) => ({ titulo: d ? 'com dados' : 'sem dados', arquivo: 'a' })} desenhar={(d, l) => <Text>{`n=${d.n} l=${l}`}</Text>} />
);
async function montar(el: React.ReactElement) {
  let t!: ReturnType<typeof create>;
  await act(async () => { t = create(el); });
  return t;
}
beforeEach(() => jest.mocked(buscarWidget).mockReset());

test('loading, then data drawn once the width is measured', async () => {
  jest.mocked(buscarWidget).mockResolvedValue({ n: 7 });
  const t = await montar(<Quadro />);
  expect(buscarWidget).toHaveBeenCalledWith('sala', { sigla: 'X' });
  expect(textos(t)).toContain('com dados|false');
  await act(async () => { t.root.findAllByType(View).find((v) => v.props.onLayout)!.props.onLayout({ nativeEvent: { layout: { width: 300 } } }); });
  expect(textos(t)).toContain('n=7 l=300');
  expect(textos(t)).toContain('com dados|true');
});

test('failure shows the widget\'s message; a gone reference leaves nothing; an unfinished block does not fetch', async () => {
  jest.mocked(buscarWidget).mockRejectedValue(new Error('x'));
  expect(textos(await montar(<Quadro />))).toContain('deu ruim');
  jest.mocked(buscarWidget).mockReset().mockResolvedValue(null);
  expect((await montar(<Quadro />)).toJSON()).toBeNull();
  jest.mocked(buscarWidget).mockReset();
  expect(textos(await montar(<Quadro pronto={false} />))).toContain('carregando');
  expect(buscarWidget).not.toHaveBeenCalled();
});

test('the registry draws known fences and leaves unknown ones out', async () => {
  jest.mocked(buscarWidget).mockResolvedValue(null);
  expect((await montar(<WidgetRegistrado tipo="hologramas" campos={{}} pronto />)).toJSON()).toBeNull();
  expect((await montar(<WidgetRegistrado tipo="constructor" campos={{}} pronto />)).toJSON()).toBeNull();
  await montar(<WidgetRegistrado tipo="grade" campos={{ turmas: 'A:1' }} pronto />);
  expect(buscarWidget).toHaveBeenCalledWith('grade', { turmas: 'A:1' });
});
