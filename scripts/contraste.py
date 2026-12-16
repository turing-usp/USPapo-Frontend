#!/usr/bin/env python3
"""Contrast of the app's color pairs (WCAG 2), read from app.forma in both themes.

    python3 scripts/contraste.py          # the table; exit 1 if a pair is below its minimum

Text needs 4.5:1; an icon, a chart mark or a control's edge needs 3:1. A translucent token is
composited over the background it sits on; `tinta(cor, a)` is the widgets' tint (nucleo/widgets.ts
`tinta`): `cor` at opacity `a` over the page.
"""

import re
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
TEXTO, GRAFICO = 4.5, 3.0

# (foreground, background, minimum, where). A background may be "tinta:<token>:<alpha>".
PARES = [
    # Screens: text on every surface it is written on.
    *[(f, b, TEXTO, "texto") for f in ("texto", "apoio") for b in ("folha", "peca", "trilho", "campo", "janela")],
    ("destaque", "folha", TEXTO, "link, estado"),
    ("destaque", "peca", TEXTO, "estado numa linha"),
    ("sobre-marca", "marca", TEXTO, "ação principal"),
    ("sobre-aviso", "aviso", TEXTO, "patrocínio, contador do Mural"),
    ("texto", "destaque.fraco", TEXTO, "dia com evento"),
    ("texto", "etiqueta", TEXTO, "rótulo sobre o mapa"),
    ("apoio", "etiqueta", TEXTO, "crédito do mapa"),
    ("texto", "toque.forte", TEXTO, "linha pressionada"),
    # Widgets: the four groups (nucleo/widgets.ts `matiz`), solid with their own text or tinted.
    ("sobre-marca", "marca", TEXTO, "grupo laranja cheio"),
    ("branco", "azul", TEXTO, "grupo azul cheio"),
    ("texto", "tinta:marca:0.22", TEXTO, "grupo laranja tingido"),
    ("texto", "tinta:azul:0.22", TEXTO, "grupo azul tingido"),
    ("apoio", "peca", TEXTO, "rótulo mono numa caixa"),
    # Marks that are not text: icons, the route, the bars, the pins.
    ("destaque", "folha", GRAFICO, "ícone ativo, trajeto"),
    ("sobre-marca", "marca", GRAFICO, "ícone no ônibus da régua, na pílula escolhida"),
    ("azul", "folha", GRAFICO, "grupo azul (borda, trilha)"),
    ("destaque", "mapa", GRAFICO, "pino, trajeto no mapa"),
    ("apoio", "trilho", GRAFICO, "ponto da régua"),
]

# Shown, never failing: the brand orange on the light page (2.6:1). The light theme's accent is blue;
# orange there is a fill that carries graphite content (the pair above) or the second widget group,
# which its corner and sigla also tell apart (docs/interface.md, "Cor nunca fala sozinha").
INFORMATIVOS = [
    ("marca", "folha", GRAFICO, "laranja da marca na folha clara: nunca o único sinal"),
]


def _cor(texto: str) -> tuple[float, float, float, float]:
    texto = texto.strip()
    if texto.startswith("#"):
        h = texto[1:]
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 1.0
    achado = re.fullmatch(r"rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*(?:[/,]\s*([\d.]+%?))?\s*\)", texto)
    if not achado:
        raise ValueError(f"cor que o script não lê: {texto}")
    r, g, b, a = achado.groups()
    alfa = 1.0 if a is None else (float(a[:-1]) / 100 if a.endswith("%") else float(a))
    return float(r), float(g), float(b), alfa


def tokens() -> dict[str, dict[str, tuple]]:
    """{'claro': {nome: rgba}, 'escuro': {...}} from app.forma's theme block."""
    temas: dict[str, dict[str, tuple]] = {"claro": {}, "escuro": {}}
    for linha in (RAIZ / "app.forma").read_text(encoding="utf-8").splitlines():
        linha = linha.split("//")[0].strip()
        achado = re.fullmatch(r"([a-z][\w.-]*)\s*=\s*(.+?)(?:\s+scheme=\w+)?", linha)
        if not achado:
            continue
        nome, valor = achado.groups()
        par = re.fullmatch(r"light-dark\((.+)\)", valor)
        if par:
            # Split at the comma between the two colors (a color may hold commas of its own).
            dentro, nivel = par.group(1), 0
            for i, c in enumerate(dentro):
                nivel += c == "("
                nivel -= c == ")"
                if c == "," and nivel == 0:
                    claro, escuro = dentro[:i], dentro[i + 1:]
                    break
            else:
                raise ValueError(f"light-dark sem duas cores: {linha}")
        else:
            claro = escuro = valor
        try:
            temas["claro"][nome], temas["escuro"][nome] = _cor(claro), _cor(escuro)
        except ValueError:
            continue  # not a color (a length, a font)
    return temas


def _sobre(frente: tuple, fundo: tuple) -> tuple:
    a = frente[3]
    return tuple(frente[i] * a + fundo[i] * (1 - a) for i in range(3)) + (1.0,)


def _luminancia(cor: tuple) -> float:
    def canal(v: float) -> float:
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (canal(v) for v in cor[:3])
    return 0.2126 * r + 0.7152 * g + 0.0722 * b


def contraste(a: tuple, b: tuple) -> float:
    la, lb = sorted((_luminancia(a), _luminancia(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def _resolver(nome: str, tema: dict) -> tuple:
    """A background, opaque: a token over the page, or a widget tint."""
    if nome.startswith("tinta:"):
        _, cor, alfa = nome.split(":")
        r, g, b, _ = tema[cor]
        return _sobre((r, g, b, float(alfa)), tema["folha"])
    return _sobre(tema[nome], tema["folha"])


def main() -> int:
    temas = tokens()
    falhas = 0
    print(f"{'frente':<12} {'fundo':<18} {'claro':>6} {'escuro':>7}  mín  uso")
    for frente, fundo, minimo, uso in PARES + INFORMATIVOS:
        informativo = (frente, fundo, minimo, uso) in INFORMATIVOS
        valores = []
        for tema in temas.values():
            base = _resolver(fundo, tema)
            valores.append(contraste(_sobre(tema[frente], base), base))
        ruim = [v < minimo for v in valores]
        falhas += any(ruim) and not informativo
        marca = ("  (informativo)" if informativo else "  << abaixo") if any(ruim) else ""
        print(f"{frente:<12} {fundo:<18} {valores[0]:>6.2f} {valores[1]:>7.2f}  {minimo:<4} {uso}{marca}")
    print(f"\n{len(PARES)} pares, {falhas} abaixo do mínimo")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
