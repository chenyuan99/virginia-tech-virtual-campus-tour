"""Generate the South Campus portion of the walk."""

import sys, os, json, struct, gzip, random, math
from pathlib import Path
from math import sin, cos, pi, hypot
from functools import lru_cache
import numpy as np
from shapely import (
    Polygon,
    Point,
    LineString,
    box,
    constrained_delaunay_triangles,
    union_all,
)
from season_shadows import save_shadows
from PIL import Image, ImageDraw, ImageFilter
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen
from southdata import ws
from branches import crown
from snow import exposure

base = Path("north")
out = Path("combined")
random.seed(1872)
walls = json.loads((base / "walls.json").read_text())
ground = []
mesh = []
bulbs = []
pools = []
blocks = []
mar = "821c40"
org = "ed6529"
cream = "fff2d0"
dark = "34263b"
ink = "272433"
stone = "b2a295"
trim = "e6d3b3"
glass = "4c697e"
slate = "535464"
brass = "f9b541"
white = "fffef5"


def zone(x=0, y=0, a=0):
    global ox, oy, c, s
    ox, oy, c, s = x, y, cos(a), sin(a)


zone()


def xy(x, y):
    return ox + x * c + y * s, oy + y * c - x * s


def pt(x, y, z):
    return (*xy(x, y), z)


@lru_cache(None)
def rgb(col, k):
    return tuple(
        max(0, min(255, round(int(col[i : i + 2], 16) * k))) for i in (0, 2, 4)
    )


def face(pts, col, e=0, k=1, g=False, season=0):
    v = [pt(*p) for p in pts]
    if g and col == "91a450":
        season = 3
    surface = (
        2
        if col == slate and min(p[2] for p in v) > 4 and not e
        else 3
        if col == "604138"
        else 0
    )
    tag = (season, round(k * 192) if season >= 10 else 0, surface)
    for j in range(2, len(v)):
        (ground if g else mesh).append(((v[0], v[j - 1], v[j]), rgb(col, k), e, tag))


def slab(x, y, z, w, d, col, e=0, g=False):
    a, b = x - w / 2, x + w / 2
    u, v = y - d / 2, y + d / 2
    face([(a, u, z), (b, u, z), (b, v, z), (a, v, z)], col, e, g=g)


def wall(poly):
    q = Polygon([xy(x, y) for x, y in poly]).buffer(0.24, join_style="mitre")
    for m in getattr(q, "geoms", [q]):
        walls["polys"].append(
            [[round(x, 2), round(y, 2)] for x, y in m.exterior.coords]
        )
        blocks.append(m)


def cube(x, y, z, w, d, h, col, e=0, solid=False):
    a, b = x - w / 2, x + w / 2
    u, v = y - d / 2, y + d / 2
    ring = [(a, u), (b, u), (b, v), (a, v)]
    if solid:
        wall(ring)
    for i in range(4):
        l, r = ring[i], ring[(i + 1) % 4]
        face(
            [(*l, z), (*r, z), (*r, z + h), (*l, z + h)],
            col,
            e,
            [0.86, 0.73, 1, 0.91][i],
        )
    slab(x, y, z + h, w, d, col, e)
    if z > 1:
        face([(a, u, z), (b, u, z), (b, v, z), (a, v, z)], col, e, 0.57)


def disc(x, y, z, r, col, e=0, g=False, n=24):
    face(
        [
            (x + cos(i * pi * 2 / n) * r, y + sin(i * pi * 2 / n) * r, z)
            for i in range(n)
        ],
        col,
        e,
        g=g,
    )


def strip(x, y, a, b, w, col, e=0):
    t = hypot(a - x, b - y)
    u = (b - y) / t * w * 0.5
    v = (x - a) / t * w * 0.5
    face(
        [
            (x - u, y - v, 0.125),
            (x + u, y + v, 0.125),
            (a + u, b + v, 0.125),
            (a - u, b - v, 0.125),
        ],
        col,
        e,
        g=True,
    )


def flat(x, y, w, d, col, e=0):
    slab(x, y, 0.125, w, d, col, e, True)


def line(a, b, w, col, e=0):
    # square-profile structural beam
    x, y, z = a
    X, Y, Z = b
    for dx, dy in [(w * 0.5, 0), (0, w * 0.5)]:
        face(
            [
                (x - dx, y - dy, z),
                (x + dx, y + dy, z),
                (X + dx, Y + dy, Z),
                (X - dx, Y - dy, Z),
            ],
            col,
            e,
        )


def triangulate(poly):
    for t in constrained_delaunay_triangles(poly).geoms:
        yield list(t.exterior.coords)[:3]


class Outline(BasePen):
    def __init__(self):
        super().__init__(None)
        self.contours = []

    def _moveTo(self, p):
        self.cur = [p]

    def _lineTo(self, p):
        self.cur.append(p)

    def _qCurveToOne(self, b, d):
        a = self.cur[-1]
        for t in (0.33, 0.67, 1):
            self.cur.append(
                tuple(
                    (1 - t) ** 2 * u + 2 * t * (1 - t) * v + t * t * w
                    for u, v, w in zip(a, b, d)
                )
            )

    def _closePath(self):
        self.contours.append(self.cur)


