"""Blender pass for the Drillfield elevations. Run after academic.py."""

import math
from pathlib import Path
import sys

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import architecture as mesh
from architecture import block, face, panel, triangle, marker, finish_tile
from hokie_stone import wall

ivory = (231, 213, 181)
ashlar = (194, 170, 143)
shadow = (101, 86, 79)
bronze = (67, 48, 40)
brass = (232, 177, 90)
glass = (41, 55, 70)
axis = -2


def hood(x, y, spring, radius, rise, width, color):
    """Segmented limestone hood with a shallow pointed apex and darker reveal."""
    for side in (-1, 1):

        def arc(t, outset, depth):
            a = t * math.pi / 2
            return (
                x + side * (radius + outset) * math.cos(a),
                y + depth,
                spring
                + (rise + outset) * (0.66 * math.sin(a) + 0.34 * (1 - math.cos(a))),
            )

        for j in range(8):
            u, v = j / 8, (j + 1) / 8
            face(
                arc(u, 0, 0),
                arc(v, 0, 0),
                arc(v, width, 0),
                arc(u, width, 0),
                color if j % 2 == 0 else ashlar,
            )
            face(arc(u, 0, 0), arc(u, 0, 0.21), arc(v, 0, 0.21), arc(v, 0, 0), shadow)


def letters():
    # Fit the Blender font to the panel and bake its outlines into the web mesh.
    curve = bpy.data.curves.new("Carved capitals", "FONT")
    curve.body = "BURRUSS HALL"
    curve.align_x = "CENTER"
    curve.space_character = 1.32
    curve.resolution_u = 4
    obj = bpy.data.objects.new("Lettering source", curve)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.update()
    font = bpy.data.meshes.new_from_object(
        obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    )
    font.calc_loop_triangles()
    width = obj.dimensions.x
    for tri in font.loop_triangles:
        points = [
            (
                axis + font.vertices[i].co.x * 6.7 / width,
                141.89,
                10.29 + font.vertices[i].co.y * 0.93,
            )
            for i in tri.vertices
        ]
        triangle(points, bronze)
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(font)


def entrance():
    # The original three doors and stair landing remain in place.
    block(axis, 141.94, 10.13, 9.55, 1.1, 0.91, ivory)
    block(axis, 141.83, 11.04, 9.84, 1.2, 0.18, ashlar)
    block(axis, 141.90, 9.98, 9.67, 1.15, 0.15, shadow)
    hood(axis, 142.03, 7.74, 3.8, 1.99, 0.29, ivory)
    hood(axis, 142.09, 7.74, 3.61, 1.80, 0.15, ashlar)
    for side in (-1, 1):
        x = axis + side * 3.95
        block(x, 142.02, 2.8, 0.34, 0.86, 4.96, ivory)
        for z in (2.85, 7.58):
            block(x, 141.88, z, 0.69, 0.96, 0.26, ashlar)
        # Paneled side piers and bronze lantern cages.
        x = axis + side * 5.75
        for z in (3.0, 8.6, 11.2, 15.9, 18.6):
            block(x, 141.92, z, 1.88, 0.56, 0.21, ashlar)
        for z in (6.36, 7.59):
            block(x, 141.52, z, 0.72, 0.65, 0.15, bronze)
        for off in (-0.22, 0, 0.22):
            block(x + off, 141.62, 6.49, 0.045, 0.18, 1.1, bronze)
        block(x, 141.60, 7, 0.55, 0.18, 0.054, bronze)
    for bay in (-1, 0, 1):
        x = axis + bay * 2.22
        for off in (-0.46, 0.46):
            u = x + off
            panel(u, 142.0, 3.05, 0.77, 0.83, (107, 68, 46))
            panel(u, 141.965, 3.13, 0.61, 0.67, bronze)
            for z in (4.94, 5.80):
                panel(u, 141.97, z, 0.75, 0.066, bronze)
            panel(u, 141.97, 4.13, 0.056, 2.54, bronze)
            panel(u, 141.94, 7.51, 0.048, 0.94, bronze)
            panel(u, 141.94, 7.95, 0.73, 0.048, bronze)
            handle = x + math.copysign(0.12, off)
            block(handle, 141.89, 3.84, 0.07, 0.17, 0.65, brass)
        block(x, 141.96, 6.77, 2.13, 0.25, 0.18, ashlar)
    # Tracery in the fanlight above the door and the large upper window.
    for j in range(-4, 5):
        h = 1.14 - abs(j) * 0.21
        panel(axis + j * 0.65, 142.23, 8.51, 0.36, h, (133, 101, 66), 194)
    for j in range(-3, 4):
        x = axis + j * 0.79
        hood(x, 142.12, 14.13, 0.32, 0.71 - 0.08 * abs(j), 0.077, ivory)
        for z in (12.48, 13.6):
            panel(x, 142.15, z, 0.82, 0.08, ashlar)
    hood(axis, 142.19, 14.35, 3.81, 1.41, 0.21, ivory)
    letters()


