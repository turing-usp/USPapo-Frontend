import React from 'react';
import { act, create } from 'react-test-renderer';
import { BackHandler, Linking } from 'react-native';

import { abrirLink, urlWeb } from '../lib/links';
import { umaVez } from '../lib/umaVez';
import { useFecharComVoltar } from '../lib/voltar';

function Camada({ id, ativo, aoFechar }: { id: string; ativo: boolean; aoFechar: (id: string) => void }) {
  useFecharComVoltar(ativo, () => aoFechar(id));
  return null;
}

test('Back closes only the layer opened last, then the one under it', async () => {
  const fechadas: string[] = [];
  let voltar: (() => boolean) | undefined;
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, f: () => boolean) => {
    voltar = f;
    return { remove: () => { voltar = undefined; } };
  }) as never);
  const aoFechar = (id: string) => fechadas.push(id);
  let tela!: ReturnType<typeof create>;
  await act(async () => { tela = create(<><Camada id="gaveta" ativo aoFechar={aoFechar} /><Camada id="menu" ativo aoFechar={aoFechar} /></>); });
  expect(voltar!()).toBe(true);
  await act(async () => { tela.update(<><Camada id="gaveta" ativo aoFechar={aoFechar} /><Camada id="menu" ativo={false} aoFechar={aoFechar} /></>); });
  voltar!();
  expect(fechadas).toEqual(['menu', 'gaveta']);
  await act(async () => { tela.unmount(); });
  expect(voltar).toBeUndefined();
  jest.restoreAllMocks();
});

test('a link in a calendar file: only http(s) is shown and opened, a malformed one never throws', () => {
  expect(urlWeb('https://uspapo.turingusp.com/x?y=1')?.hostname).toBe('uspapo.turingusp.com');
  expect(urlWeb('javascript:alert(1)')).toBeNull();
  expect(urlWeb('ht!tp://%%')).toBeNull();
  expect(urlWeb('')).toBeNull();
  const abrir = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
  abrirLink('javascript:alert(1)');
  expect(abrir).not.toHaveBeenCalled();
  abrirLink('https://usp.br');
  expect(abrir).toHaveBeenCalledWith('https://usp.br');
  abrir.mockRestore();
});

test('rename: submit then blur confirms once; re-arming allows the next edit', () => {
  const v = umaVez();
  expect([v.tomar(), v.tomar()]).toEqual([true, false]);
  v.rearmar();
  expect(v.tomar()).toBe(true);
});