font = TTFont(os.environ.get("NOTO_FONT", "/usr/share/fonts/noto/NotoSans-Black.ttf"))
glyphs = font.getGlyphSet()


@lru_cache(None)
def letter(ch):
    glyph = glyphs[font.getBestCmap()[ord(ch)]]
    pen = Outline()
    glyph.draw(pen)
    p = Polygon()
    for path in pen.contours:
        p = p.symmetric_difference(Polygon(path).buffer(0))
    return glyph.width + 42, list(triangulate(p.simplify(5)))


def text(name, x, y, z, w, h, col=cream, e=141, rev=False, turf=False):
    total = sum(letter(ch)[0] for ch in name)
    a = -total / 2
    for ch in name:
        width, tri = letter(ch)
        for points in tri:

            def place(u, v):
                dx = (a + u) * w / total
                dz = v * h / 714
                f = -1 if rev else 1
                return (x + dx * f, y + dz * f, z) if turf else (x + dx * f, y, z + dz)

            face([place(u, v) for u, v in points], col, e, g=turf)
        a += width


def pool(x, y, r, k=1):
    pools.append((*xy(x, y), r, k))


def light(x, y):
    cube(x, y, 0.1, 0.48, 0.48, 0.68, ink)
    cube(x, y, 0.78, 0.17, 0.17, 4.65, ink)
    cube(x, y, 5.38, 0.57, 0.57, 0.84, cream, 255)
    cube(x, y, 6.22, 0.75, 0.75, 0.16, dark)
    cube(x, y, 6.38, 0.31, 0.31, 0.19, brass)
    bulbs.append(pt(x, y, 5.82))
    pool(x, y, 11)
    walls["trunks"].append([*xy(x, y), 0.42])


def flood(x, y, h, rev=False):
    cube(x, y, 0.1, 0.56, 0.56, h, slate)
    cube(x, y, h, 6, 0.55, 2.8, ink)
    for i in range(7):
        for j in range(3):
            cube(
                x + (i - 3) * 0.82, y, h + 0.14 + 0.86 * j, 0.66, 0.64, 0.67, white, 255
            )
    bulbs.append(pt(x, y, h + 1.35))
    pool(x, y, 39, 0.6)


def banner(x, y, rev=False):
    cube(x, y, 0.1, 0.11, 0.11, 9, slate)
    cube(x, y, 9, 0.22, 0.22, 0.22, brass)
    for i in range(6):
        u = x + i * 0.6
        v = y + sin(i * 1.7) * 0.32
        V = y + sin((i + 1) * 1.7) * 0.32
        face(
            [(u, v, 6.6), (u, v, 8.9), (u + 0.6, V, 8.9), (u + 0.6, V, 6.6)],
            mar if rev else org,
            0,
            1 - 0.07 * (i % 3),
        )
        face([(u, v, 6.8), (u, v, 7.05), (u + 0.6, V, 7.05), (u + 0.6, V, 6.8)], cream)


def doors(x, y, n, h=3.3, z=0.15):
    for j in range(n):
        a = x + (j - (n - 1) * 0.5) * 2.35
        cube(a, y, z, 2.34, 0.22, h, ink)
        for side in [-1, 1]:
            cube(a + side * 0.56, y + 0.13, z + 0.31, 0.99, 0.07, h - 0.54, glass, 214)
            cube(a + side * 0.15, y + 0.23, z + 1, 0.07, 0.1, 0.66, brass)


def seats(x, y, width, rows, sections, rise, step, e=132):
    # stands face local -Y, with concrete stair aisles and orange section bands
    for i in range(rows):
        z = 1.55 + i * rise
        v = y + i * step
        slab(x, v, z, width, step, stone, e)
        face(
            [
                (x - width / 2, v - step / 2, z - rise),
                (x + width / 2, v - step / 2, z - rise),
                (x + width / 2, v - step / 2, z),
                (x - width / 2, v - step / 2, z),
            ],
            trim,
            e,
        )
        for j in range(sections):
            a = x - width / 2 + j * width / sections + 0.75
            b = a + width / sections - 1.5
            col = (
                org
                if i % 16 in (6, 7)
                else ["892042", "a3314b", "6f1534", "912545"][
                    (j + random.randrange(2)) % 4
                ]
            )
            face(
                [
                    (a, v - 0.27, z + 0.02),
                    (b, v - 0.27, z + 0.02),
                    (b, v + 0.22, z + 0.52),
                    (a, v + 0.22, z + 0.52),
                ],
                col,
                e,
            )
            if i % 10 == 0 and i > 0:
                for u in [a, b]:
                    cube(u, v, z, 0.09, 0.09, 1.02, cream, e)
                cube((a + b) / 2, v, z + 1, b - a, 0.08, 0.09, trim, e)
    d = rows * step
    h = 1.55 + rows * rise
    cube(x, y - 0.5, 0, width, 0.5, 1.5, mar, e)
    cube(x, y + d - 0.3, 0, width, 0.65, h, stone, 60)
    cube(x, y + d - 0.6, h - 0.8, width, 0.8, 1.22, mar, e)
    for u in np.linspace(x - width / 2, x + width / 2, sections + 1):
        cube(u, y + d, 0.1, 1.2, 1.7, h, trim)
        face(
            [(u, y - 0.5, 0.1), (u, y - 0.5, 1.55), (u, y + d, h), (u, y + d, 0.1)],
            stone,
            0,
            0.82,
        )
    wall(
        [
            (x - width / 2, y - 0.76),
            (x + width / 2, y - 0.76),
            (x + width / 2, y + d + 0.6),
            (x - width / 2, y + d + 0.6),
        ]
    )
    return h


