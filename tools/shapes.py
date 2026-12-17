from branches import shoots, crown
import bpy, math, random, json, bmesh, os
from math import sin, cos, pi, sqrt, atan2
from mathutils import Vector, Matrix
from mathutils.geometry import tessellate_polygon

r = random.Random(118)
rnd = r.uniform
pick = r.choice
base = os.path.abspath(".")
data = json.load(open("layout.json"))
sc = bpy.context.scene


def group(k):
    global col
    col = bpy.data.collections.new(k)
    sc.collection.children.link(col)


def new(name, dat):
    o = bpy.data.objects.new(name, dat)
    col.objects.link(o)
    return o


def rgb(h):
    return tuple((int(h[i : i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)) + (1,)


M = []


def mat(name, h, metal=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.diffuse_color = rgb(h)
    bs = m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value = rgb(h)
    bs.inputs["Roughness"].default_value = 0.77 if not metal else 0.32
    bs.inputs["Metallic"].default_value = metal
    M.append(m)
    return len(M) - 1


def noise(m, h1, h2, scale):
    nt = M[m].node_tree
    n = nt.nodes.new
    lk = nt.links.new
    tex = n("ShaderNodeTexNoise")
    tex.inputs["Scale"].default_value = scale
    tex.inputs["Detail"].default_value = 4
    lk(n("ShaderNodeTexCoord").outputs["Object"], tex.inputs[0])
    ramp = n("ShaderNodeValToRGB")
    a, b = ramp.color_ramp.elements
    a.position = 0.22
    b.position = 0.78
    a.color = rgb(h1)
    b.color = rgb(h2)
    lk(tex.outputs[0], ramp.inputs[0])
    lk(ramp.outputs[0], nt.nodes["Principled BSDF"].inputs[0])


stone = mat("Hokie Stone • dolomite", "a49889")
noise(stone, "74685f", "d7c5ab", 1.4)
cream = mat("Limestone", "ebd6ae")
trim = mat("Ashlar", "c2ad91")
slate = mat("Blue slate", "424953")
zinc = mat("Standing seam", "69747a")
dark = mat("Shadow", "29262c")
glass = mat("Recessed glass", "273641")
sky = mat("Sky reflections", "516671")
lit = mat("Lamplight", "ffd792")
walk = mat("Pale aggregate", "e3c99f")
pave = mat("Buff concrete", "cebaa0")
brick = mat("Brick", "b67555")
curb = mat("Curb", "a69680")
road = mat("Asphalt", "535059")
lawn = mat("Kentucky bluegrass", "92aa4f")
noise(lawn, "577930", "91ad4d", 0.098)
stripe = mat("Newly cut", "9db354")
noise(stripe, "608334", "99b251", 0.098)
grass = mat("Ground cover", "829547")
noise(grass, "4f702e", "93a057", 0.066)
red = mat("Chicago maroon", "730f37")
orange = mat("Burnt orange", "ef6724")
brass = mat("Brushed brass", "e9b465", 0.45)
ivory = mat("Porcelain", "fff2d5")
iron = mat("Cast iron", "333435")
bark = mat("Oak bark", "51342a")
blue = mat("Indigo", "213559")
ground = mat("Studio parchment", "ded1b8")
edge = mat("Mahogany", "461726")
woods = [
    mat("Autumn • " + str(i), h)
    for i, h in enumerate(
        [
            "b32e18",
            "df5720",
            "ee8531",
            "dda324",
            "f5be42",
            "861734",
            "697c32",
            "8c9435",
            "5d7437",
            "344f35",
            "53632d",
            "aab441",
        ]
    )
]
fir = [mat("Evergreen fir", "344f35"), mat("Evergreen tips", "5d7437")]
shrubs = [
    mat("Shrub " + str(i), h)
    for i, h in enumerate(["697c32", "5d7437", "344f35", "53632d"])
]
# Geometry is batched by feature, with individual mesh islands for each detail.
vs = []
fs = []
ms = []


def geo(v, f, m):
    j = len(vs)
    vs.extend(v)
    fs.extend([tuple(j + i for i in face) for face in f])
    ms.extend([m] * len(f))


def face(v, m):
    geo(v, [tuple(range(len(v)))], m)


def flush(name):
    if not vs:
        return
    me = bpy.data.meshes.new(name)
    me.from_pydata(vs, [], fs)
    matlist = sorted(set(ms))
    lookup = {m: i for i, m in enumerate(matlist)}
    for m in matlist:
        me.materials.append(M[m])
    me.polygons.foreach_set("material_index", [lookup[m] for m in ms])
    me.update()
    o = new(name, me)
    vs.clear()
    fs.clear()
    ms.clear()
    return o


def prism(p, z, h, m):
    n = len(p)
    v = [(x, y, Z) for Z in (z, z + h) for x, y in p]
    f = [(k, (k + 1) % n, (k + 1) % n + n, k + n) for k in range(n)]
    f.extend([tuple(reversed(range(n))), tuple(range(n, 2 * n))])
    geo(v, f, m)


def rect(x, y, w, d, a=0):
    c, s = cos(a), sin(a)
    return [
        (x + i * c - j * s, y + i * s + j * c)
        for i, j in [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    ]


def box(x, y, z, w, d, h, m, a=0):
    prism(rect(x, y, w, d, a), z, h, m)


def pole(x, y, z, w, h, m, n=9):
    prism(
        [(x + w * cos(j * 2 * pi / n), y + w * sin(j * 2 * pi / n)) for j in range(n)],
        z,
        h,
        m,
    )


def ring(x, y, z, R, w, h, m, a=0, b=2 * pi, N=60):
    for j in range(N):
        t = a + (b - a) * j / N
        u = t + (b - a) / N
        prism(
            [
                (x + d * cos(k), y + d * sin(k))
                for d, k in [(R - w, t), (R, t), (R, u), (R - w, u)]
            ],
            z,
            h,
            m,
        )


def roof(x, y, z, w, d, h, m, a=0):
    p = rect(x, y, w, d, a)
    u = max(0, w / 2 - d * 0.4)
    v = [(i, j, z) for i, j in p] + [
        (x + i * cos(a), y + i * sin(a), z + h) for i in [-u, u]
    ]
    geo(v, [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4)], m)


def slab(w, d, z, h, r, m, name):
    p = [
        (x + r * cos(a * pi / 2 + i * pi / 40), y + r * sin(a * pi / 2 + i * pi / 40))
        for a, (x, y) in enumerate(
            [
                (w / 2 - r, d / 2 - r),
                (-w / 2 + r, d / 2 - r),
                (-w / 2 + r, -d / 2 + r),
                (w / 2 - r, -d / 2 + r),
            ]
        )
        for i in range(21)
    ]
    prism(p, z, h, m)
    o = flush(name)
    mod = o.modifiers.new("Eased edge", "BEVEL")
    mod.width = min(0.56, h * 0.24)
    mod.segments = 3


def ico(n):
    b = bmesh.new()
    bmesh.ops.create_icosphere(b, subdivisions=n, radius=1)
    b.verts.index_update()
    out = (
        [v.co.copy() for v in b.verts],
        [tuple(v.index for v in f.verts) for f in b.faces],
    )
    b.free()
    return out


shapes = [ico(1), ico(2)]


def blob(x, y, z, w, d, h, m, lev=0, jit=0.12):
    p, f = shapes[lev]
    v = []
    for a, b, c in p:
        k = rnd(1 - jit, 1 + jit)
        v.append((x + w * a * k, y + b * d * k, z + c * h * k))
    geo(v, f, m)


def branch(p, q, w, m, detailed=False):
    for twig in shoots(p, q, w, detailed):
        face(twig, m)
    a, b = Vector(p), Vector(q)
    s = (b - a).normalized()
    v = s.orthogonal().normalized() * w
    u = s.cross(v)
    geo(
        [
            t + (v * cos(i * pi / 3) + u * sin(i * pi / 3)) * k
            for t, k in [(a, 1), (b, 0.52)]
            for i in range(6)
        ],
        [(i, (i + 1) % 6, (i + 1) % 6 + 6, i + 6) for i in range(6)],
        m,
    )
