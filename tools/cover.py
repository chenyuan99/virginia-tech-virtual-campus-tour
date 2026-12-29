from pathlib import Path
import sys
import bmesh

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
            branch((x, y, h * 0.32), (X, Y, Z), 0.038 * S, bark, detailed=True)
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
            pick([shrubs[1], shrubs[0], shrubs[2], shrubs[3]]),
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
# The web ground is packed at 0.125 m. Keep the leaf tops above the lawn.
for j in range(1800):
    x = rnd(-19, 15)
    y = rnd(14, 46)
    w = rnd(0.025, 0.155)
    if abs(x + 2) < 5 and r.random() < 0.7:
        continue
    prism(
        rect(x, y, w * 1.8, w, rnd(0, pi)), 0.125, 0.025, woods[pick([0, 1, 2, 3, 4])]
    )
fallen = flush("Fallen leaves")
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

if "--render-seasons" in sys.argv:
    # The saved campus stays untouched. Use the same camera for each season.
    sc.render.image_settings.file_format = "WEBP"
    sc.render.image_settings.quality = 87
    sc.render.resolution_percentage = 80
    sc.cycles.samples = 6
    for season, palette, grass_colors in [
        (
            "spring",
            [
                "f7c4cc",
                "89b649",
                "b5d058",
                "d4df72",
                "ffead8",
                "de889d",
                "77ad4a",
                "91be54",
                "468853",
                "629e55",
                "538952",
                "aac954",
            ],
            ["669c45", "b1d66c"],
        ),
        (
            "summer",
            [
                "48853f",
                "638e35",
                "87a940",
                "538632",
                "8ead4d",
                "2e7043",
                "52843a",
                "689540",
                "3f7c4c",
                "41825a",
                "417240",
                "95b64d",
            ],
            ["377333", "86b64d"],
        ),
        ("winter", None, ["a9c1df", "ffffff"]),
    ]:
        fallen.hide_render = season != "spring"
        for m in bpy.data.materials:
            if palette and m.name.startswith("Autumn • "):
                nodes = m.node_tree.nodes
                color = palette[int(m.name.split()[-1].split(".")[0])]
                nodes["Principled BSDF"].inputs["Base Color"].default_value = rgb(color)
            if m.name.startswith(("Kentucky bluegrass", "Ground cover", "Newly cut")):
                ramp = next(
                    n for n in m.node_tree.nodes if n.type == "VALTORGB"
                ).color_ramp
                for stop, color in zip(ramp.elements, grass_colors):
                    stop.color = rgb(color)
        if season == "winter":
            # Reassign upward-facing facets for this last render only. Leave
            # the masonry, vertical branches and cleared paths visible.
            snow = M[mat("Fresh snow", "f2f8ff")]
            glow = M[mat("Winter lantern glass", "ffcf85")]
            bs = glow.node_tree.nodes["Principled BSDF"]
            bs.inputs["Emission Color"].default_value = rgb("ffbd65")
            bs.inputs["Emission Strength"].default_value = 3.5
            for obj in sc.objects:
                if obj.type != "MESH" or obj.hide_render:
                    continue
                mesh = obj.data
                # Overlapping transparent crowns can exhaust Cycles' bounce
                # limit and leave black fragments against the winter sky.
                leaves = {
                    i for i, m in enumerate(mesh.materials)
                    if m.name.startswith("Autumn • ")
                }
                if leaves:
                    tree = bmesh.new()
                    tree.from_mesh(mesh)
                    faces = [f for f in tree.faces if f.material_index in leaves]
                    bmesh.ops.delete(tree, geom=faces, context="FACES")
                    tree.to_mesh(mesh)
                    tree.free()
                # The original warm yellow is also used on coats and flowers.
                if obj.name in ("Lanterns", "Banners, benches and lamps"):
                    for slot, material in enumerate(mesh.materials):
                        if material.name.startswith("Lamplight") or (
                            obj.name == "Banners, benches and lamps"
                            and material.name.startswith("Porcelain")
                        ):
                            mesh.materials[slot] = glow
                catch = {
                    slot for slot, material in enumerate(mesh.materials)
                    if material.name.startswith((
                        "Blue slate", "Standing seam", "Limestone", "Ashlar",
                        "Shrub ", "Evergreen", "Oak bark", "Cast iron",
                    ))
                }
                if not catch:
                    continue
                index = len(mesh.materials)
                mesh.materials.append(snow)
                for poly in mesh.polygons:
                    if poly.material_index in catch and poly.normal.z > 0.4:
                        poly.material_index = index
            for m in bpy.data.materials:
                if m.name.startswith(("Pale aggregate", "Buff concrete")):
                    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = rgb("abb2bc")
            sun = bpy.data.lights["October afternoon"]
            sun.color = (1, 0.95, 0.9)
            sun.energy = 2.1
            sun.angle = 0.3
            sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.88
            sc.cycles.samples = 12
            sc.render.image_settings.quality = 92
        sc.render.filepath = os.path.abspath(season + ".webp")
        bpy.ops.render.render(write_still=True)