# Paths, roads and campus buildings follow the same OpenStreetMap projection as the Drillfield.
area = box(-976, -1086, 315, -210.8)
flat(-340, -650, 1350, 878, "91a450")
flat(-670, 4, 698, 430, "91a450")
road = []
paths = []
fields = []
buildings = []
omit = {
    "26210236",
    "2422983",
    "126711097",
    "25705791",
    "33743512",
    "25705751",
    "1360466",
    "32954440",
}
for t, p, i in ws:
    if len(p) < 2 or i in omit:
        continue
    if "highway" in t and t["highway"] not in ["proposed", "construction"]:
        for g in getattr((seg := LineString(p).intersection(area)), "geoms", [seg]):
            if g.geom_type != "LineString" or g.length < 1:
                continue
            (
                paths
                if t["highway"]
                in [
                    "footway",
                    "pedestrian",
                    "cycleway",
                    "steps",
                    "path",
                    "track",
                    "bridleway",
                ]
                else road
            ).append(g)
    elif len(p) >= 4 and (
        "building" in t or t.get("leisure") == "pitch" or t.get("amenity") == "parking"
    ):
        poly = Polygon(p).buffer(0).intersection(area).simplify(0.65)
        if poly.area < 80 or poly.geom_type != "Polygon":
            continue
        x, y = poly.centroid.coords[0]
        if "building" in t:
            if (
                poly.area > 175
                and (x > -320 or y < -325)
                and y < -222
                and not (x < -746 and -811 < y < -610)
                and not (-405 < x < -190 and -985 < y < -763)
            ):
                buildings.append((t, poly))
        else:
            fields.append((t, poly))
for t, p in fields:
    col = (
        "847e7d"
        if "amenity" in t
        else "629970"
        if t.get("sport") != "tennis"
        else "519193"
    )
    for tri in triangulate(p):
        face([(*k, 0.125) for k in tri], col, g=True)
for lines, width, col in [
    (road, 9.6, "d8c5a1"),
    (road, 8.2, "79777a"),
    (paths, 3.2, "e3cba5"),
]:
    for g in lines:
        for a, b in zip(g.coords, list(g.coords)[1:]):
            if math.dist(a, b) > 0.01:
                strip(*a, *b, width, col)
# A pedestrian spine links the dining plaza, the north entrance to Cassell and the fields.
walks = [
    [
        (-182, -206),
        (-182, -261),
        (-166, -276),
        (-111, -276),
        (-111, -346),
        (-144, -358),
        (-144, -516),
        (-172, -530),
        (-230, -530),
        (-230, -645),
        (-198, -681),
        (-197, -773),
        (-224, -800),
    ],
    [
        (-230, -530),
        (-388, -530),
        (-620, -562),
        (-724, -581),
        (-759, -647),
        (-767, -684),
    ],
    [(-252, -817), (-198, -759), (-191, -680)],
    [(-319, -935), (-458, -937), (-604, -920), (-748, -836), (-814, -770)],
]
for path in walks:
    for a, b in zip(path, path[1:]):
        strip(*a, *b, 5, "e4c89d")
for t, poly in buildings:
    name = t.get("name", "")
    h = 14 if poly.area < 950 else random.choice([13, 16, 18, 20])
    if "Slusher" in name:
        h = 24
    if "Rector" in name:
        h = 15
    pp = list(poly.exterior.coords)
    wall(pp)
    for tri in triangulate(poly):
        face([(*p, h) for p in tri], slate)
    for a, b in zip(pp, pp[1:]):
        length = math.dist(a, b)
        if length < 0.01:
            continue
        dx, dy = (b[0] - a[0]) / length, (b[1] - a[1]) / length

        def panel(u, v, z, H, col, offset=0, e=0):
            def p(U, Z):
                return a[0] + dx * U - dy * offset, a[1] + dy * U + dx * offset, Z

            face([p(u, z), p(v, z), p(v, z + H), p(u, z + H)], col, e, 0.91 + 0.16 * dy)

        panel(0, length, 0, h, stone)
        panel(0, length, h - 0.86, 0.83, trim, 0.12)
        panel(0, length, 0.3, 1.1, slate, 0.1)
        for j in range(int(length / 4)):
            off = (length % 4) / 2 + j * 4
            for z in range(2, h - 2, 4):
                panel(
                    off + 1,
                    off + 3,
                    z,
                    2.4,
                    glass,
                    0.15,
                    random.choice([0, 0, 0, 0, 188, 217]),
                )
                panel(off + 0.8, off + 3.2, z - 0.18, 0.2, trim, 0.18)
# Dietrick Hall. The center stair opens directly into the upper dining room.
zone(-166, -293)
flat(0, 9, 95, 19, "d8b694")
flat(0, 19, 30, 24, "e3c49c")
for x in [-44, 44]:
    flat(x, 8, 2, 21, "a79582")
    for y in [2, 14]:
        light(x, y)
