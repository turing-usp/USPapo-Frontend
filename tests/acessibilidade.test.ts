// Accessibility rules of the Contract sources that no compiler checks (WCAG via the web host's ARIA).
import { expect, test } from 'bun:test';
import { Glob } from 'bun';

const raiz = new URL('..', import.meta.url).pathname;
const fontes = ['app.contract', ...['telas', 'ui', 'nucleo', 'plataformas'].flatMap((d) => [...new Glob(`${d}/**/*.contract`).scanSync(raiz)])];
const ler = async (f: string) => (await Bun.file(raiz + f).text()).split('\n');
const recuo = (l: string) => l.length - l.trimStart().length;

test('aria-label num contêiner vem com um papel: num div genérico o leitor de tela o ignora', async () => {
  const achados: string[] = [];
  for (const f of fontes) {
    (await ler(f)).forEach((l, i) => {
      if (/^\s*(column|row|text)\b/.test(l) && /\baria-label=/.test(l) && !/\brole=/.test(l)) achados.push(`${f}:${i + 1}`);
    });
  }
  expect(achados).toEqual([]);
});

test('aria-live nunca fica dentro de um for: uma região viva por linha fala cada linha por conta própria', async () => {
  const achados: string[] = [];
  for (const f of fontes) {
    const linhas = await ler(f);
    linhas.forEach((l, i) => {
      if (!/\baria-live=/.test(l)) return;
      let nivel = recuo(l);
      for (let j = i - 1; j >= 0 && nivel > 0; j--) {
        const acima = linhas[j];
        if (acima.trim() === '' || recuo(acima) >= nivel) continue;
        nivel = recuo(acima);
        if (/^\s*for\b/.test(acima)) achados.push(`${f}:${i + 1}`);
      }
    });
  }
  expect(achados).toEqual([]);
});

test('o que só um ícone ou uma cor diz também está em palavras para o leitor de tela', async () => {
  const entrar = await Bun.file(raiz + 'telas/entrar.contract').text();
  // The password rules: the tick is an icon and a color, the label says met or missing.
  expect(entrar).toMatch(/role="list" aria-label="Requisitos da senha"/);
  expect(entrar).toMatch(/role="listitem" aria-label=`\$\{r\.rotulo\}: \$\{r\.ok \? "atendido" : "falta"\}`/);
  // A row's value ("novo" on an unread notice, a time on the home) is in its label, not only on screen.
  const base = await Bun.file(raiz + 'ui/base.contract').text();
  const fileira = base.slice(base.indexOf('component FileiraDeToque'), base.indexOf('component SeletorDeTema'));
  const rotulo = /button press=press aria-label=(\(.*?\)) appearance/.exec(fileira)?.[1] ?? '';
  const rotular = new Function('texto', 'apoio', 'valor', `return ${rotulo};`);
  expect(rotular('Aviso', '', 'novo')).toBe('Aviso, novo');
  expect(rotular('Aviso', 'Hoje', 'novo')).toBe('Aviso, Hoje, novo');
  expect(rotular('Sair', '', '')).toBe('Sair');
  expect(rotular('Senha', 'Senha salva', '')).toBe('Senha, Senha salva');
});

test('a busca anuncia quantas conversas achou e lê o trecho de cada uma', async () => {
  const busca = await Bun.file(raiz + 'telas/busca.contract').text();
  // The live region sits outside the `if`: one that appears with its text is often not read.
  const status = /^(\s*)row role="status" aria-live="polite"/m.exec(busca);
  expect(status).not.toBeNull();
  expect(busca.slice(0, status!.index)).not.toMatch(/\n\s+if busca\.trim\(\)\.length >= 2:\s*$/);
  expect(busca).toMatch(/Nenhuma conversa com esse termo\./);
  expect(busca).toMatch(/aria-label=\(c\.achado\.length > 0 \? `\$\{c\.titulo\}: \$\{c\.achado\.slice\(0, \d+\)\.map\(t => t\.texto\)\.join\(""\)\}` : c\.titulo\)/);
});

test('todo formulário de senha tem o olho, e ele alterna todos os campos de senha do formulário', async () => {
  const achados: string[] = [];
  let formularios = 0;
  for (const f of fontes.filter((x) => x.startsWith('telas/'))) {
    const fonte = await Bun.file(raiz + f).text();
    for (const bloco of fonte.split(/^(?=component \w+)/m)) {
      const nome = /^component (\w+)/.exec(bloco)?.[1] ?? f;
      const campos = [...bloco.matchAll(/Campo\(([^\n]*senha=true[^\n]*)\)/g)].map((m) => m[1]);
      if (!campos.length) continue;
      formularios++;
      // One eye at least (a literal `olho=false` on every field leaves the password unreadable)…
      if (campos.every((c) => /\bolho=false\b/.test(c))) achados.push(`${nome}: sem olho`);
      // …and it shows every password field of the form, the confirmation included.
      for (const c of campos) {
        if (!/\bverSenha=verSenha\b/.test(c)) achados.push(`${nome}: ${/rotulo="([^"]*)"/.exec(c)?.[1]} não segue verSenha`);
        if (!/\balternar=alternarSenha\b/.test(c)) achados.push(`${nome}: ${/rotulo="([^"]*)"/.exec(c)?.[1]} não alterna a senha`);
      }
    }
  }
  expect(formularios).toBeGreaterThanOrEqual(4);
  expect(achados).toEqual([]);
  // The eye's own label says what a press does.
  const entrar = await Bun.file(raiz + 'telas/entrar.contract').text();
  expect(entrar).toMatch(/button press=alternar aria-label=\(verSenha \? "Ocultar senha" : "Mostrar senha"\)/);
});

