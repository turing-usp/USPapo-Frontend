import { definirMemoriaAtiva, itensDaMemoria, lerMemoria, limparMemoria, paraMemoria, removerFatos, tabelaAusente } from '../lib/memoria';

const mockRpc = jest.fn();
let mockResposta: unknown = { data: null, error: null, status: 200 };
jest.mock('../lib/supabase', () => {
  const cadeia = { select: () => cadeia, eq: () => cadeia, maybeSingle: async () => mockResposta };
  return { supabase: { from: () => cadeia, rpc: (...args: unknown[]) => mockRpc(...args) } };
});

test('a missing row is on and empty; a malformed fatos is empty', () => {
  expect(paraMemoria(null)).toEqual({ ativa: true, fatos: {} });
  expect(paraMemoria({ ativa: false, fatos: ['x'] })).toEqual({ ativa: false, fatos: {} });
  expect(paraMemoria({ ativa: true, fatos: { curso: 'BCC' } })).toEqual({ ativa: true, fatos: { curso: 'BCC' } });
});

test('facts are listed in label order, notes last with their index, blanks skipped', () => {
  const itens = itensDaMemoria({
    observacoes: ['Faz estágio', '', 'Mora em Pinheiros'], vinculo: 'graduação', curso: ' Engenharia Elétrica ',
    unidade: '', ingresso: 2026, extra: 'ignorado',
  });
  expect(itens).toEqual([
    { chave: 'curso', rotulo: 'Curso', valor: 'Engenharia Elétrica' },
    { chave: 'ingresso', rotulo: 'Ingresso', valor: '2026' },
    { chave: 'vinculo', rotulo: 'Vínculo', valor: 'graduação' },
    { chave: 'observacoes', rotulo: 'Observações', valor: 'Faz estágio', indice: 0 },
    { chave: 'observacoes', rotulo: 'Observações', valor: 'Mora em Pinheiros', indice: 2 },
  ]);
  expect(itensDaMemoria({})).toEqual([]);
  expect(itensDaMemoria({ observacoes: 'não é lista', campus: { x: 1 } })).toEqual([]);
});

test('a table that does not exist yet reads as unavailable', async () => {
  expect(tabelaAusente({ code: 'PGRST205' })).toBe(true);
  expect(tabelaAusente({ code: '42P01' })).toBe(true);
  expect(tabelaAusente({ code: '' }, 404)).toBe(true);
  expect(tabelaAusente({ code: '42501' }, 403)).toBe(false);
  expect(tabelaAusente(null, 404)).toBe(false);

  mockResposta = { data: null, error: { code: 'PGRST205', message: 'missing' }, status: 404 };
  await expect(lerMemoria('u')).resolves.toBeNull();
  mockResposta = { data: null, error: null, status: 200 };
  await expect(lerMemoria('u')).resolves.toEqual({ ativa: true, fatos: {} });
});

test('every memory write is one RPC: toggle, forget by text, clear', async () => {
  mockRpc.mockResolvedValue({ data: null, error: null });
  expect(await definirMemoriaAtiva(false)).toBe(true);
  expect(mockRpc).toHaveBeenLastCalledWith('memoria_ativar', { p_ativa: false });

  mockRpc.mockResolvedValue({ data: { observacoes: ['nova do backend'] }, error: null });
  const itens = [{ chave: 'observacoes' as const, valor: 'velha' }, { chave: 'curso' as const, valor: 'BCC' }];
  expect(await removerFatos(itens)).toEqual({ observacoes: ['nova do backend'] });
  expect(mockRpc).toHaveBeenLastCalledWith('memoria_esquecer', { textos: ['velha', 'BCC'] });

  mockRpc.mockResolvedValue({ data: {}, error: null });
  expect(await limparMemoria()).toEqual({});
  expect(mockRpc).toHaveBeenLastCalledWith('memoria_limpar');
});

test('a failed RPC is reported, never thrown', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockRpc.mockResolvedValue({ data: null, error: { message: 'x' } });
  expect(await definirMemoriaAtiva(true)).toBe(false);
  expect(await removerFatos([{ valor: 'a' }])).toBeNull();
  mockRpc.mockRejectedValue(new Error('offline'));
  expect(await limparMemoria()).toBeNull();
});
