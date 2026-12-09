/** Native: the finished answer as KaTeX HTML inside an auto-sized WebView (links open outside), with every font and stylesheet bundled. */
import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { WebView } from 'react-native-webview';

import { lerFontes } from '../../lib/fontes-nativas';
import { cssDasFontes, cssDoKatex, facesUsadas } from '../../lib/katex-nativo';
import { abrirLink } from '../../lib/links';
import { FONTES_WEB, cssDaResposta, cssDaTabela, htmlDaResposta } from '../../lib/markdown';
import { useTheme } from '../../theme';

export { temMatematica } from '../../lib/markdown';

export function Matematica({ texto }: { texto: string }) {
  const { colors } = useTheme();
  const [altura, setAltura] = useState(60);
  const corpo = useMemo(() => htmlDaResposta(texto), [texto]);
  const [fontes, setFontes] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    const faces = facesUsadas(corpo);
    void lerFontes(faces).then((dados) => vivo && setFontes(cssDasFontes(faces, dados)));
    return () => { vivo = false; };
  }, [corpo]);
  // #r is a flow-root so the last block's margin counts; re-measured once the fonts load. The
  // WebView cannot see the app's fonts nor the network's: KaTeX's CSS and fonts and the manual's
  // faces are inlined, so formulas render offline. No text selection: a long press opens the
  // answer's menu (Copiar, Compartilhar), as on any other answer.
  const html = useMemo(() => fontes === null ? null : `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${cssDoKatex(corpo)}${fontes}body{margin:0;background:transparent;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}${cssDaResposta(colors, FONTES_WEB, '#r')}${cssDaTabela(colors.foreground)}
.katex-display{overflow-x:auto;overflow-y:hidden}
#r{display:flow-root}</style>
</head><body><div id="r">${corpo}</div><script>
const el=document.getElementById('r');
const r=()=>window.ReactNativeWebView.postMessage(String(Math.ceil(el.getBoundingClientRect().height)));
new ResizeObserver(r).observe(el);document.fonts.ready.then(r);addEventListener('load',r);r();</script></body></html>`, [corpo, fontes, colors]);
  if (html === null) return <View style={{ height: altura }} />;
  return (
    <WebView
      source={{ html }}
      originWhitelist={['about:blank']}
      style={{ height: altura, backgroundColor: 'transparent' }}
      scrollEnabled={false}
      onMessage={(e) => setAltura(Math.max(20, Number(e.nativeEvent.data) || 0))}
      onShouldStartLoadWithRequest={(req) => {
        if (req.url === 'about:blank' || req.url.startsWith('data:')) return true;
        abrirLink(req.url);
        return false;
      }}
    />
  );
}