for x in [-28, 28]:
    cube(x, -22, 0, 32, 44, 12.9, stone, 55, True)
    for j in range(7):
        u = x + (j - 3) * 4.35
        for z, h in [(1, 3.35), (6.4, 4.72)]:
            cube(u, 0.12, z, 3.87, 0.28, h, glass, random.choice([189, 204, 221, 234]))
            cube(u, 0.32, z, 0.1, 0.12, h, slate)
            cube(u, 0.32, z + h * 0.7, 3.88, 0.15, 0.13, dark)
        cube(u + 2, 0.31, 0, 0.35, 0.75, 11.8, trim, 44)
    for j in range(2):
        cube(x, 1, 4.84 + j * 6.75, 32, 2.45, 0.65, trim, 72)
    cube(x, -22, 12.86, 33, 46, 0.63, slate)
    for j in range(3):
        u = x - 7 + j * 7
        cube(u, 8, 0.18, 5.8, 1.2, 0.54, stone, 0, True)
        cube(u, 8, 0.72, 6, 1.33, 0.15, "935634")
for x in [-11.7, 11.7]:
    cube(x, -7, 0, 1, 20, 12.4, trim, 50, True)
    cube(x, 3, 0, 1.45, 2, 12.4, stone, 72, True)
    cube(x * 0.66, 11, 0.15, 0.2, 0.2, 5.9, dark)
    light(x * 1.24, 12)
cube(0, -22, 0, 24, 44, 5.2, stone, 55)
for x in [-9.91, 9.91]:
    cube(x, 0, 0, 3.76, 1.28, 5.27, stone, 55, True)
cube(0, -34, 5.1, 24, 20, 7.1, stone, 50, True)
cube(0, -20, 12.18, 26, 50, 0.92, slate)
cube(0, 4.8, 9.48, 25.8, 0.8, 3.6, mar, 145)
text("D2", 0, 5.26, 9.92, 5.6, 2.74, cream, 255, True)
for x in [-7.3, 7.3]:
    cube(x, 5.28, 10.85, 7, 0.2, 0.22, org, 155)
    cube(x, 5.28, 11.35, 7, 0.2, 0.15, trim, 155)
text("DIETRICK HALL", 0, 4.45, 7.91, 13, 1, cream, 255, True)
cube(0, 4.22, 7.61, 25, 0.32, 1.88, slate, 128)
for i in range(26):
    y = 13.75 - 0.52 * i
    z = 0.17 + 5.03 * (i + 1) / 26
    cube(0, y, 0, 16, 0.53, z, trim, 117)
for x in [-8.1, 8.1]:
    for y in [1, 4, 7, 10, 13]:
        h = 5.2 - 0.36 * y
        cube(x, y, 0.1, 0.16, 0.16, h + 1, ink)
    line((x, 0, 6.24), (x, 14, 1.21), 0.23, ink)
    cube(x * 1.18, 1, 5.2, 2.8, 0.32, 4.2, glass, 202)
cube(0, -11.9, 5.13, 23.5, 24, 0.09, "bd895d", 140)
for x in [-7, 0, 7]:
    for y in [-5, -13, -20]:
        cube(x, y, 11, 0.09, 0.09, 1.2, brass)
        cube(x, y, 10.68, 1.8, 1.8, 0.39, cream, 255)
        bulbs.append(pt(x, y, 10.65))
for x in [-7, 7]:
    for y in [-4, -9, -14]:
        cube(x, y, 5.21, 0.27, 0.27, 0.8, dark)
        cube(x, y, 6, 3, 1.52, 0.14, "efb273", 148, True)
        for j in [-1, 1]:
            cube(x, y + j * 1.2, 5.23, 2.48, 0.65, 0.55, mar, 136)
            for a in [-0.75, 0.75]:
                disc(x + a, y + j * 0.38, 6.16, 0.27, cream, 144, n=10)
for j, name in enumerate(["MANGA", "GAUCHOS", "PAN ASIA"]):
    x = (j - 1) * 7.5
    cube(x, -21, 5.2, 7.45, 5, 1.15, mar, 132, True)
    cube(x, -21, 6.35, 7.5, 5, 0.2, trim, 153)
    cube(x, -20, 8, 7.41, 3, 1.52, [org, mar, "2b655e"][j], 146)
    text(name, x, -18.43, 8.39, 6.1, 0.72, cream, 255, True)
    for a in range(-2, 3):
        disc(x + a * 1.25, -19.27, 6.58, 0.51, slate, n=10)
        disc(
            x + a * 1.25,
            -19.27,
            6.61,
            0.41,
            random.choice([org, "6d9a45", brass, "a14626"]),
            140,
            n=10,
        )
for x in range(-40, 41, 8):
    pool(x, 4, 15, 0.74)
