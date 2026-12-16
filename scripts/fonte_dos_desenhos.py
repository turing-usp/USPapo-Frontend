#!/usr/bin/env python3
"""Writes assets/fonts/Desenhos.ttf: every icon (stroked at 1.8 on the 24 grid, round caps and joins)
and every frame of the animated mark (filled) as a glyph, for Android.

Android's SVG takes only literal paths, so a drawing there is chosen by a conditional; each use of
Icone or MarcaAnimada spelled out every icon or frame, and the app's static plan outgrew the
engine's node budget. A glyph is one text node. Glyph order is the order of ui/graficos.contract:
icons from U+E000 ("kebab" first), mark frames from U+E400. scripts/desenhos.py reads the same
order to write the Android lookups. Needs skia-pathops and fontTools:

    python3 -m venv /tmp/fv && /tmp/fv/bin/pip install skia-pathops fonttools
    /tmp/fv/bin/python scripts/fonte_dos_desenhos.py
"""
import pathlib
import re

import pathops
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path

RAIZ = pathlib.Path(__file__).resolve().parent.parent
GRAFICOS = RAIZ / "ui" / "graficos.contract"
SAIDA = RAIZ / "assets" / "fonts" / "Desenhos.ttf"
UPM = 1024
ICONE0 = 0xE000
QUADRO0 = 0xE400


def funcao(texto: str, nome: str) -> str:
    m = re.search(rf"^fn {nome}\b.*$", texto, re.M)
    if not m:
        raise SystemExit(f"{nome} não está em {GRAFICOS}")
    return m.group(0)


def literais(linha: str) -> list[str]:
    return re.findall(r'"([^"\\]*)"', linha.split("=", 1)[1])


def desenhos(g: str) -> tuple[list[tuple[str, list[str]]], list[str], str]:
    icones = [(n, re.findall(r'"([^"]*)"', ds)) for n, ds in re.findall(r'CaminhosDeIcone\(nome="([^"]+)", ds=\[([^\]]*)\]\)', g)]
    quadros: list[str] = [literais(funcao(g, "marcaD"))[0]]
    for nome in ("quadrosEntrada", "quadrosLaco", "quadrosRepousoAndamento", "quadrosRepousoAbertura", "quadrosColapso"):
        for d in literais(funcao(g, nome)):
            if d.startswith("M") and d not in quadros:
                quadros.append(d)
    return icones, quadros, literais(funcao(g, "quadroCaixa"))[0]


def caminho(ds: list[str]) -> pathops.Path:
    p = pathops.Path()
    for d in ds:
        parse_path(d, p.getPen())
    return p


def glifo(p: pathops.Path, x0: float, y0: float, escala: float):
    # SVG's y grows down, a font's up: flip into [0, UPM].
    pen = TTGlyphPen(None)
    p.draw(Cu2QuPen(TransformPen(pen, (escala, 0, 0, -escala, -x0 * escala, UPM + y0 * escala)), max_err=1.0, reverse_direction=True))
    return pen.glyph()


def main() -> None:
    g = GRAFICOS.read_text(encoding="utf-8")
    icones, quadros, caixa = desenhos(g)
    nomes = [".notdef"]
    glifos = {".notdef": TTGlyphPen(None).glyph()}
    metricas = {".notdef": (UPM, 0)}
    cmap = {}
    escala = UPM / 24

    kebab = pathops.Path()
    for cy in (5.5, 12, 18.5):
        parse_path(f"M{12 - 1.7} {cy}a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0Z", kebab.getPen())
    for i, (nome, p) in enumerate([("kebab", kebab)] + [(n, caminho(ds)) for n, ds in icones]):
        if nome != "kebab":
            p.stroke(1.8, pathops.LineCap.ROUND_CAP, pathops.LineJoin.ROUND_JOIN, 4)
            p.convertConicsToQuads()
        p.simplify()
        gn = f"i{i}"
        nomes.append(gn)
        glifos[gn] = glifo(p, 0, 0, escala)
        metricas[gn] = (UPM, 0)
        cmap[ICONE0 + i] = gn

    x0, y0, w, h = (float(v) for v in caixa.split())
    k = UPM / h
    for i, d in enumerate(quadros):
        p = caminho([d])
        p.simplify()
        gn = f"q{i}"
        nomes.append(gn)
        glifos[gn] = glifo(p, x0, y0, k)
        metricas[gn] = (round(w * k), 0)
        cmap[QUADRO0 + i] = gn

    fb = FontBuilder(UPM, isTTF=True)
    fb.setupGlyphOrder(nomes)
    fb.setupCharacterMap(cmap)
    fb.setupGlyf(glifos)
    # A glyph's left side bearing must be its ink's xMin: Android places the ink at the bearing, so
    # a bearing of 0 slid every drawing left by its own margin (icons off center, frames jittering).
    tabela = fb.font["glyf"]
    for gn, (avanco, _) in list(metricas.items()):
        g = tabela[gn]
        g.recalcBounds(tabela)
        metricas[gn] = (avanco, getattr(g, "xMin", 0) if g.numberOfContours else 0)
    fb.setupHorizontalMetrics(metricas)
    fb.setupHorizontalHeader(ascent=UPM, descent=0)
    fb.setupNameTable({"familyName": "Desenhos", "styleName": "Regular"})
    fb.setupOS2(sTypoAscender=UPM, sTypoDescender=0, sTypoLineGap=0, usWinAscent=UPM, usWinDescent=0, version=4, fsSelection=0x80)
    fb.setupPost()
    fb.save(SAIDA)
    print(f"{SAIDA.relative_to(RAIZ)}: {len(icones) + 1} ícones, {len(quadros)} quadros")


if __name__ == "__main__":
    main()
