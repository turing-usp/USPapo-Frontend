/**
 * Leaving the account: the device forgets what the account left on it (offline history, pending
 * first question, this device's push registration) and Supabase drops the session; the session
 * gate (app/_layout) then sends the app to /login. Used by "Sair" and by any 401 from the backend.
 */
import { limparDadosDoUsuario } from './armazenamento';
import { esquecerAparelho } from './notificacoes';
import { supabase } from './supabase';

let saindo: Promise<void> | null = null;

/** Never throws; calls made while one is running share it (a screen of widgets can fail together). */
export function sair(): Promise<void> {
  saindo ??= (async () => {
    await esquecerAparelho().catch(() => undefined); // needs the session still open
    await supabase.auth.signOut().catch(() => undefined);
    await limparDadosDoUsuario();
  })().finally(() => { saindo = null; });
  return saindo;
}