# Cassell Coliseum, a vaulted roof resting on repeated arched ribs.
zone(-172, -559)
flat(0, 11, 92, 30, "d7b99b")
cube(0, -43, 0.05, 70, 86, 18, stone, 48, True)
for j in range(12):
    a = -pi / 2 + j * pi / 12
    b = a + pi / 12

    def arc(t):
        return (38 * sin(t), 15 + 11 * cos(t))

    x, z = arc(a)
    u, v = arc(b)
    face(
        [(x, 3, z), (u, 3, v), (u, -89, v), (x, -89, z)], slate, 0, 0.97 + 0.16 * sin(a)
    )
    for y in [2, -87]:
        face([(x, y, 13), (x, y, z), (u, y, v), (u, y, 13)], glass, 188)
    for y in range(3, -91, -9):
        face(
            [(x, y, z - 0.86), (x, y, z + 0.46), (u, y, v + 0.46), (u, y, v - 0.86)],
            trim,
            72,
        )
        face(
            [
                (x, y, z + 0.46),
                (x, y - 1, z + 0.46),
                (u, y - 1, v + 0.46),
                (u, y, v + 0.46),
            ],
            trim,
        )
for y in range(3, -90, -9):
    for side in [-1, 1]:
        a = 38 * side
        b = 44 * side
        for dy in [0, -1.24]:
            face(
                [
                    (a - side, y + dy, 15),
                    (a + side, y + dy, 15),
                    (b + side, y + dy, 0),
                    (b - side, y + dy, 0),
                ],
                trim,
                65,
            )
        face(
            [
                (a + side, y, 15),
                (a + side, y - 1.24, 15),
                (b + side, y - 1.24, 0),
                (b + side, y, 0),
            ],
            stone,
            34,
        )
        cube(side * 35.2, y - 4, 5, 1, 7.8, 9, glass, 182)
for x in range(-33, 34, 3):
    cube(x, 2.28, 6.2, 2.86, 0.5, 9.1, glass, 191 if x % 2 else 210)
    cube(x, 2.72, 10.46, 3, 0.28, 0.17, slate)
    cube(x + 1.5, 2.56, 5, 0.16, 0.22, 12, trim, 56)
cube(0, 3, 0, 46, 6, 5.6, slate, 0, True)
doors(0, 6.16, 16, 4.6)
cube(0, 4, 5.32, 76, 12, 0.76, trim, 98)
cube(0, 9.61, 6, 59, 0.68, 3.64, mar, 145)
text("CASSELL COLISEUM", 0, 10, 6.67, 39, 2.24, cream, 255, True)
cube(0, 10, 5.97, 59, 0.1, 0.25, org, 146)
for side in [-1, 1]:
    for x in [24, 32]:
        cube(side * x, 6, 0, 3.12, 7, 14.4, stone, 72, True)
        cube(side * x, 9.65, 2, 2, 0.2, 11, mar, 146)
        text("VT", side * x, 9.83, 10, 1.8, 1.1, cream, 255, True)
    for x in [25, 32, 39]:
        banner(side * x, 14, x == 32)
    light(side * 14, 14)
    light(side * 36, 20)
for x in range(-30, 31, 10):
    pool(x, 8, 19, 0.93)


def suite(x, y, z, w, name):
    cube(x, y, z, w, 7, 6.5, stone, 91)
    for i in range(int(w / 3)):
        cube(
            x - w / 2 + 1.56 + 3 * i,
            y - 3.66,
            z + 0.65,
            2.8,
            0.35,
            3.04,
            glass,
            random.choice([170, 205, 222]),
        )
    cube(x, y - 3.74, z + 4, w, 0.45, 2.86, mar, 148)
    text(name, x, y - 4.05, z + 4.56, w * 0.77, 1.66, cream, 255)
    cube(x, y, z + 6.75, w + 2, 9, 0.5, trim, 100)


def board(y, z, w, title):
    for side in [-1, 1]:
        cube(side * w * 0.38, y, 0, 1, 1.5, z, slate)
    cube(0, y, z, w, 1, w * 0.5, ink, 151)
    cube(0, y - 0.63, z + 0.7, w - 1.32, 0.37, w * 0.5 - 1.4, mar, 154)
    for i in [-1, 1]:
        cube(i * w * 0.41, y - 0.9, z + w * 0.19, w * 0.035, 0.14, w * 0.2, org, 162)
    text("VT", 0, y - 1, z + w * 0.16, w * 0.35, w * 0.23, white, 165)
    text(title, 0, y - 1, z + w * 0.065, w * 0.8, w * 0.06, brass, 163)
    cube(0, y, z + w * 0.5, w + 1.7, 1.5, 1.02, trim, 118)


# Lane Stadium, Worsham Field. The long axis runs toward campus.
A = math.radians(40)


def lane(a=0):
    zone(-299, -873, A + a)


lane()
flat(0, 0, 93, 144, "b9aca1", 132)
flat(0, 0, 71, 126, "4b8648", 144)
flat(0, 0, 51, 112, cream, 149)
yard = 0.9144
for i in range(20):
    flat(0, (i - 9.5) * yard * 5, 48.8, 5 * yard, ["448652", "4f9358"][i % 2], 156)
for i in range(-50, 51):
    y = i * yard
    if i % 5 == 0:
        flat(0, y, 48.8, 0.16, white, 161)
    else:
        for x in [-23.8, -6.1, 6.1, 23.8]:
            flat(x, y, 1.02, 0.105, white, 161)
