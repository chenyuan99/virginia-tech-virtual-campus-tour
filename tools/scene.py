from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bpy

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for col in list(bpy.data.collections):
    bpy.data.collections.remove(col)
from shapes import *

group("01  /  Exhibition plinth")
slab(648, 430, -21, 4.2, 23, edge, "Recessed foot")
slab(652, 434, -17, 1.35, 25, brass, "Gilt reveal")
slab(652, 434, -15.7, 13.8, 25, red, "Maroon enamel")
slab(650, 432, -2, 1.1, 24, brass, "Upper reveal")
slab(646, 426, -1, 1, 22, edge, "Shadow line")
box(0, 0, -23, 5000, 5000, 2, ground)
flush("Studio floor")


def text(body, x, y, z, size, font, spacing, m, a=pi / 2):
    cu = bpy.data.curves.new(body, "FONT")
    cu.body = body
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.size = size
    cu.space_character = spacing
    cu.extrude = 0.10
    cu.bevel_depth = 0.026
    cu.font = bpy.data.fonts.load(font, check_existing=True)
    cu.materials.append(M[m])
    o = new(body, cu)
    o.location = (x, y, z)
    o.rotation_euler[0] = a
    return o


text(
    "VIRGINIA TECH     /     THE DRILLFIELD",
    0,
    -217.12,
    -8.7,
    11,
    os.environ.get(
        "SERIF_FONT", "/usr/share/fonts/liberation/LiberationSerif-Bold.ttf"
    ),
    1.32,
    ivory,
)
for side in [-1, 1]:
    box(side * 198, -217.14, -8.9, 119, 0.18, 0.38, brass)
    box(side * 265, -217.15, -10.3, 3, 0.2, 3, orange)
group("02  /  Drillfield • paths & roads")
for k, m, z in [
    ("island", grass, 0.01),
    ("field", lawn, 0.045),
    ("stripes", stripe, 0.06),
    ("walk", pave, 0.09),
    ("edge", curb, 0.11),
    ("foot", pave, 0.14),
    ("path", walk, 0.16),
    ("asphalt", mat("Weathered asphalt", "91887e"), 0.175),
    ("steps", trim, 0.18),
    ("road", road, 0.20),
    ("ring", road, 0.22),
    ("lines", ivory, 0.245),
    ("cross", walk, 0.25),
]:
    for p in data["tri"][k]:
        face([(x, y, z) for x, y in p], m)
    flush(k.capitalize())
