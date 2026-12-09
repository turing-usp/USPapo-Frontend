/** Auth failures as pt-BR messages (no raw codes, no enumeration hints) and the password rules. */

const ERROS: Record<string, string> = {
  email_not_confirmed: 'Confira seu e-mail para ativar a conta',
  invalid_credentials: 'E-mail ou senha incorretos',
  user_already_exists: 'Este e-mail já está cadastrado',
  over_email_send_rate_limit: 'Muitas tentativas. Espere alguns minutos e tente de novo',
  over_request_rate_limit: 'Muitas tentativas. Espere alguns minutos e tente de novo',
  same_password: 'A nova senha precisa ser diferente da atual',
  session_expired: 'Sua sessão expirou',
  reauthentication_needed: 'Por segurança, entre de novo na conta antes de trocar a senha',
};
const REDE = 'Verifique sua conexão e tente de novo';
const SENHA_FRACA: Record<string, string> = {
  length: 'A senha precisa ser mais longa',
  characters: 'A senha precisa combinar letras maiúsculas e minúsculas, números e símbolos',
  pwned: 'Esta senha já vazou em alguma lista pública, escolha outra',
};

export function mapAuthError(err: unknown): string {
  if (err instanceof TypeError) return REDE;
  const e = (typeof err === 'object' && err ? err : {}) as { code?: unknown; name?: unknown; message?: unknown; reasons?: unknown };
  if (e.name === 'AuthRetryableFetchError') return REDE;
  if (typeof e.message === 'string' && e.message.includes('Sua sessão expirou')) return 'Sua sessão expirou';
  if (e.code === 'weak_password') {
    const motivos = (Array.isArray(e.reasons) ? e.reasons : []).map((r) => SENHA_FRACA[String(r)]).filter(Boolean);
    return motivos.length ? motivos.join('. ') : 'A senha é muito fraca. Use mais letras, números e símbolos.';
  }
  return (typeof e.code === 'string' && ERROS[e.code]) || 'Algo deu errado, tente de novo';
}

export const REGRAS_DE_SENHA: [string, (s: string) => boolean][] = [
  ['Pelo menos 8 caracteres', (s) => s.length >= 8],
  ['Uma letra maiúscula', (s) => /[A-Z]/.test(s)],
  ['Uma letra minúscula', (s) => /[a-z]/.test(s)],
  ['Um número', (s) => /[0-9]/.test(s)],
  ['Um caractere especial', (s) => /[^A-Za-z0-9]/.test(s)],
];
export const senhaValida = (s: string) => REGRAS_DE_SENHA.every(([, ok]) => ok(s));

