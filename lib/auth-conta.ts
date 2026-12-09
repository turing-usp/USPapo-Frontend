/** The signed-in account: its session, how it signs in, and its password. */
import { mapAuthError } from './auth-erros';
import { supabase } from './supabase';

/** The signed-in user's id and access token ('' when there is no session). */
export async function sessaoAtual(): Promise<{ userId: string; token: string }> {
  const { data } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
  return { userId: data.session?.user?.id ?? '', token: data.session?.access_token ?? '' };
}

/** How the signed-in account signs in: with a password (e-mail account) and/or with Google. */
export type ContaDeLogin = { email: string; temSenha: boolean; google: boolean };

export async function contaDeLogin(): Promise<ContaDeLogin | null> {
  const { data } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
  if (!data.user?.email) return null;
  const provedores = new Set((data.user.identities ?? []).map((i) => i.provider));
  return { email: data.user.email, temSenha: provedores.has('email'), google: provedores.has('google') };
}

/**
 * Sets a new password; null on success, else the message to show. With `atual` (an account that
 * has a password) it is checked first by signing in again, which also counts as the recent login
 * Supabase asks for before a password change. A Google-only account creates its first password.
 */
export async function trocarSenha(email: string, atual: string | null, nova: string): Promise<string | null> {
  try {
    if (atual !== null) {
      const { error } = await supabase.auth.signInWithPassword({ email, password: atual });
      if (error) return error.code === 'invalid_credentials' ? 'A senha atual está incorreta' : mapAuthError(error);
    }
    const { error } = await supabase.auth.updateUser({ password: nova, ...(atual !== null ? { current_password: atual } : {}) });
    return error ? mapAuthError(error) : null;
  } catch (err) {
    return mapAuthError(err);
  }
}