group("03  /  Academic & residence halls")
for name, h, pp in data["buildings"]:
    p = pp[:-1]
    prism(p, 0.02, h, stone)
    prism(p, h, 0.65, trim)
    prism(p, h + 0.65, 0.28, slate)
    for (x, y), (u, v) in zip(p, p[1:] + p[:1]):
        L = math.hypot(u - x, v - y)
        a = atan2(v - y, u - x)
        c = cos(a)
        s = sin(a)

        def facade(k, offset, z, w, d, height, m):
            box(x + c * k + offset * s, y + s * k - offset * c, z, w, d, height, m, a)

        facade(L / 2, 0, h - 0.5, L + 0.18, 0.59, 0.52, cream)
        facade(L / 2, 0, 1, L, 0.46, 0.54, trim)
        if L < 2.9:
            continue
        N = max(1, int(L / 3.65))
        step = L / N
        floors = int((h - 1) / 4)
        for j in range(N):
            k = (j + 0.5) * step
            if j % 3 == 0:
                facade(j * step, 0.1, 0, 0.6, 0.8, h + 0.8, trim)
            for f in range(floors):
                z = 1.65 + f * (h - 2) / floors
                facade(k, 0.085, z, 1.95, 0.17, 2.65, cream)
                facade(
                    k,
                    0.2,
                    z + 0.19,
                    1.6,
                    0.11,
                    2.21,
                    pick(
                        [
                            glass,
                            glass,
                            sky,
                            glass,
                            glass,
                            sky,
                            lit if r.random() < 0.12 else glass,
                        ]
                    ),
                )
                facade(k, 0.28, z + 0.19, 0.105, 0.09, 2.21, trim)
            if j % 6 == 2:
                facade(k, 0.38, 0.2, 2.55, 0.85, 3.8, cream)
                facade(k, 0.88, 0.2, 1.97, 0.24, 3.3, bark)
                facade(k, 1.2, 0.19, 3.5, 2, 0.3, trim)
        if L > 12:
            facade(L / 2, 0, h + 0.94, L, 0.37, 0.55, trim)
            if name not in (
                "Newman Library",
                "Torgersen Hall",
                "Slusher Hall",
                "War Memorial Hall",
            ):
                # Pitched slate on the longer wings.
                if s < -0.94 or c > 0.94:
                    q = min(6.6, L * 0.28)
                    roof(
                        (x + u) / 2 - s * q,
                        (y + v) / 2 + c * q,
                        h + 1,
                        L,
                        q * 2,
                        4.2,
                        slate,
                        a,
                    )
                    for j in range(int(L / 13)):
                        k = (j + 0.5) * L / int(L / 13)
                        facade(k, -2.5, h + 0.96, 2.5, 2.4, 2.8, stone)
                        facade(k, -2.5, h + 3.76, 2.74, 2.67, 0.45, cream)
    if name == "War Memorial Hall":
        roof(-2, -171, 16, 83, 25, 5.4, slate)
        roof(0, -141, 16, 46, 14, 4.2, slate)
        for k in range(-3, 4):
            box(k * 10, -193, 16, 6, 17, 1.14, zinc)
            for i in (-1, 0, 1):
                box(k * 10, -193 + i * 4.5, 17.14, 5.8, 0.34, 0.25, cream)
        for k in range(-5, 6):
            box(k * 6, -171, 21.4, 3, 0.8, 0.27, zinc)
    if name == "Newman Library":
        pole(281, -85, h + 0.94, 25, 1.25, zinc, 32)
        pole(281, -85, h + 2.2, 20, 1, slate, 32)
        for k in range(-2, 3):
            box(281 + 6 * k, -85, h + 3.23, 4, 22, 1.42, sky)
    if name == "Torgersen Hall":
        roof(278, 94, h + 1, 52, 26, 5, slate, pi / 2 + 0.08)
        pole(288, 51, h + 1, 14, 1.35, zinc, 20)
        for j in range(4):
            box(282 + 4 * j, 50, h + 2.35, 2.6, 13, 0.45, sky)
        box(298, -12, 9, 13, 71, 6.8, stone)
        roof(298, -12, 15.8, 72, 14, 3.35, slate, pi / 2)
        for j in range(-8, 9):
            box(291.28, -12 + 3.95 * j, 10, 0.53, 2.85, 4.6, trim)
            box(290.98, -12 + 3.95 * j, 10.38, 0.13, 2.25, 3.8, glass)
        for j in [-32, 8]:
            box(298, j, 0.1, 14, 4, 9, stone)
    if name in ("Campbell Hall", "Main Eggleston Hall"):
        x, y, a = (
            (-111, -140, -0.138) if name == "Campbell Hall" else (124, -137.5, 0.126)
        )
        roof(x, y, h + 1.15, 96, 13.5, 5.5, slate, a)
        for j in range(-5, 6):
            X = x + j * 8 * cos(a) + sin(a) * 4
            Y = y + j * 8 * sin(a) - cos(a) * 4
            box(X, Y, h + 1, 3, 4, 3.55, stone, a)
            roof(X, Y, h + 4.55, 3.6, 4.6, 1.7, slate, a)
            box(X + sin(a) * 2, Y - cos(a) * 2, h + 1.66, 1.66, 0.27, 2.38, glass, a)
    flush(name)
group("04  /  Burruss Hall")


# Tower and two flanking wings. Local origin is the entrance axis.
def bx(x, y, z, w, d, h, m):
    box(x - 2, y, z, w, d, h, m)


def arch(x, y, z, w, h, d, m):
    # Segmental pointed head, in the vertical plane
    f = [
        (-1, 0),
        (1, 0),
        (1, 0.72),
        (0.91, 0.80),
        (0.66, 0.89),
        (0.36, 0.95),
        (0, 1),
        (-0.36, 0.95),
        (-0.66, 0.89),
        (-0.91, 0.8),
        (-1, 0.72),
    ]
    v = [(x - 2 + u * w / 2, Y, z + k * h) for Y in (y, y + d) for u, k in f]
    n = len(f)
    geo(
        v,
        [tuple(range(n)), tuple(reversed(range(n, n * 2)))]
        + [(j, j + n, (j + 1) % n + n, (j + 1) % n) for j in range(n)],
        m,
    )