for side in [-1, 1]:
    flat(0, side * 50.3, 48.8, 8.95, mar, 156)
    text(
        "VIRGINIA TECH" if side == 1 else "HOKIES",
        0,
        side * 47.75,
        0.125,
        43 if side == 1 else 33,
        5.15,
        white,
        161,
        side == -1,
        True,
    )
    for x in [-24, 24]:
        cube(x, side * 45.7, 0.14, 0.28, 0.28, 0.67, org, 142)
    cube(0, side * 56, 0.16, 0.4, 0.4, 3.05, brass, 161)
    cube(0, side * 56, 0.15, 0.76, 0.76, 2, mar, 149)
    cube(0, side * 56, 3.2, 5.95, 0.18, 0.2, brass, 161)
    for x in [-2.87, 2.87]:
        cube(x, side * 56, 3.4, 0.19, 0.19, 9.3, brass, 161)
for side in [-1, 1]:
    lane(side * pi / 2)
    for i in range(-40, 41, 10):
        text(str(50 - abs(i)), i * yard, 16, 0.125, 3.1, 2.1, cream, 159, True, True)
    h = seats(0, 34, 124, 45, 13, 0.81, 0.95, 142)
    if side == -1:
        suite(0, 73, h, 95, "VIRGINIA TECH")
    else:
        text("HOKIES", 0, 75, h - 1, 36, 1.24, cream, 155)
        for x in range(-56, 57, 8):
            cube(x, 76, h, 0.11, 0.11, 4, cream)
            cube(x + 1.24, 76, h + 2.26, 2.54, 0.16, 1.62, org if x % 16 else mar, 144)
    for x in [-50, -17, 17, 50]:
        flood(x, 75, h + (12 if side < 0 else 6))
    for x in range(-57, 58, 10):
        cube(x, 33.5, 0.25, 8, 0.22, 1, org if x % 20 == 3 else mar, 149)
lane(pi)
h = seats(0, 65, 86, 34, 9, 0.79, 0.94, 142)
suite(0, 93, h, 54, "LANE STADIUM")
for side in [-1, 1]:
    flood(side * 38, 93, h + 9)
lane()
h = seats(0, 65, 55, 12, 6, 0.73, 1, 139)
board(80, h + 4.6, 33, "LANE STADIUM")
for x in [-30, 30]:
    flood(x, 81, 33)
for side in [-1, 1]:
    for x in [21, 25]:
        cube(x * side, 76, 6, 0.18, 0.18, 14, trim)
        cube(x * side + 1.5, 76, 18, 3, 0.1, 2, org if x == 21 else mar, 144)
    for y in [-42, -28, -14, 0, 14, 28, 42]:
        pool(26 * side, y, 23, 0.32)
for w, h, col in [(16, 8.6, cream), (15.1, 8, mar)]:
    text("VT", 0, -h / 2, 0.125, w, h, col, 165, False, True)


# English Field, with a three-sided grandstand, box seats, foul poles and dugouts.
def ball(a=0, x=0, y=0):
    zone(-814 + x, -669 + y, a)


ball()
disc(0, -46, 0.125, 76, "79a04b", 141, True, 64)
for i in range(30):
    a = i * pi / 60 + pi / 4
    b = a + pi / 60

    def f(t):
        r = 118 - 19 * ((t - pi / 2) / (pi / 4)) ** 2
        return (sin(t - pi / 2) * r, -cos(t - pi / 2) * r, 0.125)

    face([(0, 0, 0.125), f(a), f(b)], ["53904e", "579651"][i % 2], 150, g=True)
    u, v = f(a)[:2], f(b)[:2]
    face([(*u, 0.12), (*v, 0.12), (*v, 3.4), (*u, 3.4)], "245451", 144)
    line((*u, 3.4), (*v, 3.4), 0.28, brass, 150)
disc(0, -25, 0.125, 29, "c87b4a", 145, True, 52)
disc(0, -25, 0.125, 22, "52894b", 150, True, 48)
for i in range(4):
    a = i * pi / 2
    b = a + pi / 2
    strip(
        19.4 * sin(a),
        19.4 * cos(a) - 19.4,
        19.4 * sin(b),
        19.4 * cos(b) - 19.4,
        3.6,
        "cc814b",
        150,
    )
for x, y in [(0, 0), (0, -38.8), (19.4, -19.4), (-19.4, -19.4)]:
    disc(x, y, 0.125, 3.75, "c4804c", 149, True)
    cube(x, y, 0.14, 0.67, 0.67, 0.11, white, 165)
disc(0, -18.44, 0.125, 2.86, "bc7141", 150, True)
flat(0, -18.44, 0.87, 0.26, cream, 163)
for side in [-1, 1]:
    strip(0, 0, side * 70, -70, 0.18, white, 163)
    cube(side * 70, -70, 0, 0.28, 0.28, 15, brass, 158)
    for x in [0.53, 1.96]:
        flat(side * x, 0, 0.1, 2.3, white, 160)
    for y in [-1.15, 1.15]:
        flat(side * 1.23, y, 1.43, 0.1, white, 160)
h = seats(0, 15, 32, 12, 4, 0.56, 0.86, 136)
suite(0, 21, h, 33, "ENGLISH FIELD")
for x in [-20, 20]:
    flood(x, 22, 28)
for side in [-1, 1]:
    ball(side * pi * 0.25, side * 16, 15)
    h = seats(side * 15, 0, 30, 12, 4, 0.56, 0.86, 136)
    cube(side * 43, -1, 0, 23, 4, 2.9, mar, 135, True)
    cube(side * 43, -1, 2.9, 24, 6, 0.44, trim, 145)
    text("HOKIES", side * 43, -3.1, 1, 10, 1.28, white, 159)
    flood(side * 52, 4, 28)
    ball()
    flood(side * 52, -94, 26)
