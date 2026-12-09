/**
 * Password recovery always finishes on the web, from any device: the e-mail link opens the site
 * with the session in its fragment (no PKCE verifier to lose: the request may come from the app,
 * the link be opened on a computer), and the site's /reset sets the new password. The return URL
 * includes the root slash: Supabase allowlists such as https://example.com/** reject the bare origin.
 */
import { Platform } from 'react-native';

import { mapAuthError } from './auth-erros';
import { SITE_URL } from './config';
import { SUPABASE_ANON_KEY, SUPABASE_URL, supabase } from './supabase';

/** Website root with a trailing slash, accepted by origin/** redirect allowlists. */
function urlDoSite(): string {
  const origem = Platform.OS === 'web' ? globalThis.location?.origin ?? '' : SITE_URL;
  return origem ? `${origem.replace(/\/+$/, '')}/` : '';
}

/**
 * Sends the recovery e-mail; null on success, else the message to show. A direct call to GoTrue
 * (`/recover` without a PKCE challenge), so the link carries the session itself.
 */
export async function pedirRedefinicao(email: string): Promise<string | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/recover?redirect_to=${encodeURIComponent(urlDoSite())}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (res.ok) return null;
    const corpo = (await res.json().catch(() => ({}))) as { error_code?: string; code?: unknown };
    return mapAuthError({ code: corpo.error_code ?? (res.status === 429 ? 'over_email_send_rate_limit' : corpo.code) });
  } catch (err) {
    return mapAuthError(err);
  }
}

/**
 * What a recovery link brought, read once as the web app loads (its fragment, which the browser
 * never sends anywhere): a session to set the new password with, or a link that expired or was
 * already used. The fragment leaves the address bar right away.
 */
type LinkDeRecuperacao = { tipo: 'sessao'; access_token: string; refresh_token: string } | { tipo: 'expirado' };

function lerLinkDeRecuperacao(): LinkDeRecuperacao | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  const recuperacao = params.get('type') === 'recovery' && access_token && refresh_token;
  const expirado = params.get('error_code') === 'otp_expired' || (params.get('error') === 'access_denied' && params.has('error_description'));
  if (!recuperacao && !expirado) return null;
  window.history.replaceState(window.history.state, '', `${window.location.pathname}${window.location.search}`);
  return recuperacao ? { tipo: 'sessao', access_token, refresh_token } : { tipo: 'expirado' };
}

const linkDeRecuperacao = lerLinkDeRecuperacao();
/** 'nova': the link's session is on and the new password is due; 'expirado': ask for a new link. */
export type EstadoDaRecuperacao = 'nova' | 'expirado' | null;
let recuperacao: EstadoDaRecuperacao = null;
let aplicada: Promise<EstadoDaRecuperacao> | null = null;

/** Opens the recovery link's session, once (the session gate waits for it before routing). */
export function aplicarLinkDeRecuperacao(): Promise<EstadoDaRecuperacao> {
  aplicada ??= (async () => {
    if (!linkDeRecuperacao) return null;
    if (linkDeRecuperacao.tipo === 'expirado') return (recuperacao = 'expirado');
    const { access_token, refresh_token } = linkDeRecuperacao;
    const { error } = await supabase.auth.setSession({ access_token, refresh_token }).catch((e) => ({ error: e }));
    return (recuperacao = error ? 'expirado' : 'nova');
  })();
  return aplicada;
}

export function estadoDaRecuperacao(): EstadoDaRecuperacao {
  return recuperacao;
}

/** The new password was saved (or the link refused): /reset goes back to asking for an e-mail. */
export function encerrarRecuperacao(): void {
  recuperacao = null;
}