def window(x, y, z, w, h, count=3):
    bx(x, y, z, w + 0.41, 0.36, h + 0.5, cream)
    bx(x, y - 0.23, z + 0.2, w, 0.15, h, glass)
    for i in range(1, count):
        bx(x - w / 2 + i * w / count, y - 0.37, z + 0.2, 0.115, 0.19, h, cream)
    bx(x, y - 0.39, z + h * 0.66, w, 0.18, 0.105, trim)
    bx(x, y - 0.24, z - 0.06, w + 0.7, 0.68, 0.22, cream)


bx(0, 192, 0, 67, 37, 22, stone)
roof(-2, 192, 22, 68, 37, 8, slate)
bx(0, 168, 0, 91, 22, 22.5, stone)
roof(-2, 168, 22.6, 92, 23, 6.5, slate)
for z in [2.7, 8.4, 20.9, 22.4]:
    bx(0, 168, z, 91.9, 22.85, 0.52, cream)
for i in (-1, 1):
    for j in range(6):
        x = i * (16.4 + j * 4.9)
        for z in [3.8, 9.45, 15.05]:
            window(x, 156.9, z, 2.75, 4.05)
        bx(x + i * 2.43, 156.55, 1, 0.62, 1.45, 20.6, trim)
        bx(x + i * 2.43, 156.55, 20.8, 0.8, 1.66, 0.45, cream)
    for x in [i * 19, i * 43]:
        bx(x, 162, 0, 7, 15, 25, stone)
        bx(x, 162, 24.6, 7.7, 15.7, 0.85, cream)
        for u in [-2.9, 2.9]:
            bx(x + u, 154.27, 1, 0.7, 1, 24, trim)
            bx(x + u, 154.27, 24.8, 1, 1.4, 1.7, cream)
        for z in [3.6, 9.25, 14.7, 20.1]:
            window(x, 154.43, z, 3.1, 3.45)
    for j in range(7):
        for z in [3.5, 9.2, 15.25]:
            bx(i * 45.56, 159.5 + 2.78 * j, z, 0.3, 1.9, 3.8, cream)
            bx(i * 45.78, 159.5 + 2.78 * j, z + 0.27, 0.2, 1.62, 3.28, glass)
    for j in range(4):
        bx(i * 33.65, 181 + 7 * j, 0, 0.66, 1, 23.5, trim)
flush("Burruss • slate wings")
bx(0, 156, 0, 22, 20, 40, stone)
for z in [2.8, 15.6, 23.2, 30.8, 38.9]:
    bx(0, 156, z, 22.7, 20.8, 0.55, cream)
for i in [-1, 1]:
    x = i * 7.85
    bx(x, 154, 0, 6.95, 18.65, 43.2, stone)
    for z in [2.8, 15.6, 23.2, 31.1, 40.65, 42.8]:
        bx(x, 154, z, 7.4, 19, 0.44, trim if z < 40 else cream)
    for j in [-1, 0, 1]:
        arch(x + j * 1.72, 144.4, 32.6, 1.64, 6.95, 0.42, cream)
        arch(x + j * 1.72, 144.19, 32.88, 1.06, 6.02, 0.32, dark)
        for k in range(8):
            bx(x + j * 1.72, 144.12, 33.32 + 0.58 * k, 1.02, 0.2, 0.14, zinc)
        bx(x + j * 2.55, 145.3, 43.16, 1.4, 1.55, 1.13, trim)
        bx(i * 11.39, 151 + j * 3, 32.75, 0.32, 1.68, 6, glass)
    for j in [-1, 1]:
        bx(x + j * 3.11, 144.6, 2, 0.68, 0.98, 39.25, trim)
        bx(x + j * 3.11, 144.55, 41, 0.98, 1.24, 0.5, cream)
    bx(i * 5.75, 143.85, 2, 1.85, 3.2, 17, cream)
    bx(i * 5.75, 143.8, 18.9, 2.2, 3.4, 0.57, trim)
    bx(i * 5.75, 142.24, 2, 0.45, 0.36, 17.55, trim)
    bx(i * 5.75, 142.06, 6.1, 0.58, 0.48, 1.83, iron)
    bx(i * 5.75, 141.79, 6.5, 0.39, 0.2, 1.1, lit)
for j in range(5):
    bx((j - 2) * 1.7, 146.2, 40, 1, 1.35, 1.1, trim)
for z, w, h in [(18, 4.6, 4.15), (25.1, 2.3, 4.3), (32, 5.9, 5.5)]:
    window(0, 145.7, z, w, h)
