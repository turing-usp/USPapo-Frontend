import React from 'react';
import { act, create } from 'react-test-renderer';

import { LinhaTocavel, tintaDoDestaque, tintaDoToque } from '../components/ui/Toque';

jest.mock('../theme', () => ({
  alfa: (cor: string, a: number) => `${cor}@${a}`,
  useTheme: () => ({ colors: { foreground: '#fff' }, radius: { sm: 8, md: 12, lg: 16, full: 9999 } }),
}));

test('tints: light under the mouse, stronger pressed, none at rest', () => {
  expect(tintaDoToque({ pressed: false }, '#fff')).toBe('transparent');
  expect(tintaDoToque({ pressed: false, hovered: true }, '#fff')).toBe('#fff@0.06');
  expect(tintaDoToque({ pressed: true }, '#fff')).toBe('#fff@0.1');
  expect(tintaDoDestaque({ pressed: false }, '#fff')).toBe('#fff@0.06');
});

test('LinhaTocavel is a button with the radius and tint of its state', async () => {
  let tela!: ReturnType<typeof create>;
  await act(async () => { tela = create(<LinhaTocavel raio="full" accessibilityLabel="Abrir" style={{ padding: 4 }} />); });
  const achar = () => tela.root.findAll((n) => typeof n.props.style === 'function' && n.props.accessibilityRole === 'button')[0];
  const linha = achar();
  expect(linha.props.accessibilityRole).toBe('button');
  const estilo = (e: { pressed: boolean; hovered?: boolean }) => [linha.props.style(e)].flat(Infinity);
  expect(estilo({ pressed: false })).toEqual([{ padding: 4 }, { borderRadius: 9999, backgroundColor: 'transparent' }]);
  expect(estilo({ pressed: true })[1]).toMatchObject({ backgroundColor: '#fff@0.1' });
  await act(async () => { tela.update(<LinhaTocavel destaque="#f80" />); });
  expect(([achar().props.style({ pressed: false })].flat(Infinity)[1] as { backgroundColor: string }).backgroundColor).toBe('#f80');
});
