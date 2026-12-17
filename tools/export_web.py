import bpy, numpy as np, os

geo = []
for o in bpy.context.scene.objects:
    if o.type != "MESH" or o.users_collection[0].name.startswith("01 "):
        continue
    me = o.data
    me.calc_loop_triangles()
    verts = np.empty(len(me.vertices) * 3, "f")
    me.vertices.foreach_get("co", verts)
    idx = np.empty(len(me.loop_triangles) * 3, "i")
    me.loop_triangles.foreach_get("vertices", idx)
    m = np.empty(len(me.loop_triangles), "i")
    me.loop_triangles.foreach_get("material_index", m)
    colors = np.array([list(mat.diffuse_color)[:3] for mat in me.materials])
    names = np.array([mat.name for mat in me.materials])
    p = verts.reshape(-1, 3)[idx.reshape(-1, 3)]
    fields = o.users_collection[0].name.startswith("02 ")
    ground = 1 if fields else 2 if o.name == "The Blue Ridge" else 0
    print(o.name, len(p))
    materials = names[m]
    if o.name == "Fallen leaves":
        materials = np.full(len(m), "Leaf litter")
    geo.append((p, colors[m], materials, ground))
np.savez(
    "webmesh.npz",
    **{
        f"{idx}_{field}": value
        for idx, mesh in enumerate(geo)
        for field, value in enumerate(mesh)
    },
)
