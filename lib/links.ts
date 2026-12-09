/** Links from text the app did not write (a model's answer, a sponsor's calendar file). */
import { Linking } from 'react-native';

/** The address when it is a web link (http or https), else null: never throws. */
export function urlWeb(texto: string): URL | null {
  try {
    const url = new URL(texto);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

/** Opens web and mail links only: a `javascript:` link must never run. Returns false (the markdown renderer's "handled"). */
export function abrirLink(url: string): false {
  if (/^(https?:|mailto:)/i.test(url)) void Linking.openURL(url).catch(() => undefined);
  return false;
}
