#!/usr/bin/env python3
"""Schlüsselanhänger für den 3D-Druck: grüne Grundplatte mit Öse, goldenes Logo erhaben darauf.

Nachbau von web/public/logo.svg als Geometrie (Ringe, Schrift auf Kreisbögen, Stern, fünf Felder).
Ausgabe in 3d/:
  schluesselanhaenger-basis.stl  – Grundplatte (grün)
  schluesselanhaenger-logo.stl   – Logo (gold), liegt passgenau auf der Platte
  schluesselanhaenger.3mf        – beides als ein Objekt mit zwei Teilen und Farben
  schluesselanhaenger.png        – Vorschau von oben

Benötigt: pip install trimesh shapely svgpathtools fonttools mapbox_earcut matplotlib
Aufruf:   python3 scripts/schluesselanhaenger.py [kranz|vier]   (Sterne um den Würfel-Fünfer)
"""
import math
import sys
import zipfile
from pathlib import Path

import numpy as np
import trimesh
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union
from svgpathtools import parse_path

ZIEL = Path(__file__).resolve().parent.parent / '3d'
SCHRIFT = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf'  # Arial-Maße wie der Fallback im Logo

S = 0.42          # mm je Logo-Einheit (Logo 120 × 120) → Plakette ca. 51 mm
RADIUS = 25.5     # Grundplatte in mm
DICKE = 3.2       # Grundplatte (16 Schichten à 0,2 mm)
LOGO_HOEHE = 0.8  # Logo erhaben (4 Schichten)
OESE_Y, OESE_R, LOCH_R = 29.0, 6.0, 2.75  # Öse über dem Rand, Loch für den Schlüsselring
MIN_LINIE = 1.5   # Logo-Einheiten ≈ 0,63 mm: dünnere Linien druckt eine 0,4-mm-Düse nicht sauber


def logo(x, y):
    """SVG-Koordinaten (y nach unten, Mitte 60/60) → Logo-Einheiten mit Ursprung in der Mitte, y nach oben."""
    return x - 60, 60 - y


# ---------- Schrift entlang eines Kreisbogens ----------
class Flachstift(BasePen):
    """Glyphenumrisse als Polygone, Kurven in kurze Strecken zerlegt."""

    def __init__(self, glyphen):
        super().__init__(glyphen)
        self.konturen, self.akt = [], []

    def _moveTo(self, p): self.akt = [p]
    def _lineTo(self, p): self.akt.append(p)

    def _curveToOne(self, p1, p2, p3):
        p0 = self.akt[-1]
        for t in np.linspace(0, 1, 9)[1:]:
            u = 1 - t
            self.akt.append(tuple(u**3 * np.array(p0) + 3 * u * u * t * np.array(p1) + 3 * u * t * t * np.array(p2) + t**3 * np.array(p3)))

    def _qCurveToOne(self, p1, p2):
        p0 = self.akt[-1]
        for t in np.linspace(0, 1, 7)[1:]:
            u = 1 - t
            self.akt.append(tuple(u * u * np.array(p0) + 2 * u * t * np.array(p1) + t * t * np.array(p2)))

    def _closePath(self):
        if len(self.akt) > 2: self.konturen.append(self.akt)
        self.akt = []

    _endPath = _closePath


FONT = TTFont(SCHRIFT)
GLYPHEN = FONT.getGlyphSet()
CMAP = FONT.getBestCmap()
EM = FONT['head'].unitsPerEm


def glyphe(zeichen, groesse):
    """(Fläche in Schrift-Einheiten skaliert auf groesse, Vorschub)"""
    name = CMAP[ord(zeichen)]
    stift = Flachstift(GLYPHEN)
    GLYPHEN[name].draw(stift)
    k = groesse / EM
    flaeche = Polygon()
    for kontur in stift.konturen:  # gerade-ungerade: Innenkonturen (z. B. im A) werden zu Löchern
        flaeche = flaeche.symmetric_difference(Polygon([(x * k, y * k) for x, y in kontur]).buffer(0))
    return flaeche, GLYPHEN[name].width * k