def tower():
    for side in (-1, 1):
        x = axis + side * 7.85
        # Pairs of tall recessed lancets between the string courses.
        for z in (19.95, 26.0):
            for off in (-0.67, 0.67):
                u = x + off
                panel(u, 144.47, z, 0.82, 3.04, ashlar)
                panel(
                    u, 144.39, z + 0.14, 0.51, 2.76, glass, 181 if off * side > 0 else 0
                )
                hood(u, 144.32, z + 2.89, 0.29, 0.48, 0.13, ivory)
                panel(u, 144.32, z + 1.12, 0.6, 0.10, ashlar)
            block(x, 144.15, z - 0.15, 2.68, 0.68, 0.23, ivory)
        for off in (-3.06, 3.06):
            # Capped, stepped corner piers frame the louvered belfry.
            for z, w, h, col in [
                (40.9, 1.06, 2.8, ashlar),
                (43.65, 1.22, 0.32, ivory),
                (43.97, 0.86, 1.1, ashlar),
                (45.07, 1, 0.2, ivory),
            ]:
                block(x + off, 143.92, z, w, 1.8, h, col)
        for off in (-1.72, 0, 1.72):
            hood(x + off, 143.94, 37.36, 0.64, 1.79, 0.16, ivory)
        for z in (31.65, 40.36):
            block(x, 144.04, z, 6.34, 0.8, 0.26, shadow)
            block(x, 143.94, z + 0.23, 6.5, 0.91, 0.24, ivory)
        for j in range(6):
            block(x + (j - 2.5) * 0.96, 144.36, 41.4, 0.71, 0.37, 0.97, shadow)
        for off in (-2.55, 0, 2.55):
            block(x + off, 144.30, 44.17, 1.51, 1.89, 0.29, ivory)
        # Projected stone lintels give the wing bays depth at oblique angles.
        for j in (2, 3, 4):
            u = axis + side * (16.4 + j * 4.9)
            for z in (3.8, 9.45, 15.05):
                block(u, 156.27, z + 4.48, 3.52, 0.77, 0.24, ashlar)
                block(u, 156.21, z + 4.71, 3.63, 0.83, 0.15, ivory)
    # The upper center window has three pointed lights with a shared hood.
    for j in (-1, 0, 1):
        x = axis + j * 1.98
        hood(x, 145.06, 36.0, 0.84, 1.41, 0.15, ivory)
        panel(x, 145.14, 32.25, 0.08, 4.93, ashlar)
    block(axis, 145.00, 37.96, 7.18, 1.04, 0.36, ivory)


def masonry():
    # Front and return faces of the twin towers, recessed center and wings.
    for side in (-1, 1):
        x = axis + side * 7.85
        wall((x - 3.47, 144.67), (x + 3.47, 144.67), 0.24, 42.8, relief=True)
        edge = x + side * 3.48
        wall(
            (edge, 150.8 - 6.12 * side),
            (edge, 150.8 + 6.12 * side),
            0.24,
            42.8,
            shade=0.8 if side > 0 else 1.08,
        )
        for off in (19, 43):
            u = axis + side * off
            wall((u - 3.5, 154.5), (u + 3.5, 154.5), 0.24, 24.6)
        u = axis + side * 30.99
        wall((u - 8.49, 157), (u + 8.49, 157), 0.24, 22.4)
    wall((axis - 4.36, 146), (axis + 4.36, 146), 16.75, 39.98)


def steps():
    for side in (-1, 1):
        x = axis + side * 9
        wall((x - 0.81, 130.7), (x + 0.81, 130.7), 0.24, 3.31, relief=True)
        x -= 0.81 * side
        wall(
            (x, 137 + 6.3 * side),
            (x, 137 - 6.3 * side),
            0.23,
            3.32,
            shade=0.86,
            relief=True,
        )
        u = axis + side * 16
        wall((u - 7, 142.26), (u + 7, 142.26), 0.25, 2.35)