bx(0, 144.7, 2.55, 10.55, 3.4, 14.2, cream)
arch(0, 142.68, 2.5, 8.37, 7.9, 0.44, trim)
arch(0, 142.45, 2.52, 7.68, 7.37, 0.37, dark)
for j in [-1, 0, 1]:
    bx(j * 2.22, 142.29, 2.63, 2.08, 0.36, 4.64, bark)
    for i in [-0.46, 0.46]:
        bx(j * 2.22 + i, 142.07, 4.13, 0.74, 0.1, 2.54, glass)
        bx(j * 2.22 + i, 142.05, 7.51, 0.72, 0.12, 0.94, lit)
arch(0, 142.73, 11, 7.62, 5.04, 0.54, glass)
for j in range(-4, 5):
    bx(j * 0.79, 142.48, 11, 0.165, 0.55, 4.75 - abs(j) * 0.27, cream)
for z in [10.27, 10.85, 13.75, 16.29]:
    bx(0, 142.57, z, 9.6, 0.76, 0.35, trim)
flush("Burruss • belfry, mullions and entrance")
for j in range(13):
    bx(0, 131.6 + j * 0.83, 0.2, 16.5, 0.87, 0.2 * (j + 1), cream)
bx(0, 143, 0, 16.5, 3, 2.65, cream)
for i in [-1, 1]:
    bx(i * 9, 137, 0.2, 1.62, 12.6, 3.2, stone)
    bx(i * 9, 137, 3.32, 1.8, 12.85, 0.43, cream)
    bx(i * 16, 143, 0.24, 14, 1.48, 2.18, stone)
    bx(i * 16, 143, 2.37, 14, 1.75, 0.31, cream)
bx(0, 123.5, 0.24, 15, 15, 0.12, brick)
for x in [-8, 8]:
    pole(x - 2, 123, 0.23, 0.16, 19, iron)
    for k in range(10):
        box(
            x - 2 + 0.39 * k + 0.2,
            123 + 0.44 * sin(k * 0.62),
            16.03 + sin(k * 0.62) * 0.26,
            0.44,
            0.185,
            2.36,
            red if x < 0 else blue,
        )
        if x < 0:
            for j in range(6):
                box(
                    x - 2 + 0.39 * k + 0.2,
                    122.9 + 0.44 * sin(k * 0.62),
                    16.21 + j * 0.363 + sin(k * 0.62) * 0.26,
                    0.43,
                    0.06,
                    0.18,
                    ivory,
                )
            if k < 4:
                box(
                    x - 2 + 0.39 * k + 0.2,
                    122.84 + 0.44 * sin(k * 0.62),
                    17.13 + sin(k * 0.62) * 0.26,
                    0.44,
                    0.08,
                    1.26,
                    blue,
                )
flush("Grand stairs & flags")
group("05  /  Memorials")
pole(-2, 105, 0.18, 15.55, 0.1, brick, 72)
pole(-2, 105, 0.29, 10.5, 0.1, pave, 72)
ring(-2, 105, 0.34, 14.4, 2.3, 0.33, shrubs[2], pi, 2 * pi)
for j in range(32):
    a = pi + (j + 0.5) * pi / 32
    box(
        -2 + 11.95 * cos(a),
        105 + 11.95 * sin(a),
        0.43,
        0.97,
        0.83,
        0.9,
        cream,
        a + pi / 2,
    )
box(-2, 105, 0.4, 2.4, 1.35, 1.2, stone)
flush("April 16 Memorial • 32 stones")
for j in range(14):
    box(178 + j * 0.78, -1, 0.2, 0.81, 16 + j * 0.74, 0.32 * (j + 1), cream)
box(202, -1, 0.1, 27, 26, 4.6, stone)
box(202, -1, 4.7, 28, 27, 0.5, cream)
for i in [-1, 1]:
    for j in range(4):
        x = 205 + j * 1.55
        y = -1 + i * (3 + j * 4.1)
        box(x, y, 0.18, 5.15, 4.05, 5.1, trim)
        box(x, y, 5.21, 3.3, 2.74, 10.25, stone)
        for z in [5.25, 6, 14.35, 15.45]:
            box(x, y, z, 3.64, 3.12, 0.4, cream)
        box(x - 1.68, y, 9, 0.15, 1.2, 3.95, trim)
    box(202, -1 + i * 13.5, 5, 28, 1, 0.95, cream)