ball(pi, 0, -121)
board(0, 5, 22, "HOKIES")
zone()
# Fill out the surrounding athletics district.
zone(-550, -651, A)
flat(0, 0, 78, 117, "54894d")
for y in [-54, 0, 54]:
    flat(0, y, 70, 0.25, white)
for x in [-35, 35]:
    flat(x, 0, 0.25, 108, white)
for y in [-54, 54]:
    for x in [-4, 4]:
        cube(x, y, 0.15, 0.2, 0.2, 2.4, cream)
    cube(0, y, 2.55, 8, 0.22, 0.19, cream)
zone(-514, -817)
disc(0, -36, 0.125, 40, "589047", 141, True)
for x in [-41, 41]:
    strip(0, 0, x, -41, 0.24, white, 142)
disc(0, -18, 0.125, 17, "c58555", 139, True)
disc(0, -18, 0.125, 11, "52894b", 141, True)
seats(0, 5, 29, 6, 3, 0.5, 0.92)
zone()
# Campus landscaping. Leave playing fields and circulation routes clear.
noTrees = union_all(
    blocks
    + [
        box(-245, -349, -84, -246),
        box(-236, -658, -108, -506),
        box(-927, -818, -713, -612),
        box(-442, -1015, -162, -754),
        box(-622, -719, -475, -575),
        box(-561, -900, -464, -805),
    ]
    + [p for t, p in fields]
    + [LineString(p).buffer(5) for p in walks]
).buffer(3)
boulevard = union_all(road + paths)
from shapely import prepare

prepare(noTrees)


def tree(x, y):
    width = random.uniform(3.2, 6.7)
    h = width * random.uniform(1.6, 2.45)
    cube(x, y, 0, 0.58, 0.58, h, "6b4437")
    for twig in crown(x, y, h, width):
        face(twig, "604138")
    walls["trunks"].append([round(x, 2), round(y, 2), 0.6])
    col = random.choice(
        [
            "ac3936",
            "d35a27",
            "ce8028",
            "e09836",
            "b82f34",
            "82843c",
            "526842",
            "dc773e",
            "7d3442",
        ]
    )
    prev = None
    for i, (r, z) in enumerate(
        [(0.22, -0.77), (0.95, -0.38), (1, 0.33), (0.61, 0.89), (0.08, 1.18)]
    ):
        ring = [
            (
                x + width * r * cos(a + i * 0.44),
                y + width * r * sin(a + i * 0.44),
                h + width * (z + random.uniform(-0.14, 0.14)),
            )
            for a in np.arange(7) * pi * 2 / 7
        ]
        if prev:
            for j in range(7):
                face(
                    [prev[j - 1], prev[j], ring[j], ring[j - 1]],
                    col,
                    0,
                    random.uniform(0.52, 0.85) + 0.088 * i,
                    season=10 + int(col, 16) % 12,
                )
        prev = ring


for j in range(1230):
    x = random.uniform(-973, 301)
    y = random.uniform(-1079, -220)
    if noTrees.contains(Point(x, y)) or boulevard.distance(Point(x, y)) < 4.1:
        continue
    tree(x, y)
for linepath in walks[:2]:
    p = LineString(linepath)
    for t in np.arange(10, p.length, 24):
        a = p.interpolate(t)
        b = p.interpolate(t + 1)
        x = a.x + 3.45 * (b.y - a.y)
        y = a.y - 3.45 * (b.x - a.x)
        if not noTrees.contains(Point(x, y)):
            light(x, y)
for x, y in [
    (-193, -269),
    (-139, -268),
    (-207, -269),
    (-125, -270),
    (-214, -520),
    (-129, -523),
    (-219, -523),
    (-124, -525),
]:
    tree(x, y)
for x, y in [(-184, -273), (-148, -273), (-165, -517), (-179, -517)]:
    light(x, y)
for j in range(185):
    tree(random.uniform(-961, -331), random.uniform(-205, 186))


# Atlas rows 0..1007 are the Drillfield. The second region spans 1536 x 1024 metres.
def read(file):
    data = gzip.decompress((base / file).read_bytes())
    n = struct.unpack("<I", data[:4])[0]
    return json.loads(data[4 : n + 4]), data[n + 4 :]


def write(file, head, data):
    header = json.dumps(head, separators=(",", ":")).encode()
    (out / file).write_bytes(
        gzip.compress(
            struct.pack("<I", len(header)) + header + data, compresslevel=7, mtime=0
        )
    )


entries, packed = read("campus.bin")
lights, em = read("lights.bin")
n = len(packed) // 21
assert sum(row[0] for row in entries) == n
energy = np.zeros((1024, 1536), "f")
for x, y, r, k in pools:
    x, y = x + 1024, -y - 210
    x1, x2 = max(0, int(x - r)), min(1536, int(x + r + 1))
    y1, y2 = max(0, int(y - r)), min(1024, int(y + r + 1))
    if x2 <= x1 or y2 <= y1:
        continue
    v, u = np.mgrid[y1:y2, x1:x2]
    d = ((u - x) ** 2 + (v - y) ** 2) / (r * r)
    energy[y1:y2, x1:x2] += k * np.maximum(0, 1 - d) ** 2 / (1 + 2 * d)