def bogentext(text, r, oben, groesse=8.4, sperrung=1.1):
    """Wie <textPath startOffset=50% text-anchor=middle>: oben über den Scheitel, unten durch den Tiefpunkt."""
    teile = [glyphe(z, groesse) for z in text]
    gesamt = sum(v + sperrung for _, v in teile)
    pos, formen = math.pi * r / 2 - gesamt / 2, []
    for flaeche, vorschub in teile:
        mitte = pos + vorschub / 2
        if oben:   # von links (π) im Uhrzeigersinn über den Scheitel, Schrift zeigt nach außen
            th = math.pi - mitte / r
            t, n = (math.sin(th), -math.cos(th)), (math.cos(th), math.sin(th))
        else:      # von links gegen den Uhrzeigersinn durch den Tiefpunkt, Schrift zeigt zur Mitte
            th = math.pi + mitte / r
            t, n = (-math.sin(th), math.cos(th)), (-math.cos(th), -math.sin(th))
        cx, cy = r * math.cos(th), r * math.sin(th)
        if not flaeche.is_empty:
            # lokales x (um die Vorschubmitte) entlang der Tangente, lokales y nach n
            m = [t[0], n[0], t[1], n[1], cx - t[0] * vorschub / 2, cy - t[1] * vorschub / 2]
            formen.append(affinity.affine_transform(flaeche, m))
        pos += vorschub + sperrung
    return unary_union(formen)


# ---------- Logo als Fläche (Logo-Einheiten) ----------
def ring(r, breite):
    breite = max(breite, MIN_LINIE)
    return Point(0, 0).buffer(r + breite / 2, 256).difference(Point(0, 0).buffer(r - breite / 2, 256))


def svg_pfad(d):
    pts = [logo(p.real, p.imag) for p in (parse_path(d).point(t) for t in np.linspace(0, 1, 200))]
    return Polygon(pts).buffer(0)


def feld(x, y, b=10, r=2.4):
    (x0, y1), (x1, y0) = logo(x, y), logo(x + b, y + b)
    return box(x0 + r, y0 + r, x1 - r, y1 - r).buffer(r, 32)


def raute(x):
    return Polygon([logo(x, 60), logo(x + 1.6, 58.4), logo(x + 3.2, 60), logo(x + 1.6, 61.6)])


# Mitte: Würfel-Fünfer genau im Zentrum, Sterne drumherum.
# VARIANTE 'vier'  = vier Sterne oben, rechts, unten, links
#          'kranz' = Kranz aus vielen kleinen Sternen
VARIANTE = sys.argv[1] if len(sys.argv) > 1 else 'kranz'
WUERFEL = 1.25  # Felder 10 → 12,5 Einheiten (≈ 5,3 mm), Raster wie im Logo


def stern(cx, cy, r, innen=0.45, drehung=90):
    pkt = []
    for i in range(10):
        w = math.radians(drehung + i * 36)
        rr = r if i % 2 == 0 else r * innen
        pkt.append((cx + rr * math.cos(w), cy + rr * math.sin(w)))
    return Polygon(pkt)


felder = unary_union([feld(44, 48), feld(66, 48), feld(55, 59), feld(44, 70), feld(66, 70)])
felder = affinity.scale(affinity.translate(felder, 0, -logo(0, 64)[1]), WUERFEL, WUERFEL, origin=(0, 0))  # Mitte des Fünfers (60/64) → 0/0
if VARIANTE == 'vier':
    sterne = [stern(29.5 * math.cos(w), 29.5 * math.sin(w), 7) for w in (math.pi / 2, 0, -math.pi / 2, math.pi)]
elif VARIANTE == 'kranz':
    anzahl = 14
    sterne = [stern(34 * math.cos(w), 34 * math.sin(w), 3.4, drehung=math.degrees(w)) for w in (math.pi / 2 + 2 * math.pi * i / anzahl for i in range(anzahl))]
else:
    raise SystemExit(f'Unbekannte Variante {VARIANTE!r}: vier oder kranz')
mitte = unary_union([felder, *sterne])
abstand = (40.5 - max(MIN_LINIE, 1.2) / 2) - mitte.hausdorff_distance(Point(0, 0))
assert abstand * S >= 0.8, f'Mitte zu nah am inneren Ring: {abstand * S:.2f} mm'
assert all(felder.distance(x) * S >= 0.8 for x in sterne), 'Sterne zu nah am Würfel'

logo_flaeche = unary_union([
    ring(55, 2.4), ring(40.5, 1.2),
    bogentext('DIE PERFEKTE WOCHE', 44.6, oben=True).buffer(0.12),   # etwas kräftiger für die Düse
    bogentext('PRÄSENZREGISTER', 50.4, oben=False).buffer(0.12),
    raute(12.5), raute(104.3),
    mitte,
])
logo_mm = affinity.scale(logo_flaeche, S, S, origin=(0, 0))

