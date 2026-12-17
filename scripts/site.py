"""Finishes the static site after `exact --static-web build` (docs/fluxos.md, "Site").

    python3 scripts/site.py <dist/web> <supabase-url> <backend-url>

1. Every page gets the app's identity in its head (icons, manifest, theme color, description)
   in place of Exact's empty icon, and public/'s icons and manifest are copied next to it. Its
   `:hover` rules apply only under a pointer that hovers.
2. .vercel/output (Vercel's Build Output API v3) is written for `vercel deploy --prebuilt`: the
   files, the routes from routes.json (a page per pattern, Exact's redirects), /api proxied to the
   backend, the 404 page, and the security headers. The CSP allows the pages' inline scripts by
   their hashes, which change with every build, so it is generated here and not kept in vercel.json.
"""
import base64
import hashlib
import json
import pathlib
import re
import shutil
import sys

site, supabase, backend = pathlib.Path(sys.argv[1]), sys.argv[2].rstrip("/"), sys.argv[3].rstrip("/")
raiz = pathlib.Path(__file__).resolve().parent.parent

CABECA = (
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg">'
    '<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">'
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">'
    '<link rel="manifest" href="/manifest.webmanifest">'
    '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#ffffff">'
    '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">'
    '<meta name="description" content="USPapo — assistente inteligente para navegar pela USP, do Turing USP.">'
)



def so_com_ponteiro(estilo: re.Match) -> str:
    """Hover only where there is a pointer that hovers: after a tap, a phone keeps `:hover` on the
    button it pressed, which stays highlighted over the next screen."""
    return re.sub(r"([^{}]+:hover)\{([^{}]*)\}", r"@media (hover:hover){\1{\2}}", estilo.group(0))


hashes = set()
for pagina in site.rglob("*.html"):
    html = pagina.read_text(encoding="utf-8")
    html = re.sub(r'<link rel="icon"[^>]*>', "", html, count=1).replace("</title>", "</title>" + CABECA, 1)
    html = re.sub(r"<style.*?</style>", so_com_ponteiro, html, flags=re.S)
    pagina.write_text(html, encoding="utf-8")
    for corpo in re.findall(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", html, re.S):
        hashes.add(base64.b64encode(hashlib.sha256(corpo.encode("utf-8")).digest()).decode())

for nome in ["favicon.svg", "favicon.ico", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "manifest.webmanifest"]:
    shutil.copy2(raiz / "public" / nome, site / nome)

# Vercel: a route per pattern of routes.json, in its order (`:name` is one path segment).
rotas = json.loads((site / "routes.json").read_text(encoding="utf-8"))
csp = "; ".join([
    "default-src 'self'",
    "script-src 'self' " + " ".join(f"'sha256-{h}'" for h in sorted(hashes)),
    "style-src 'self' 'unsafe-inline'",
    f"img-src 'self' data: blob: https://lh3.googleusercontent.com {supabase}",
    f"connect-src 'self' {supabase}",
    "font-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
])
cabecalhos = {
    "Content-Security-Policy": csp,
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "microphone=(self), camera=(), geolocation=()",
}


def regex(padrao):
    partes = [("[^/]+" if p.startswith(":") else re.escape(p)) for p in padrao.strip("/").split("/") if p]
    return "^/" + "/".join(partes) + "/?$"


routes = [{"src": "/(.*)", "headers": cabecalhos, "continue": True}]
routes += [{"src": "^/assets/(.*)$", "headers": {"Cache-Control": "public, max-age=31536000, immutable"}, "continue": True}]
routes += [{"src": regex(r["pattern"]), "status": r["status"], "headers": {"Location": r["redirect"]}} for r in rotas if "redirect" in r]
# A page asked with a trailing slash goes to the address without it: there the prerendered page and
# the app in the browser disagree about the route, and the first keystroke replaced the whole screen
# (the field lost its text and its focus).
routes += [{"src": "^/((?!api/).+)/$", "status": 308, "headers": {"Location": "/$1"}}]
routes += [{"src": "^/api/(.*)$", "dest": f"{backend}/api/$1"}, {"handle": "filesystem"}]
routes += [{"src": regex(r["pattern"]), "dest": "/" + r["document"]} for r in rotas if "redirect" not in r]
routes += [{"handle": "error"}, {"status": 404, "src": "^(?!/api).*$", "dest": "/404.html"}]

saida = raiz / ".vercel" / "output"
shutil.rmtree(saida, ignore_errors=True)
shutil.copytree(site, saida / "static")
(saida / "config.json").write_text(json.dumps({"version": 3, "routes": routes}, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"site: {len(list(site.rglob('*.html')))} páginas, {len(hashes)} scripts na CSP, .vercel/output pronto")
