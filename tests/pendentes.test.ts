import { act, create } from 'react-test-renderer';
import React from 'react';

import { chatTemporario, definirTemporario, esquecerPendente, guardarPendente, novoId, tomarPendente, useTemporario } from '../lib/pendentes';

test('the first question is kept until the chat takes it', () => {
  guardarPendente('abc', 'Qual o bandejão hoje?');
  expect(tomarPendente('abc')).toBe('Qual o bandejão hoje?');
  esquecerPendente('abc');
  expect(tomarPendente('abc')).toBeNull();
});

test('temporary chats are recognised by their id', () => {
  expect(chatTemporario('temporario-1')).toBe(true);
  expect(chatTemporario(novoId())).toBe(false);
  expect(novoId()).toMatch(/^[0-9a-f-]{36}$/);
});

test('the temporary switch notifies its readers', async () => {
  let valor = false;
  function Leitor() {
    valor = useTemporario();
    return null;
  }
  let tela!: ReturnType<typeof create>;
  await act(async () => { tela = create(React.createElement(Leitor)); });
  expect(valor).toBe(false);
  await act(async () => { definirTemporario(true); });
  expect(valor).toBe(true);
  await act(async () => { definirTemporario(false); });
  expect(valor).toBe(false);
  await act(async () => { tela.unmount(); });
});