lights["lamps"] += np.round(bulbs, 3).tolist()
lights["height"] += 1024


def pack(data, k):
    p, col, e, tag = zip(*data)
    tag = np.uint8(tag)
    p = np.array(p)
    col = np.uint8(col)
    e = np.uint8(e)
    normals = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    up = normals[:, 2] / np.maximum(1e-9, np.linalg.norm(normals, axis=1))
    tag[:, 2] = exposure(tag[:, 0], up, tag[:, 2] == 2, tag[:, 2] == 3)
    coord = np.rint((p + [0, 200, 0]) * [32, 32, 64])
    assert np.abs(coord).max() < 32768, coord.reshape(-1, 3).min(0)
    q = coord.astype("<i2").reshape(-1, 9).view("u1")
    b = np.concatenate((q, col), axis=1)
    if k == 4:
        return (
            [[len(p), -340, -650, 0, 860, k]],
            b.tobytes(),
            e.tobytes(),
            p,
            col,
            tag.tobytes(),
        )
    size = np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    rank = np.where((size > 0.65) | (e >= 130), 0, np.where(size > 0.085, 1, 2))
    xy = np.floor(p.mean(1)[:, :2] / 42).astype(int)
    ids = xy[:, 0] * 100 + xy[:, 1]
    order = np.argsort(ids * 4 + rank)
    tab = []
    for group in np.split(order, np.flatnonzero(np.diff(ids[order])) + 1):
        v = p[group]
        lo = v.min((0, 1))
        hi = v.max((0, 1))
        m = (lo + hi) / 2
        tab.append(
            [
                len(v),
                *np.round(m, 3).tolist(),
                round(np.linalg.norm(hi - m) + 0.01, 3),
                k,
                int((rank[group] == 0).sum()),
                int((rank[group] <= 1).sum()),
            ]
        )
    return tab, b[order].tobytes(), e[order].tobytes(), p, col, tag[order].tobytes()


ge, gb, gl, gp, gc, gt = pack(ground, 4)
me, mb, ml, mp, mc, mt = pack(mesh, 3)
idx = next(i for i, r in enumerate(entries) if r[5] != 1)
off = sum(r[0] for r in entries[:idx])
north = (base / "seasons.raw").read_bytes()
assert len(north) == 3 * n
tags = np.frombuffer(north[: 3 * off] + gt + north[3 * off :] + mt, dtype="u1").reshape(
    -1, 3
)
(out / "seasons.bin").write_bytes(gzip.compress(tags[:, :2].tobytes(), mtime=0))
(out / "snow.bin").write_bytes(gzip.compress(tags[:, 2].tobytes(), mtime=0))
write(
    "campus.bin",
    entries[:idx] + ge + entries[idx:] + me,
    packed[: off * 21] + gb + packed[off * 21 :] + mb,
)
write(
    "lights.bin",
    lights,
    em[:off]
    + gl
    + em[off:n]
    + ml
    + em[n:]
    + np.uint8(energy.clip(0, 1) * 255).tobytes(),
)
(out / "walls.json").write_text(json.dumps(walls, separators=(",", ":")))
print(
    "South Campus",
    len(buildings),
    "buildings",
    len(ground),
    "ground triangles",
    len(mesh),
    "mesh triangles",
    len(bulbs),
    "lights",
)
# Plan and directional shadows from the same model used for walking.
shade = Image.new("L", (3072, 2048))


def paint(img, polys, colors):
    pen = ImageDraw.Draw(img)
    for t, col in zip(polys.reshape(-1, 6).astype("i").tolist(), colors):
        pen.polygon(t, fill=col)


shadow = (mp[:, :, :2] + mp[:, :, 2:] * [0.92, 0.65] + [1024, 210]) * [2, -2]
paint(shade, shadow, [185] * len(mp))
shade = shade.filter(ImageFilter.GaussianBlur(1.25))
bare = Image.new("L", shade.size)
winter = shadow[[item[3][0] < 10 for item in mesh]]
paint(bare, winter, [185] * len(winter))
bare = bare.filter(ImageFilter.GaussianBlur(1.25))
save_shadows(shade, bare, out / "south.png")
# The campus map uses the same scale across the adjoining districts.
plan = Image.new("RGB", (2700, 2700), "#abb86c")


def drawTop(p, c):
    paint(plan, (p[:, :, :2] + [990, -231]) * [2, -2], map(tuple, c.tolist()))


drawTop(gp, gc)
plan.paste(
    (53, 38, 41),
    (0, 882, 2700, 2700),
    shade.crop((68, 0, 2768, 1818)).point(lambda p: p * 0.37),
)
order = np.argsort(mp[:, :, 2].mean(1))
drawTop(mp[order], mc[order])
north = (
    Image.open(base / "map.webp")
    .convert("RGB")
    .resize((1284, 844), Image.Resampling.LANCZOS)
)
plan.paste(north, (1338, 40))
plan.resize((1440, 1440), Image.Resampling.LANCZOS).save(out / "map.webp", quality=89)
plan.resize((540, 540), Image.Resampling.LANCZOS).save("south-plan.png")
