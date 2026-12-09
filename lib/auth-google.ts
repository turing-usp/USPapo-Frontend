/**
 * "Continuar com o Google". Web is a full-page redirect back to the origin (detectSessionInUrl
 * exchanges the PKCE code); native opens the system browser and waits for the
 * `uspapofe://auth/callback` deep link (app/(auth)/auth/callback.tsx also finishes it when the
 * system had closed the app meanwhile). Both targets must be listed in Supabase Auth > URL
 * Configuration > Redirect URLs.
 */
import * as Linking from 'expo-linking';
import { AppState, Platform } from 'react-native';

import { mapAuthError } from './auth-erros';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';

export type ResultadoOAuth = { ok: true } | { ok: false; cancelado: boolean; mensagem?: string };

/** Where the provider sends the user back (web origin, or the app deep link). */
/** Where the provider sends the user back (web origin, or the app deep link). */
export function urlDeRetorno(): string {
  return Platform.OS === 'web' ? globalThis.location?.origin ?? '' : Linking.createURL('/auth/callback');
}

/** Website root with a trailing slash, accepted by origin/** redirect allowlists. */
function parametro(url: string, nome: string): string | null {
  const consulta = `${url.split('?')[1] ?? ''}&${url.split('#')[1] ?? ''}`;
  for (const par of consulta.split(/[&#]/)) {
    const [chave, valor] = par.split('=');
    if (chave === nome && valor) return decodeURIComponent(valor.replace(/\+/g, ' '));
  }
  return null;
}

/** Opens `url` and resolves with the redirect, or null when the user came back without finishing. */
async function abrirEEsperar(url: string): Promise<string | null> {
  let resolver: (v: string | null) => void = () => undefined;
  const espera = new Promise<string | null>((r) => (resolver = r));
  let saiu = false;
  let desistir: ReturnType<typeof setTimeout> | undefined;
  const link = Linking.addEventListener('url', ({ url: volta }) => resolver(volta));
  const estado = AppState.addEventListener('change', (novo) => {
    if (novo !== 'active') saiu = true;
    else if (saiu) desistir = setTimeout(() => resolver(null), 1200); // the deep link may lag the foreground event
  });
  try {
    return (await Linking.openURL(url).then(() => true, () => false)) ? await espera : null;
  } finally {
    clearTimeout(desistir);
    link.remove();
    estado.remove();
  }
}

/** Native: a Google round trip is waiting on its deep link, and the codes already exchanged (each works once). */
let googleEmCurso = false;
const codigosTrocados = new Set<string>();

export async function entrarComGoogle(): Promise<ResultadoOAuth> {
  googleEmCurso = Platform.OS !== 'web';
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: urlDeRetorno(), skipBrowserRedirect: Platform.OS !== 'web', queryParams: { prompt: 'select_account' } },
    });
    if (error) return { ok: false, cancelado: false, mensagem: mapAuthError(error) };
    if (Platform.OS === 'web') return { ok: true };
    const volta = data?.url ? await abrirEEsperar(data.url) : null;
    if (!volta) return { ok: false, cancelado: true };
    const recusa = parametro(volta, 'error');
    if (recusa) {
      return recusa === 'access_denied' ? { ok: false, cancelado: true }
        : { ok: false, cancelado: false, mensagem: 'Não foi possível entrar com o Google. Tente de novo.' };
    }
    const codigo = parametro(volta, 'code');
    if (!codigo) return { ok: false, cancelado: true };
    codigosTrocados.add(codigo);
    const troca = await supabase.auth.exchangeCodeForSession(codigo);
    return troca.error ? { ok: false, cancelado: false, mensagem: mapAuthError(troca.error) } : { ok: true };
  } catch (err) {
    return { ok: false, cancelado: false, mensagem: mapAuthError(err) };
  } finally {
    googleEmCurso = false;
  }
}

/**
 * Native: Google's deep link as a route. null when the login screen is the one waiting for it
 * (or already exchanged its code); otherwise the system had closed the app while the browser was
 * open, the PKCE verifier survived in storage, and the sign-in finishes here.
 */
export async function concluirGoogle(url: string): Promise<ResultadoOAuth | null> {
  const codigo = parametro(url, 'code');
  if (googleEmCurso || (codigo && codigosTrocados.has(codigo))) return null;
  const recusa = parametro(url, 'error');
  if (recusa) return { ok: false, cancelado: recusa === 'access_denied' };
  if (!codigo) return { ok: false, cancelado: true };
  codigosTrocados.add(codigo);
  const troca = await supabase.auth.exchangeCodeForSession(codigo).catch((e) => ({ error: e }));
  return troca.error ? { ok: false, cancelado: false, mensagem: mapAuthError(troca.error) } : { ok: true };
}

let google: Promise<boolean> | null = null;

/**
 * Whether the Supabase project has Google sign-in on (its public /auth/v1/settings). The button
 * only shows where it can work, and appears on its own once the project turns Google on. If the
 * check cannot run, the button shows (and asks again next time).
 */
export function googleAtivo(): Promise<boolean> {
  google ??= fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY ?? '' } })
    .then(async (res) => (res.ok ? Boolean(((await res.json()) as { external?: { google?: boolean } }).external?.google) : true))
    .catch(() => {
      google = null;
      return true;
    });
  return google;
}

