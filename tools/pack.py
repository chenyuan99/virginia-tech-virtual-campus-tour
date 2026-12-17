import numpy as np, json, math, gzip, struct
from season_shadows import save_shadows
from PIL import Image, ImageDraw, ImageFilter
from mesh import meshes
from snow import exposure

geo = meshes()
out = "north/"
verts = []
ids = []
seasons = []
sh = Image.new("L", (4096, 2688))
d = ImageDraw.Draw(sh)
bare = Image.new("L", sh.size)
winter = ImageDraw.Draw(bare)


def xy(p):
    return (p[0] + 320) * 6.4, (210 - p[1]) * 6.4


R = np.random.default_rng(814)
from collections import defaultdict

tiles = defaultdict(list)
for pos, col, mat, kind in geo:
    n = np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0])
    area = np.linalg.norm(n, axis=1)
    n /= np.maximum(1e-9, area[:, None])
    # Material, baked light and snow exposure per triangle. Match the
    # exact spatial and LOD sort order of the original mesh.
    tag = np.zeros((len(mat), 3), dtype="u1")
    for name in np.unique(mat):
        base_name = name.split(".")[0]
        code = {
            "Kentucky bluegrass": 1,
            "Newly cut": 2,
            "Ground cover": 3,
            "Leaf litter": 5,
        }.get(base_name, 0)
        if base_name.startswith("Autumn • "):
            code = 10 + int(base_name.split()[-1])
        if base_name.startswith("Shrub "):
            code = 4
        if base_name.startswith("Evergreen "):
            code = 6
        if code:
            tag[mat == name, 0] = code
    if kind == 1:
        pos[:, :, 2] = 0.12
        n[:] = [0, 0, 1]
    if kind == 0:
        s = pos[:, :, :2] + pos[:, :, 2:] * np.array([0.92, 0.65])[None, None, :]
        s[:, :, 0] = (s[:, :, 0] + 320) * 6.4
        s[:, :, 1] = (210 - s[:, :, 1]) * 6.4
        for t, code in zip(s.reshape(-1, 6).astype("i").tolist(), tag[:, 0].tolist()):
            d.polygon(t, fill=195)
            if code < 10 and code != 5:
                winter.polygon(t, fill=195)
    elevated = pos[:, :, 2].min(axis=1) > 3.5
    tag[:, 2] = exposure(
        tag[:, 0],
        n[:, 2],
        (mat == "Blue slate") & elevated,
        (mat == "Oak bark") & elevated,
    )
    sun = np.maximum(0, n @ [-0.62, -0.43, 0.655])
    energy = (0.82 + 0.18 * n[:, 2, None]) * [0.47, 0.53, 0.66] + sun[:, None] * [
        1.06,
        0.91,
        0.70,
    ]
    if kind == 2:
        energy[:] = 1
    c = np.power(np.maximum(col, 0) * energy, 1 / 2.2) * 255
    c[mat == "Lamplight"] = [255, 235, 169]
    if kind == 1:
        c[mat == "Kentucky bluegrass"] = [147, 168, 73]
        c[mat == "Newly cut"] = [156, 176, 76]
    if kind == 0:
        c *= 0.86 + 0.14 * np.minimum(
            1, np.maximum(0, pos.mean(axis=1)[:, 2, None] / 3)
        )
    leaves = tag[:, 0] >= 4
    tag[leaves, 1] = np.uint8(np.clip(energy[leaves, 1] ** (1 / 2.2) * 192, 0, 255))
    c = np.uint8(np.clip(c, 0, 255))
    # little endian record xyz * 64 (distant ridge scaled), baked RGB
    mid = pos.mean(axis=1)
    cell = np.floor(mid[:, :2] / 36).astype(int)
    key = (
        100000 + 100 * cell[:, 0] + cell[:, 1] if kind == 0 else np.full(len(pos), kind)
    )
    i = np.argsort(key, kind="stable")
    for cellid in np.unique(key):
        ind = i[
            np.searchsorted(key[i], cellid) : np.searchsorted(key[i], cellid, "right")
        ]
        v = pos[ind]
        rgb = c[ind]
        if kind == 0:
            # Merge objects within each cell, retain nearby details and drop
            # small trim and minor fixtures where they are subpixel.
            broad = (area[ind] > 0.45) | (mat[ind] == "Oak bark")
            medium = (area[ind] > 0.09) | broad
            tiles[cellid].append((v, rgb, broad, medium, tag[ind]))
            continue
        lo = v.min(axis=(0, 1))
        hi = v.max(axis=(0, 1))
        ctr = (lo + hi) * 0.5
        ids.append([len(v), *map(float, ctr), float(np.linalg.norm(hi - ctr)), kind])
        q = (
            np.rint(v * (16 if kind == 2 else 64))
            .astype("<i2")
            .reshape(len(v), 18 // 2)
            .view("u1")
        )
        verts.append(np.concatenate([q, c[ind]], axis=1))
        seasons.append(tag[ind])
for items in tiles.values():
    v, rgb, broad, medium, tag = [np.concatenate(m) for m in zip(*items)]
    lo = v.min(axis=(0, 1))
    hi = v.max(axis=(0, 1))
    ctr = (lo + hi) * 0.5
    rank = np.where(broad, 0, np.where(medium, 1, 2))
    order = np.argsort(rank, kind="stable")
    ids.append(
        [
            len(v),
            *map(float, ctr),
            float(np.linalg.norm(hi - ctr)),
            0,
            int(broad.sum()),
            int(medium.sum()),
        ]
    )
    q = np.rint(v[order] * 64).astype("<i2").reshape(len(v), 9).view("u1")
    verts.append(np.concatenate([q, rgb[order]], axis=1))
    seasons.append(tag[order])
b = json.dumps(ids, separators=(",", ":")).encode()
with gzip.open(out + "campus.bin", "wb", compresslevel=8) as f:
    f.write(struct.pack("<I", len(b)))
    f.write(b)
    for v in verts:
        f.write(v.tobytes())
sh = sh.filter(ImageFilter.GaussianBlur(0.95))
np.concatenate(seasons).tofile(out + "seasons.raw")
bare = bare.filter(ImageFilter.GaussianBlur(0.95))
save_shadows(sh, bare, out + "shade.png")
l = json.load(open("layout.json"))
trees = [[x, y, w * 0.09] for x, y, w in l["trees"]]
for side in [-1, 1]:
    for x, y in [(13.4, 29), (16, 44), (26, 57), (41, 77), (33, 94), (9.4, 21.4)]:
        trees.append([-2 + side * x, y, 0.71])
    for j in range(3):
        trees.append([-2 + side * (7.9 + j * 5.2), 30 + 23 * j, 0.23])
    for j in range(-7, 8):
        x = j * 21
        if abs(x) > 18:
            trees.append([x, side * (102.5 - 0.00027 * x * x), 0.22])
from shapely.geometry import Polygon, box
from shapely import affinity

blocks = [Polygon(p) for n, h, p in l["buildings"]]
for x, y, a in l["cars"]:
    if abs(x) < 315 and abs(y) < 205 and not (abs(x) < 18 and y > 100):
        blocks.append(
            affinity.rotate(box(x - 2.3, y - 1, x + 2.3, y + 1), a, use_radians=True)
        )
blocks += [
    box(-48, 156, 44, 179),
    box(-36, 179, 32, 211),
    box(-13.5, 142, 9.5, 159),
    box(-12, 130, -10, 143),
    box(6, 130, 8, 143),
    box(-25, 142, -10, 144),
    box(6, 142, 21, 144),
    box(-3.3, 104.3, -0.7, 105.7),
    box(197, -3, 200, 1),
]
for s in [-1, 1]:
    for j in range(4):
        x = 205 + j * 1.55
        y = -1 + s * (3 + j * 4.1)
        blocks.append(box(x - 1.8, y - 1.6, x + 1.8, y + 1.6))


def coords(p):
    return [[round(x, 2), round(y, 2)] for x, y in p.exterior.coords]


json.dump(
    dict(
        polys=[coords(b.buffer(0.42, join_style=2)) for b in blocks],
        trunks=[
            [round(x, 2), round(y, 2), round(w + 0.35, 2)]
            for x, y, w in trees + [[x, y, 0.18] for x, y in l["lamps"]]
        ],
    ),
    open(out + "walls.json", "w"),
    separators=(",", ":"),
)