box(198, -1, 5.15, 3, 4, 1.45, iron)
box(198, -1, 6.5, 3.3, 4.35, 0.25, brass)
flush("War Memorial Chapel • eight pylons")
group("06  /  Autumn canopy")
for j, (x, y, w) in enumerate(data["trees"]):
    h = w * rnd(1.95, 2.8)
    tall = r.random() < 0.095
    color = pick([0, 1, 1, 2, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7, 8, 8, 9, 10, 11])
    pole(x, y, 0, 0.084 * w, h * 0.62, bark, 7)
    if tall:
        for k in range(3):
            z = h * (0.25 + k * 0.24)
            geo(
                [
                    (
                        x + w * (0.81 - 0.15 * k) * cos(i * pi / 5),
                        y + w * (0.81 - 0.15 * k) * sin(i * pi / 5),
                        z + rnd(-0.6, 0.6),
                    )
                    for i in range(10)
                ]
                + [(x, y, z + h * 0.56)],
                [(i, (i + 1) % 10, 10) for i in range(10)],
                fir[0 if k < 2 else 1],
            )
    else:
        blob(x, y, h * 0.75, w * 0.74, w * 0.77, h * 0.36, woods[color], 1, 0.22)
        for k in range(6):
            a = k * 1.047 + rnd(-0.25, 0.25)
            X = x + cos(a) * w * 0.53
            Y = y + sin(a) * w * 0.53
            Z = h * rnd(0.51, 0.78)
            branch((x, y, h * 0.24), (X, Y, Z), 0.046 * w, bark)
            m = woods[
                color
                if r.random() < 0.8
                else pick([0, 1, 2, 3, 4, 5])
                if color < 6
                else pick([6, 7, 8, 9, 10])
            ]
            blob(X, Y, Z, w * rnd(0.4, 0.62), w * 0.51, h * rnd(0.18, 0.33), m, 1, 0.19)
    if j % 65 == 64:
        flush("Groves • %02d" % (j // 65 + 1))
flush("Groves • perimeter")
for side in [-1, 1]:
    for i in range(55):
        x = -2 + side * rnd(10.5, 45)
        y = rnd(137, 151)
        w = rnd(0.6, 2.05)
        blob(
            x,
            y,
            w * 0.71,
            w * 1.2,
            w,
            w * 0.95,
            pick([shrubs[2], shrubs[1], shrubs[3]]),
            1,
        )
    for i in range(4):
        x = -2 + side * (14 + i * 8)
        y = 146 + rnd(-3, 2)
        pole(x, y, 0, 0.35, 6, bark)
        for twig in crown(x, y, 6, 4.5):
            face(twig, bark)
        blob(x, y, 7, 4.8, 4.4, 5, woods[5 if i % 2 == 0 else 6], 1, 0.17)
    for j in range(170):
        a = rnd(pi, 2 * pi)
        d = rnd(13.3, 14.4)
        blob(
            -2 + d * cos(a),
            105 + d * sin(a),
            0.89,
            0.24,
            0.23,
            0.21,
            pick([orange, lit, red]),
        )
flush("Memorial gardens")
group("07  /  Life on campus")
for x, y, a in data["cars"]:
    if abs(x) > 315 or abs(y) > 205 or (abs(x) < 18 and y > 100):
        continue
    box(
        x, y, 0.4, 4.45, 1.9, 0.91, pick([ivory, red, blue, slate, iron, cream, sky]), a
    )
    box(x, y, 1.27, 2.79, 1.73, 0.65, glass, a)
    box(x, y, 1.89, 2.3, 1.69, 0.11, pick([slate, zinc, ivory]), a)
    for i in (-1, 1):
        for j in (-1, 1):
            box(
                x + 1.46 * i * cos(a) - 0.94 * j * sin(a),
                y + 1.46 * i * sin(a) + 0.94 * j * cos(a),
                0.28,
                0.77,
                0.21,
                0.65,
                dark,
                a,
            )
flush("Drillfield Drive • parked cars")
for x, y in data["people"]:
    if abs(x) < 12 and y > 124 or (x > 175 and abs(y) < 21):
        continue
    for k in range(pick([1, 1, 1, 2, 2, 3])):
        X = x + 0.69 * k
        Y = y + rnd(-0.45, 0.45)
        box(X - 0.13, Y, 0.19, 0.18, 0.21, 0.72, blue)
        box(X + 0.13, Y + 0.14, 0.19, 0.18, 0.21, 0.72, dark)
        blob(
            X,
            Y,
            1.3,
            0.37,
            0.32,
            0.58,
            pick([orange, red, red, ivory, blue, blue, iron, lit]),
        )
        blob(X, Y, 1.91, 0.234, 0.23, 0.25, pick([bark, trim, brass, dark]))
flush("Students • crossing between classes")
for x, y in data["lamps"]:
    pole(x, y, 0.1, 0.22, 0.96, iron)
    pole(x, y, 0.95, 0.11, 4.55, iron)
    pole(x, y, 5.42, 0.36, 0.27, iron)
    blob(x, y, 6, 0.47, 0.47, 0.64, ivory, 1, 0)
    pole(x, y, 6.55, 0.34, 0.13, iron)
for s in [-1, 1]:
    for j in range(-7, 8):
        x = j * 21
        y = s * (102.5 - 0.00027 * x * x)
        if abs(x) < 18:
            continue
        pole(x, y, 0, 0.27, 1, iron)
        pole(x, y, 0.8, 0.116, 5.4, iron)
        pole(x, y, 6, 0.42, 0.3, iron)
        blob(x, y, 6.8, 0.52, 0.52, 0.73, lit, 1, 0)
        pole(x, y, 7.41, 0.48, 0.17, iron)
        if j % 2:
            box(x + 0.76, y, 3, 1.43, 0.1, 2.5, red)
            box(x + 0.76, y, 3, 1.43, 0.14, 0.4, orange)
        if j % 3 == 0:
            for z in [0.72, 1.01, 1.32]:
                box(x + 3, y, z, 3.15, 0.56 if z < 1 else 0.16, 0.19, bark)
            for xx in (x + 2, x + 4):
                box(xx, y, 0.1, 0.18, 0.51, 0.68, iron)
flush("Banners, benches and lamps")
group("08  /  Cameras and lighting")


def camera(name, eye, target, size):
    cam = bpy.data.cameras.new(name)
    cam.type = "ORTHO"
    cam.ortho_scale = size
    cam.clip_end = 5000
    o = new(name, cam)
    o.location = eye
    o.rotation_euler = (
        (Vector(target) - Vector(eye)).to_track_quat("-Z", "Y").to_euler()
    )
    return o


hero = camera("01 • The Drillfield", (165, -935, 789), (0, 0, -4), 765)
near = camera("02 • Burruss and memorial", (45, -46, 66), (-2, 139, 15), 132)
top = camera("03 • Campus plan", (0, 0, 900), (0, 0, 0), 743)
sc.camera = hero
world = bpy.data.worlds.new("Soft sky")
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
bg.inputs[0].default_value = (0.71, 0.79, 1, 1)
bg.inputs[1].default_value = 0.64
sc.world = world
sun = bpy.data.lights.new("October afternoon", "SUN")
sun.energy = 3.65
sun.angle = 0.068
sun.color = (1, 0.80, 0.58)
light = new("Late afternoon", sun)
light.rotation_euler = Vector((0.89, 0.67, -0.96)).to_track_quat("-Z", "Y").to_euler()
sc.render.engine = "CYCLES"
sc.cycles.samples = 18
sc.cycles.max_bounces = 3
sc.cycles.use_denoising = True
sc.cycles.use_adaptive_sampling = True
sc.render.resolution_x = 2400
sc.render.resolution_y = 1550
sc.render.resolution_percentage = 100
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = "AgX - Medium High Contrast"
sc.view_settings.exposure = 0.35
sc.render.image_settings.file_format = "PNG"
sc.render.filepath = "//Drillfield.png"
for area in bpy.context.screen.areas if bpy.context.screen else []:
    if area.type == "VIEW_3D":
        sp = area.spaces.active
        sp.region_3d.view_perspective = "CAMERA"
        sp.region_3d.view_camera_zoom = 10
        sp.overlay.show_overlays = False
        sp.clip_start = 0.5
        sp.clip_end = 5000
        sp.shading.color_type = "MATERIAL"
        sp.shading.show_cavity = True
        sp.shading.cavity_type = "WORLD"
note = bpy.data.texts.new("README • The Drillfield")
note.write(
    "THE DRILLFIELD   /   BLACKSBURG, VIRGINIA\n\nAutumn campus study. 1 Blender unit represents about a meter.\nChoose camera 01 for the diorama, 02 for Burruss, 03 for plan.\nBuilding elevations, planting, ground levels and details are illustrative.\nFootprints and paths use © OpenStreetMap contributors, ODbL.\nhttps://www.openstreetmap.org/copyright\nCreated with Blender MCP.\n"
)
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(base, "Drillfield.blend"))
print(
    len(sc.objects), "objects", sum(len(m.polygons) for m in bpy.data.meshes), "faces"
)