def drillfield():
    # The simplified Blender front elevations are slightly angled. Use the
    # actual exported wall segments, keeping windows and trim in front.
    for cx, cy, edges in [
        (
            110,
            125,
            [
                (79.86, 127.33, 84.34, 126.94),
                (84.25, 125.78, 90.39, 125.25),
                (90.52, 126.58, 95.11, 126.19),
                (95.19, 127.25, 116.73, 124.67),
                (116.84, 125.81, 127.77, 124.88),
                (127.66, 123.69, 131.86, 123.34),
                (131.77, 122.34, 142.52, 122.11),
            ],
        ),
        (
            -130,
            139,
            [
                (-166.05, 138.27, -158.52, 138.44),
                (-158.53, 139.41, -135.89, 139.94),
                (-135.84, 138.72, -123.19, 139),
                (-123.23, 140.56, -93.05, 140.94),
            ],
        ),
        (-69, 196, [(-78, 196, -61, 196), (-125, 218, -78, 218)]),
    ]:
        start = marker()
        for x, y, u, v in edges:
            wall((x, y), (u, v), 1.04, 17.75)
        finish_tile(cx, cy, 63, far=start, mid=start)


def save_facade(groups):
    """Keep the quantized web geometry editable by layer in Blender."""
    from mathutils import Vector

    dtype = np.dtype([("xyz", "<i2", (3, 3)), ("rgb", "u1", 3)])
    material = bpy.data.materials.new("Baked daylight")
    if material.node_tree is None:
        material.use_nodes = True
    nodes = material.node_tree.nodes
    colors = nodes.new("ShaderNodeVertexColor")
    colors.layer_name = "Daylight"
    shader = nodes.new("ShaderNodeEmission")
    links = material.node_tree.links
    links.new(colors.outputs[0], shader.inputs[0])
    links.new(shader.outputs[0], nodes.get("Material Output").inputs[0])

    def layer(name, data):
        geo = bpy.data.meshes.new(name)
        verts, ids = np.unique(data["xyz"].reshape(-1, 3), axis=0, return_inverse=True)
        geo.from_pydata((verts / 64).tolist(), [], ids.reshape(-1, 3).tolist())
        colors = geo.color_attributes.new(
            name="Daylight", type="FLOAT_COLOR", domain="CORNER"
        )
        rgba = np.ones((len(data), 4), dtype=np.float32)
        rgba[:, :3] = (data["rgb"] / 255.0) ** 2.2
        colors.data.foreach_set("color", np.repeat(rgba, 3, axis=0).ravel())
        geo.materials.append(material)
        bpy.context.collection.objects.link(bpy.data.objects.new(name, geo))

    # Crop the base model for context. This copy never enters the web export.
    entries, raw = mesh.read("campus.bin")
    base = np.frombuffer(raw, dtype)
    static = np.repeat([row[5] == 0 for row in entries], [row[0] for row in entries])
    x, y, z = base["xyz"].mean(axis=1).T / 64
    dx = abs(x - axis)
    footprint = (
        ((dx < 47) & (y > 153)) | ((dx < 24) & (y > 141)) | ((dx < 20) & (y > 128))
    )
    layer("Existing hall", base[static & footprint & (y < 192) & (z > 0.1)])
    details = np.frombuffer(mesh.triangles, dtype)
    start = 0
    for name, end in groups:
        layer(name, details[start:end])
        start = end
    del details
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("Sky")
    scene.world.color = (0.35, 0.58, 0.8)
    if scene.world.node_tree:
        scene.world.node_tree.nodes.get("Background").inputs[0].default_value = (
            *scene.world.color,
            1,
        )
    camera = bpy.data.objects.new("Entrance", bpy.data.cameras.new("Facade"))
    bpy.context.collection.objects.link(camera)
    camera.location = (20, 114, 10)
    camera.rotation_euler = (
        (Vector((axis, 145, 11)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    )
    camera.data.lens = 32
    scene.camera = camera
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 3
    scene.cycles.use_denoising = False
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x, scene.render.resolution_y = 960, 640
    scene.render.resolution_percentage = 100
    bpy.ops.wm.save_as_mainfile(
        filepath=str(Path("Burruss.blend").resolve()), compress=True
    )


bpy.ops.wm.read_factory_settings(use_empty=True)
tower()
far = marker()
entrance()
portal = marker()
masonry()
mid = marker()
steps()
finish_tile(axis, 151, 54, z=22, far=far, mid=mid)
save_facade(
    [
        ("Tower and lintels", far),
        ("Portal", portal),
        ("Masonry", mid),
        ("Stair walls", marker()),
    ]
)
drillfield()
mesh.publish()
print("Added", marker(), "triangles", flush=True)
