// LaTeX in an answer as plain Unicode text: no host here typesets math, and the raw source reads
// worse than `x² + √(y)/2`. Only the unambiguous delimiters count (\( \), \[ \], $$ $$): a single
// `$` is money in Portuguese ("R$ 10").

const SIMBOLOS = Object.freeze([
  'alpha α', 'beta β', 'gamma γ', 'delta δ', 'epsilon ε', 'varepsilon ε', 'theta θ', 'lambda λ', 'mu μ', 'nu ν', 'pi π', 'rho ρ', 'sigma σ', 'tau τ',
  'phi φ', 'varphi φ', 'chi χ', 'psi ψ', 'omega ω', 'eta η', 'xi ξ', 'zeta ζ', 'kappa κ', 'Gamma Γ', 'Delta Δ', 'Theta Θ', 'Lambda Λ', 'Pi Π', 'Sigma Σ',
  'Phi Φ', 'Psi Ψ', 'Omega Ω', 'times ×', 'cdot ·', 'div ÷', 'pm ±', 'mp ∓', 'leq ≤', 'le ≤', 'geq ≥', 'ge ≥', 'neq ≠', 'ne ≠', 'approx ≈', 'equiv ≡',
  'sim ∼', 'propto ∝', 'infty ∞', 'partial ∂', 'nabla ∇', 'sum ∑', 'prod ∏', 'iint ∬', 'oint ∮', 'int ∫', 'in ∈', 'notin ∉', 'subset ⊂', 'subseteq ⊆', 'cup ∪', 'cap ∩',
  'emptyset ∅', 'forall ∀', 'exists ∃', 'neg ¬', 'land ∧', 'lor ∨', 'Rightarrow ⇒', 'Leftrightarrow ⇔', 'rightarrow →', 'leftarrow ←', 'to →',
  'mapsto ↦', 'ldots …', 'cdots ⋯', 'dots …', 'circ ∘', 'degree °', 'langle ⟨', 'rangle ⟩', 'lfloor ⌊', 'rfloor ⌋', 'lceil ⌈', 'rceil ⌉', 'mid |', 'perp ⊥', 'parallel ∥',
  'lim lim', 'sin sen', 'cos cos', 'tan tan', 'log log', 'ln ln', 'exp exp', 'max max', 'min min', 'det det', 'quad  ', 'qquad  ',
]);
const NORMAIS = '0123456789+-=()niabcdefghjklmoprstuvwxyz';
const ALTOS = '⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱᵃᵇᶜᵈᵉᶠᵍʰʲᵏˡᵐᵒᵖʳˢᵗᵘᵛʷˣʸᶻ';
const BAIXOS = '₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₙᵢₐ___ₑ___ₕⱼₖₗₘₒₚᵣₛₜᵤᵥ_ₓ__';

/** `s` in raised or lowered characters, or written out when one of them does not exist. */
function indice(s: string, tabela: string, sinal: string): string {
  let saida = '';
  for (const c of s) {
    const k = NORMAIS.indexOf(c);
    const x = k < 0 ? '_' : tabela.slice(k, k + 1);
    if (x === '_' || x === '') return s.length > 1 ? `${sinal}(${s})` : `${sinal}${s}`;
    saida += x;
  }
  return saida;
}
const solto = (s: string) => (/^[\w.,²³√πα-ω]*$/.test(s) ? s : `(${s})`);

function emTexto(tex: string): string {
  let t = tex.trim().replace(/\\(left|right|big|Big|displaystyle|limits|,|;|!|:)(?![a-zA-Z])/g, '').replace(/\\\\(\[[^\]]*\])?/g, '\n').replace(/&/g, ' ')
    .replace(/\\(begin|end)\{[^}]*\}(\{[^}]*\})?/g, '').replace(/\\([{}%$#_ ])/g, (_m, c: string) => (c === '{' ? '❴' : c === '}' ? '❵' : c));
  // Innermost groups first, so that nested fractions and roots resolve outward.
  for (let i = 0; i < 12; i++) {
    const antes = t;
    t = t.replace(/\\(?:text|mathrm|mathbf|mathit|mathbb|mathcal|operatorname|textbf|boldsymbol)\{([^{}]*)\}/g, '$1')
      .replace(/\\[dt]?frac\{([^{}]*)\}\{([^{}]*)\}/g, (_m, a: string, b: string) => `${solto(a.trim())}/${solto(b.trim())}`)
      .replace(/\\sqrt\[([^\]]*)\]\{([^{}]*)\}/g, (_m, n: string, a: string) => `${indice(n, ALTOS, '^')}√${solto(a.trim())}`)
      .replace(/\\sqrt\{([^{}]*)\}/g, (_m, a: string) => `√${solto(a.trim())}`)
      .replace(/\\(?:vec|hat|bar|overline|underline|dot|tilde)\{([^{}]*)\}/g, '$1')
      .replace(/\^\{([^{}\\]*)\}/g, (_m, a: string) => indice(a, ALTOS, '^')).replace(/_\{([^{}\\]*)\}/g, (_m, a: string) => indice(a, BAIXOS, '_'));
    if (t === antes) {
      t = t.replace(/\\([a-zA-Z]+)/g, (_m, nome: string) => {
        const achado = SIMBOLOS.find((s) => s.startsWith(`${nome} `));
        return achado ? achado.slice(nome.length + 1) : nome;
      }).replace(/\^([0-9a-zA-Z])/g, (_m, a: string) => indice(a, ALTOS, '^')).replace(/_([0-9a-zA-Z])/g, (_m, a: string) => indice(a, BAIXOS, '_'));
      if (t === antes) break;
    }
  }
  return t.replace(/[{}]/g, '').replace(/❴/g, '{').replace(/❵/g, '}').replace(/[ \t]+/g, ' ').trim();
}

/** An answer with its formulas as text; a displayed one takes a line of its own. Code stays as it is. */
export function comFormulas(texto: string): string {
  if (!/\\\(|\\\[|\$\$/.test(texto)) return texto;
  return texto.split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/).map((parte, i) => (i % 2 ? parte : parte
    .replace(/\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]/g, (_m, a: string | undefined, b: string | undefined) => `\n\n${emTexto(a ?? b ?? '')}\n\n`)
    .replace(/\\\(([\s\S]+?)\\\)/g, (_m, a: string) => emTexto(a)))).join('');
}
