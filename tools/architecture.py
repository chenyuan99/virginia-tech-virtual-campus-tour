"""Small northern facade meshes shared by the post-Blender campus bake."""

import gzip
import json
import struct
from pathlib import Path

out = Path("combined")
tiles, triangles, emission, snow = [], bytearray(), bytearray(), bytearray()


def triangle(points, color, light=0, roof=False):
    coords = [round(v * 64) for point in points for v in point]
    # Small font outlines may collapse when snapped to the packed grid.
    if len(set(zip(coords[::3], coords[1::3], coords[2::3]))) < 3:
        return
    triangles.extend(struct.pack("<9h3B", *coords, *color))
    emission.append(light)
    snow.append(2 if roof else 0)


def face(a, b, c, d, color, light=0, roof=False):
    for points in ((a, b, c), (a, c, d)):
        triangle(points, color, light, roof)


def panel(x, y, z, w, h, color, light=0):
    left, right = x - w / 2, x + w / 2
    face((left, y, z), (right, y, z), (right, y, z + h), (left, y, z + h), color, light)


def block(x, y, z, width, depth, height, color):
    # y is the street-facing edge. Omit the underside against the ground.
    a, b = x - width / 2, x + width / 2
    base = [(a, y, z), (b, y, z), (b, y + depth, z), (a, y + depth, z)]
    top = [(u, v, z + height) for u, v, _ in base]
    for i, shade in enumerate((1, 0.74, 0.84, 0.87)):
        j = (i + 1) % 4
        face(base[i], base[j], top[j], top[i], tuple(round(v * shade) for v in color))
    face(*top, color, roof=True)


def finish_tile(x, y, radius, *, z=9, far=None, mid=None):
    # Use absolute end markers so separate architectural passes can share a tile.
    start = sum(t[0] for t in tiles)
    end = len(snow)
    if far is None:
        far = end
    if mid is None:
        mid = end
    assert start <= far <= mid <= end
    tiles.append([end - start, x, y, z, radius, 0, far - start, mid - start])


def marker():
    return len(snow)


def read(name):
    raw = gzip.decompress((out / name).read_bytes())
    length = struct.unpack_from("<I", raw)[0]
    return json.loads(raw[4 : 4 + length]), raw[4 + length :]


def write(name, data, header=None):
    if header is not None:
        prefix = json.dumps(header, separators=(",", ":")).encode()
        data = struct.pack("<I", len(prefix)) + prefix + data
    (out / name).write_bytes(gzip.compress(data, compresslevel=7, mtime=0))


def publish():
    assert len(triangles) == len(emission) * 21 == len(snow) * 21
    assert sum(t[0] for t in tiles) == len(snow)
    entries, mesh = read("campus.bin")
    lights, energy = read("lights.bin")
    n = len(mesh) // 21
    assert len(energy) == n + lights["width"] * lights["height"]
    write("campus.bin", mesh + triangles, entries + tiles)
    write("lights.bin", energy[:n] + emission + energy[n:], lights)
    for name, extra in (("snow.bin", snow), ("seasons.bin", bytes(2 * len(snow)))):
        data = gzip.decompress((out / name).read_bytes())
        write(name, data + extra)