# ---------- Grundplatte mit Öse ----------
platte = unary_union([Point(0, 0).buffer(RADIUS, 256), Point(0, OESE_Y).buffer(OESE_R, 128)])
platte = platte.buffer(-2, 64).buffer(4, 64).buffer(-2, 64)  # Übergang zur Öse ausrunden
platte = platte.difference(Point(0, OESE_Y).buffer(LOCH_R, 128))
assert logo_mm.within(platte), 'Logo ragt über die Platte'


def koerper(flaeche, z0, h):
    teile = getattr(flaeche, 'geoms', [flaeche])
    netze = [trimesh.creation.extrude_polygon(p, h) for p in teile]
    netz = trimesh.util.concatenate(netze)
    netz.apply_translation([0, 0, z0])
    return netz


basis = koerper(platte, 0, DICKE)
gold = koerper(logo_mm, DICKE, LOGO_HOEHE)


def schreibe_3mf(pfad, teile):
    """Ein Objekt aus mehreren Teilen (Komponenten) mit Farben – PrusaSlicer, Bambu Studio, OrcaSlicer."""
    farben = ''.join(f'<base name="{n}" displaycolor="{f}"/>' for n, f, _ in teile)
    objekte, komponenten = [], []
    for i, (name, _, netz) in enumerate(teile):
        v = ''.join(f'<vertex x="{x:.4f}" y="{y:.4f}" z="{z:.4f}"/>' for x, y, z in netz.vertices)
        t = ''.join(f'<triangle v1="{a}" v2="{b}" v3="{c}"/>' for a, b, c in netz.faces)
        objekte.append(f'<object id="{i + 2}" name="{name}" type="model" pid="1" pindex="{i}"><mesh><vertices>{v}</vertices><triangles>{t}</triangles></mesh></object>')
        komponenten.append(f'<component objectid="{i + 2}"/>')
    n = len(teile) + 2
    modell = ('<?xml version="1.0" encoding="UTF-8"?>'
              '<model unit="millimeter" xml:lang="de-DE" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">'
              f'<resources><basematerials id="1">{farben}</basematerials>{"".join(objekte)}'
              f'<object id="{n}" name="Schlüsselanhänger" type="model"><components>{"".join(komponenten)}</components></object>'
              f'</resources><build><item objectid="{n}"/></build></model>')
    with zipfile.ZipFile(pfad, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>')
        z.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>')
        z.writestr('3D/3dmodel.model', modell)


def vorschau(pfad):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(figsize=(6, 7), dpi=150)

    from matplotlib.patches import PathPatch
    from matplotlib.path import Path as MPfad

    def male(g, farbe):  # Löcher als Teil des Pfads, damit darunterliegende Teile sichtbar bleiben
        for p in getattr(g, 'geoms', [g]):
            ringe = [np.asarray(p.exterior.coords)] + [np.asarray(r.coords) for r in p.interiors]
            codes = np.concatenate([[MPfad.MOVETO] + [MPfad.LINETO] * (len(r) - 2) + [MPfad.CLOSEPOLY] for r in ringe])
            ax.add_patch(PathPatch(MPfad(np.concatenate(ringe), codes), facecolor=farbe, lw=0))

    male(platte, '#1f7a3f')
    male(logo_mm, '#d9a630')
    ax.set_xlim(-28, 28); ax.set_ylim(-28, 37); ax.set_aspect('equal'); ax.axis('off')
    fig.savefig(pfad, bbox_inches='tight', facecolor='white')


ZIEL.mkdir(exist_ok=True)
basis.export(ZIEL / 'schluesselanhaenger-basis.stl')
gold.export(ZIEL / 'schluesselanhaenger-logo.stl')
schreibe_3mf(ZIEL / 'schluesselanhaenger.3mf', [('Grundplatte (grün)', '#1F7A3FFF', basis), ('Logo (gold)', '#D9A630FF', gold)])
vorschau(ZIEL / 'schluesselanhaenger.png')

b = basis.bounds
print(f'Größe: {b[1][0] - b[0][0]:.1f} × {b[1][1] - b[0][1]:.1f} × {DICKE + LOGO_HOEHE:.1f} mm')
print(f'Basis dicht: {basis.is_watertight}, Logo dicht: {gold.is_watertight}, Logo-Teile: {len(getattr(logo_mm, "geoms", [logo_mm]))}')
print(f'Abstand Mitte → innerer Ring: {abstand * S:.2f} mm')
print(f'Farbwechsel bei {DICKE:.1f} mm (für Drucker ohne Mehrfarb-Einheit)')