test('o cartão do aviso diz que é patrocinado e o que o toque faz, sem pontuação vazia', async () => {
  const fonte = await Bun.file(raiz + 'telas/avisos.contract').text();
  const fns: Record<string, (...a: unknown[]) => unknown> = {};
  for (const nome of ['rotuloDoAviso', 'semPatrocinado']) {
    const m = new RegExp(`^fn ${nome}\\(([^)]*)\\) -> \\w+ = (.+)$`, 'm').exec(fonte)!;
    const args = m[1].split(',').map((a) => a.split(':')[0].trim());
    fns[nome] = (...v: unknown[]) => new Function('fns', ...args, `with (fns) { return (${m[2]}); }`)(fns, ...v);
  }
  const { rotuloDoAviso } = fns;
  // The Mural and the open notice pass the sponsor alone (the corner writes "Patrocinado" on screen).
  expect(rotuloDoAviso('Feira', 'Empresa X', true, 'Abrir')).toBe('Patrocinado: Feira. Empresa X. Abrir.');
  // The home passes "…, patrocinado": said once.
  expect(rotuloDoAviso('Feira', 'Empresa X, patrocinado', true, 'Abrir')).toBe('Patrocinado: Feira. Empresa X. Abrir.');
  expect(rotuloDoAviso('Feira', '', true, 'Abrir')).toBe('Patrocinado: Feira. Abrir.');
  expect(rotuloDoAviso('Provas', 'Até sexta', false, 'Abrir')).toBe('Aviso: Provas. Até sexta. Abrir.');
  // Every card says its own action: the open notice's big card asks, it does not open.
  const usos = [...(await Promise.all(['telas/avisos.contract', 'telas/inicio.contract'].map((f) => Bun.file(raiz + f).text()))).join('\n').matchAll(/CartaoDoAviso\(([^\n]*)\)/g)].map((m) => m[1]);
  expect(usos.length).toBe(3);
  for (const u of usos) expect(u).toMatch(/\bacao="(Abrir|Perguntar ao USPapo)"/);
  expect(usos.find((u) => /press=perguntar\b/.test(u))).toMatch(/acao="Perguntar ao USPapo"/);
});

test('o nome de um botão contém o texto que ele mostra, e um botão que liga e desliga diz se está ligado', async () => {
  // WCAG 2.5.3: the version line's button is named by what it shows (a name of its own hid the version).
  const ajustes = await Bun.file(raiz + 'telas/ajustes.contract').text();
  const versao = /button press=abrir\("https:\/\/uspapo\.turingusp\.com"\) aria-label=`([^`]*)`[^\n]*\n\s+text `([^`]*)`/.exec(ajustes);
  expect(versao).not.toBeNull();
  expect(versao![1].startsWith(versao![2])).toBe(true);
  // The bin opens and closes the delete confirmation: announced as pressed, 44 wide like the others.
  const patrocinio = await Bun.file(raiz + 'telas/patrocinio.contract').text();
  expect(patrocinio).toMatch(/BotaoDeAlternar\(icone="lixo", [^\n]*lado=44, ligado=confirmando, press=confirmar\(arquivo\.id\)\)/);
  expect(patrocinio).not.toMatch(/lado=32/);
});

test('"Senha salva" é anunciada por uma região viva que já estava na tela, não só escrita numa legenda', async () => {
  const base = await Bun.file(raiz + 'ui/base.contract').text();
  const anuncio = base.slice(base.indexOf('component Anuncio'), base.indexOf('\n\n', base.indexOf('component Anuncio')));
  // The region itself is unconditional (only its text comes and goes) and out of the layout.
  expect(anuncio).toMatch(/\n {4}row role="status" aria-live="polite" aria-atomic=true position="absolute"/);
  expect(anuncio).toMatch(/\n {6}if texto != "":/);
  for (const [f, uso] of [['telas/ajustes.contract', 'Anuncio(texto=(feito ? "Senha salva" : ""))'],
    ['telas/entrar.contract', 'Anuncio(texto=(pronta ? "Senha salva" : (enviado ? "Link enviado" : "")))']]) {
    const linhas = await ler(f);
    const i = linhas.findIndex((l) => l.trim() === uso);
    expect(i).toBeGreaterThan(-1);
    // No `if` above it at a lower indent: a region mounted with its text is often not read.
    let nivel = recuo(linhas[i]);
    for (let j = i - 1; j >= 0 && nivel > 0; j--) {
      if (linhas[j].trim() === '' || recuo(linhas[j]) >= nivel) continue;
      nivel = recuo(linhas[j]);
      expect(linhas[j]).not.toMatch(/^\s*(if|elif|else)\b/);
    }
  }
});

test('a imagem de um aviso tem nome: o título do comunicado, numerada quando há mais de uma', async () => {
  const fonte = await Bun.file(raiz + 'telas/avisos.contract').text();
  expect(fonte).toMatch(/image u [^\n]*alt=altDaImagem\(comunicado\.titulo, i, imagens\.length\)/);
  expect(fonte).not.toMatch(/image u [^\n]*alt=""/);
  const m = /^fn altDaImagem\(([^)]*)\) -> \w+ = (.+)$/m.exec(fonte)!;
  const alt = new Function(...m[1].split(',').map((a) => a.split(':')[0].trim()), `return (${m[2]});`);
  expect(alt('Feira de estágios', 0, 1)).toBe('Feira de estágios');
  expect(alt('Feira de estágios', 1, 2)).toBe('Feira de estágios, imagem 2 de 2');
});
