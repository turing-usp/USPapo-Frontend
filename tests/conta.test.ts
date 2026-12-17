// State transitions of the Contract sources: what one account typed or attached never reaches the next,
// and a retried question keeps what it was sent with.
import { expect, test } from 'bun:test';
import { Glob } from 'bun';

const raiz = new URL('..', import.meta.url).pathname;
const nucleo = [...new Glob('nucleo/*.contract').scanSync(raiz)];

// Each `action name(...)`: the lines of its body (deeper than the action line).
async function acoes(): Promise<Map<string, string[]>> {
  const mapa = new Map<string, string[]>();
  for (const f of nucleo) {
    const linhas = (await Bun.file(raiz + f).text()).split('\n');
    linhas.forEach((l, i) => {
      const m = /^(\s*)action (\w+)/.exec(l);
      if (!m) return;
      const corpo: string[] = [];
      for (let j = i + 1; j < linhas.length; j++) {
        const x = linhas[j];
        if (x.trim() !== '' && x.length - x.trimStart().length <= m[1].length) break;
        corpo.push(x);
      }
      mapa.set(m[2], corpo);
    });
  }
  return mapa;
}

// The states an action assigns, following the actions it calls.
function atribuidos(mapa: Map<string, string[]>, nome: string, vistos = new Set<string>()): Set<string> {
  const saida = new Set<string>();
  if (vistos.has(nome)) return saida;
  vistos.add(nome);
  for (const l of mapa.get(nome) ?? []) {
    const m = /^\s*(\w+)\s*=[^=]/.exec(l);
    if (m) saida.add(m[1]);
    for (const c of l.matchAll(/\b(\w+)\(/g)) if (mapa.has(c[1])) for (const s of atribuidos(mapa, c[1], vistos)) saida.add(s);
  }
  return saida;
}

test('sair zera o rascunho, o anexo e a fila da conta (o próximo login não os herda)', async () => {
  const mapa = await acoes();
  const conversa = await Bun.file(raiz + 'nucleo/conversa.contract').text();
  const daConta = [...conversa.matchAll(/^\s*state (rascunho\w*|anexo\w*|fila\w*|naFila|conversaAtual|turnos|novas)\b/gm)].map((m) => m[1]);
  expect(daConta.length).toBeGreaterThan(8);
  const zerados = atribuidos(mapa, 'sair');
  expect(daConta.filter((s) => !zerados.has(s))).toEqual([]);
});

test('uma leitura que falhou não é "conversa não encontrada": a tela oferece tentar de novo', async () => {
  const chat = await Bun.file(raiz + 'telas/chat.contract').text();
  const conversa = await Bun.file(raiz + 'nucleo/conversa.contract').text();
  expect(conversa).toMatch(/derive leituraFalhou = failed\(leitura\)/);
  expect(chat).toMatch(/if falhouAoAbrir:\n\s+Estado\([^\n]*agir=lerDeNovo\)\n\s+else:\n\s+Estado\([^\n]*Não encontrei esta conversa/);
});

test('tentar de novo reenvia a pergunta com o anexo com que ela foi enviada', async () => {
  const mapa = await acoes();
  // Every send records the typed text and the anexo it went with…
  const envio = atribuidos(mapa, 'enviarTurnoSobre');
  for (const s of ['filaTexto', 'filaTipo', 'filaId', 'filaRotulo']) expect(envio.has(s)).toBe(true);
  // …and the retry sends them again (not the visible text with an empty anexo).
  const tentar = (mapa.get('tentarDeNovo') ?? []).join('\n');
  expect(tentar).toMatch(/enviarTurnoSobre\(filaTexto, filaTipo, filaId, filaRotulo\)/);
});

// A one-line Contract `fn` whose body is also valid JavaScript, run as is (names it calls come from `fns`).
async function fnsDe(arquivo: string, nomes: string[]): Promise<Record<string, (...a: unknown[]) => unknown>> {
  const fonte = await Bun.file(raiz + arquivo).text();
  const fns: Record<string, (...a: unknown[]) => unknown> = {};
  for (const nome of nomes) {
    const m = new RegExp(`^fn ${nome}\\(([^)]*)\\) -> \\w+ = (.+)$`, 'm').exec(fonte);
    if (!m) throw new Error(`fn ${nome} não encontrada em ${arquivo}`);
    const args = m[1].split(',').map((a) => a.split(':')[0].trim());
    fns[nome] = (...v: unknown[]) => new Function('fns', ...args, `with (fns) { return (${m[2]}); }`)(fns, ...v);
  }
  return fns;
}

test('um só critério de e-mail: entrar, cadastrar e recuperar recusam o mesmo endereço malformado', async () => {
  const { emailValido } = await fnsDe('nucleo/sessao.contract', ['emailValido', 'enderecoValido', 'dominioValido']);
  for (const ok of ['aluno@usp.br', '  fulana.silva@alumni.usp.br ', 'a@b.co']) expect(emailValido(ok)).toBe(true);
  for (const ruim of ['', 'aluno', 'aluno@usp', '@usp.br', 'a@@usp.br', 'a@usp.br.', 'a@.usp.br', 'a@usp..br',
    'a b@usp.br', 'a@b@usp.br', `${'x'.repeat(400)}@usp.br`]) expect(emailValido(ruim)).toBe(false);

  const mapa = await acoes();
  for (const acao of ['continuarEntrada', 'cadastrar', 'recuperar']) {
    const corpo = (mapa.get(acao) ?? []).join('\n');
    expect(corpo).toMatch(/emailValido\(formEmail\)/);
    expect(corpo).toMatch(/Digite um e-mail válido\./);
  }
});

test('a tela de redefinir tem o olho, e o link de recuperação abre com a senha oculta e o formulário limpo', async () => {
  const entrar = await Bun.file(raiz + 'telas/entrar.contract').text();
  const redefinir = entrar.slice(entrar.indexOf('component Redefinir'));
  expect(redefinir).toMatch(/^\s+verSenha: bool$/m);
  expect(redefinir).toMatch(/^\s+alternarSenha: action$/m);
  expect(redefinir).toMatch(/rotulo="Nova senha"[^\n]*olho=true, verSenha=verSenha[^\n]*alternar=alternarSenha/);
  // The screen gets the shared state and action (not a constant, not `salvar` in the eye's place).
  const app = await Bun.file(raiz + 'app.contract').text();
  const uso = /Redefinir\(([^\n]*)\)/.exec(app)?.[1] ?? '';
  expect(uso).toMatch(/\bverSenha=verSenha\b/);
  expect(uso).toMatch(/\balternarSenha=alternarSenha\b/);
  // Opening the e-mail's link starts hidden: a shown password never carries over into this form.
  const mapa = await acoes();
  const corpo = (mapa.get('aplicarRetorno') ?? []).join('\n');
  const recuperacao = corpo.slice(corpo.indexOf('"recovery"'));
  expect(recuperacao).toMatch(/limparFormulario\(\)/);
  expect(atribuidos(mapa, 'limparFormulario').has('verSenha')).toBe(true);
});
