from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))
from shapes import *

group("Web • ridgelines")
ridge = [mat("Blue Ridge", h) for h in ("697d89", "8b989c", "adb7b2")]
for i in range(3):
    R = 540 + i * 185
    for j in range(240):

        def peak(k):
            a = k * 2 * pi / 240
            ht = (
                40
                + 17 * i
                + 14 * sin(8 * a + i * 1.9)
                + 13 * cos(13 * a)
                + 6 * cos(36 * a + i * 6)
                + 2.5 * sin(81 * a)
            )
            return R * cos(a), R * sin(a), ht

        x, y, z = peak(j)
        X, Y, Z = peak(j + 1)
        face([(x, y, -5), (x, y, z), (X, Y, Z), (X, Y, -5)], ridge[i])
flush("The Blue Ridge")
group("Web • grounds")
for i in [-1, 1]:
    for X, Y, S, h, clr in [
        (13.4, 29, 8.2, 15, 2),
        (16, 44, 7, 15.4, 0),
        (26, 57, 10, 19.4, 3),
        (41, 77, 9, 16.7, 5),
        (33, 94, 9, 17, 1),
        (9.4, 21.4, 6.6, 16.3, 0),
    ]:
        x = -2 + i * X
        y = Y + rnd(-1, 1)
        if i == 1:
            clr = [2, 4, 3, 0, 4, 5][clr]
        pole(x, y, 0, 0.08 * S, h * 0.82, bark, 10)
        for a in range(10):
            u = a * 2.4
            X = x + cos(u) * S * rnd(0.32, 0.79)
            Y = y + sin(u) * S * rnd(0.25, 0.8)
            Z = h + rnd(-2.5, 3)
            branch((x, y, h * 0.32), (X, Y, Z), 0.038 * S, bark)
            for k in range(6):
                b = k * 1.047
                w = rnd(0.17, 0.34) * S
                blob(
                    X + cos(b) * S * 0.28,
                    Y + sin(b) * S * 0.29,
                    Z + rnd(-1.8, 1.8),
                    w,
                    w,
                    w * 0.99,
                    woods[pick([clr, clr, clr, max(0, clr - 1), min(4, clr + 1)])],
                    1,
                    0.16,
                )
    for k in range(38):
        x = -2 + i * rnd(10, 18)
        y = rnd(25, 42)
        z = rnd(0.3, 1.05)
        blob(
            x,
            y,
            z,
            z * 1.6,
            z * 1.4,
            z,
            pick([woods[8], woods[6], woods[9], woods[10]]),
            1,
        )
flush("Autumn oaks")
for side in (-1, 1):
    for j in range(3):
        x = -2 + side * (7.9 + j * 5.2)
        y = 30 + 23 * j
        for z, w, h in [
            (0, 0.32, 0.26),
            (0.26, 0.23, 0.86),
            (1, 0.168, 0.25),
            (1.25, 0.10, 6.15),
            (7.4, 0.35, 0.21),
            (7.6, 0.21, 0.15),
            (8.62, 0.53, 0.14),
            (8.76, 0.25, 0.24),
            (9, 0.09, 0.22),
        ]:
            pole(x, y, z, w, h, iron)
        pole(x, y, 7.75, 0.431, 0.87, lit, 8)
        for k in [-1, 1]:
            box(x + 0.295 * k, y - 0.314, 7.73, 0.053, 0.053, 0.98, iron)
        X = x - 0.95 * side
        box(X, y, 6.74, 2, 0.10, 0.11, iron)
        box(X, y, 3.81, 1.48, 0.09, 2.93, red)
        box(X, y - 0.06, 3.86, 1.48, 0.06, 0.21, orange)
        for k in [-1, 1]:
            box(X + k * 0.67, y - 0.06, 4.07, 0.033, 0.04, 2.64, brass)
        # Collegiate V in ivory
        for k in [-1, 1]:
            face(
                [
                    (X, y - 0.11, 4.86),
                    (X + k * 0.12, y - 0.11, 4.86),
                    (X + k * 0.545, y - 0.11, 5.91),
                    (X + k * 0.31, y - 0.11, 5.91),
                ],
                ivory,
            )
            box(X + k * 0.404, y - 0.12, 5.89, 0.39, 0.04, 0.085, ivory)
        box(X, y - 0.1, 4.52, 0.6, 0.06, 0.034, brass)
flush("Lanterns")
for j in range(1800):
    x = rnd(-19, 15)
    y = rnd(14, 46)
    w = rnd(0.025, 0.155)
    if abs(x + 2) < 5 and r.random() < 0.7:
        continue
    prism(
        rect(x, y, w * 1.8, w, rnd(0, pi)), 0.087, 0.028, woods[pick([0, 1, 2, 3, 4])]
    )
flush("Fallen leaves")
# Preserve the project without overwriting the original.
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath("campus-web.blend"))
for o in sc.objects:
    if o.users_collection[0].name.startswith("01 "):
        o.hide_render = True
cam = sc.camera
cam.data.type = "PERSP"
cam.data.lens = 29
cam.data.sensor_width = 50
cam.location = (-2, 10, 4.8)
cam.rotation_euler = (pi / 2 + 0.178, 0, 0)
sc.render.film_transparent = True
sc.render.resolution_x = 2560
sc.render.resolution_y = 1152
sc.cycles.samples = 12
sc.render.image_settings.color_mode = "RGBA"
sc.render.filepath = os.path.abspath("hero.png")
sc.view_settings.exposure = 0.42
if "--render-cover" in sys.argv:
    bpy.ops.render.render(write_still=True)
