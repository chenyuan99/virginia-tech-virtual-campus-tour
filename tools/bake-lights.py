"""Build illumination from original Blender materials in the packed triangle order.
Run through rebuild.py after packing the northern district.
"""

import json, struct, gzip
from collections import defaultdict
from pathlib import Path
import numpy as np

src = Path(".")
from mesh import meshes

geo = meshes()
layout = json.loads((src / "layout.json").read_text())
lamps = [[x, y, 6] for x, y in layout["lamps"]]
for s in (-1, 1):
    lamps += [
        [j * 21, s * (102.5 - 0.00027 * (j * 21) ** 2), 6.8]
        for j in range(-7, 8)
        if j and abs(j * 21) > 18
    ]
    lamps += [[-2 + s * (7.9 + j * 5.2), 30 + 23 * j, 8.18] for j in range(3)]
    lamps.append([-2 + 5.75 * s, 141.78, 7.05])
b = gzip.decompress(Path("north/campus.bin").read_bytes())
n = struct.unpack("<I", b[:4])[0]
coords = (
    np.frombuffer(b[4 + n :], dtype="u1")
    .reshape(-1, 21)[:, :18]
    .copy()
    .view("<i2")
    .reshape(-1, 3, 3)
)
light = np.zeros(len(coords), "u1")
tiles = defaultdict(list)
rng = np.random.default_rng(1872)
offset = 0
for idx, (pos, col, mat, kind) in enumerate(geo):
    if kind:
        offset += len(pos)
        continue
    q = pos.mean(1)
    x, y, z = q.T
    power = np.zeros(len(q), "u1")
    if 13 <= idx <= 32:
        # A whole pane gets one tint even when its triangles land in separate tiles.
        for name in ("Recessed glass", "Sky reflections", "Lamplight"):
            ids = np.flatnonzero(mat == name)
            if not len(ids):
                continue
            groups = np.split(ids, np.flatnonzero(np.diff(ids) > 1) + 1)
            for group in groups:
                for j in range(0, len(group), 12):
                    part = group[j : j + 12]
                    if idx >= 31 or name == "Lamplight" or rng.random() < 0.69:
                        power[part] = rng.integers(188 if idx >= 31 else 170, 242)
        if idx == 32:
            power[mat == "Lamplight"] = 255
    if idx == 47:
        power[np.isin(mat, ["Lamplight", "Porcelain"])] = 255
    if idx == 50:
        power[mat == "Lamplight.001"] = 255
    if idx in (31, 32, 33, 35):
        # Warm upward wash on the bell tower, wings and memorial pylons.
        if idx == 35:
            val = 26 + 49 * np.exp(-(((z - 7) / 6) ** 2))
        else:
            val = (
                (
                    31
                    + 49 * np.exp(-(((x + 2) / 9) ** 2))
                    + 26 * np.cos((x + 2) * 0.41) ** 4
                )
                * np.clip(1.45 - (y - 143) / 20, 0.1, 1)
                * (0.72 + 0.28 * np.cos(z * 0.24))
            )
        masonry = np.isin(
            mat, ["Ashlar", "Hokie Stone • dolomite", "Limestone", "Porcelain"]
        )
        # Give both triangles of each stone quad the same software-rendered brightness.
        for j in range(0, len(pos) - 1, 2):
            if (
                masonry[j]
                and masonry[j + 1]
                and len(np.unique(pos[j : j + 2].reshape(-1, 3), axis=0)) == 4
            ):
                val[j : j + 2] = val[j : j + 2].mean()
        power[masonry] = val[masonry]
    area = np.linalg.norm(
        np.cross(pos[:, 1] - pos[:, 0], pos[:, 2] - pos[:, 0]), axis=1
    )
    rank = np.where((area > 0.45) | (mat == "Oak bark"), 0, np.where(area > 0.09, 1, 2))
    cell = np.floor(q[:, :2] / 36).astype(int)
    key = 100000 + 100 * cell[:, 0] + cell[:, 1]
    for k in np.unique(key):
        sel = key == k
        tiles[k].append((pos[sel], rank[sel], power[sel]))
for tile in tiles.values():
    pos, rank, power = map(np.concatenate, zip(*tile))
    order = np.argsort(rank, kind="stable")
    end = offset + len(pos)
    assert np.array_equal(coords[offset:end], np.rint(pos[order] * 64))
    light[offset:end] = power[order]
    offset = end
assert offset == len(coords)
W, H = 1536, 1008
ground = np.zeros((H, W), "f")


def pool(x, y, r, brightness):
    x, y = (x + 320) * 2.4, (210 - y) * 2.4
    r *= 2.4
    x1, x2 = max(0, int(x - r)), min(W, int(x + r) + 1)
    y1, y2 = max(0, int(y - r)), min(H, int(y + r) + 1)
    v, u = np.mgrid[y1:y2, x1:x2]
    d = ((u + 0.5 - x) ** 2 + (v + 0.5 - y) ** 2) / r**2
    ground[y1:y2, x1:x2] += brightness * np.maximum(0, 1 - d) ** 2 / (1 + 2.25 * d)


for x, y, z in lamps:
    pool(x, y, z * 1.83, 1.03)
for x in (-40, -21, -8, 4, 17, 36):
    pool(x, 141 if abs(x) < 12 else 155, 14, 0.65)
for x, y in [(-2, 133), (-2, 103), (190, -1), (202, -1)]:
    pool(x, y, 17, 0.64)
for place, _, p in layout["buildings"]:
    for (x, y), (X, Y) in zip(p, p[1:]):
        steps = max(1, round(np.hypot(X - x, Y - y) / 9))
        for j in range(steps):
            pool(x + (X - x) * j / steps, y + (Y - y) * j / steps, 10, 0.26)
head = json.dumps(
    dict(lamps=np.round(lamps, 3).tolist(), width=W, height=H), separators=(",", ":")
).encode()
with gzip.open("north/lights.bin", "wb", compresslevel=9) as f:
    f.write(
        struct.pack("<I", len(head))
        + head
        + light.tobytes()
        + np.uint8(ground.clip(0, 1) * 255).tobytes()
    )
print(
    "Lights",
    len(lamps),
    "Emitter triangles",
    sum(int(x) for x in (light >= 170)),
    "Packed size",
    Path("north/lights.bin").stat().st_size,
)
