/** Native: the manual's font files from the app bundle as base64, for the answer WebView (it cannot see the app's fonts). */
import { Asset } from 'expo-asset';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import type { FaceDoApp } from './katex-nativo';

const ARQUIVOS: Record<FaceDoApp, number> = {
  corpo: require('../assets/fonts/MPLUS1p-Regular.ttf'),
  negrito: require('../assets/fonts/MPLUS1p-Bold.ttf'),
  titulo: Platform.OS === 'ios' ? require('../assets/fonts/Changa-Medium-iOS.ttf') : require('../assets/fonts/Changa-Medium.ttf'),
  mono: require('../assets/fonts/RobotoMono-Regular.ttf'),
};

const lidas = new Map<FaceDoApp, Promise<string>>();

/** Base64 of each face asked for, read once; a face that cannot be read is empty (the page falls back to the system's). */
export async function lerFontes(faces: FaceDoApp[]): Promise<Record<FaceDoApp, string>> {
  const saida: Record<FaceDoApp, string> = { corpo: '', negrito: '', titulo: '', mono: '' };
  await Promise.all(faces.map(async (face) => {
    if (!lidas.has(face)) {
      lidas.set(face, (async () => {
        const ativo = await Asset.fromModule(ARQUIVOS[face]).downloadAsync();
        return ativo.localUri ? readAsStringAsync(ativo.localUri, { encoding: EncodingType.Base64 }) : '';
      })().catch(() => {
        lidas.delete(face);
        return '';
      }));
    }
    saida[face] = await (lidas.get(face) as Promise<string>);
  }));
  return saida;
}
