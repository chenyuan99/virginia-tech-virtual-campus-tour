"""Bake the two academic entrances after South Campus has assembled the atlas.

Pamplin straddles the north cut of the Drillfield export. Keep its full
silhouette beyond the playable edge, with the east wing reachable from campus.
Coordinates approximate the Pamplin Hall relation in tools/data/campus.osm.gz.
"""
import gzip
import json
import struct
from pathlib import Path

from PIL import Image, ImageDraw

out = Path("combined")
stone, trim, slate = (169, 151, 133), (226, 202, 167), (62, 65, 78)
glass, wine = (44, 63, 79), (100, 23, 53)
tiles, triangles, emission, snow = [], bytearray(), bytearray(), bytearray()


def face(a, b, c, d, color, light=0, roof=False):
    for points in ((a, b, c), (a, c, d)):
        coords = [round(v * 64) for point in points for v in point]
        triangles.extend(struct.pack("<9h3B", *coords, *color))
        emission.append(light)
        snow.append(2 if roof else 0)


def panel(x, y, z, w, h, color, light=0):
    left, right = x - w / 2, x + w / 2
    face((left, y, z), (right, y, z), (right, y, z+h), (left, y, z+h), color, light)


def block(x, y, z, width, depth, height, color):
    # y is the street-facing edge. Omit the underside against the ground.
    a, b = x - width / 2, x + width / 2
    base = [(a, y, z), (b, y, z), (b, y+depth, z), (a, y+depth, z)]
    top = [(u, v, z+height) for u, v, _ in base]
    for i, shade in enumerate((1, 0.74, 0.84, 0.87)):
        j = (i + 1) % 4
        face(base[i], base[j], top[j], top[i], tuple(round(v*shade) for v in color))
    face(*top, color, roof=True)


def wing(x, y, width, depth, bays):
    block(x, y, 0, width, depth, 18.5, stone)
    block(x, y-0.2, 0, width+0.4, depth+0.4, 1, (126, 112, 101))
    block(x, y-0.3, 17.8, width+0.6, depth+0.6, 0.6, trim)
    block(x, y-0.4, 18.4, width+0.8, depth+0.8, 0.4, slate)
    for i in range(bays):
        u = x + width * ((i + 0.5) / bays - 0.5)
        for level in range(4):
            z = 1.55 + level * 4.15
            panel(u, y-0.05, z, 2.65, 2.8, trim)
            panel(u, y-0.1, z+0.16, 2.34, 2.44, glass if (i+level)%3 else (68, 92, 112),
                  205 if (i*7+level)%5 < 2 else 0)
            panel(u, y-0.15, z+0.16, 0.1, 2.44, trim)
            panel(u, y-0.15, z+1.95, 2.34, 0.1, trim)
    for side in (-1, 1):
        edge = x + side * width/2
        for row in range(int(depth/4)):
            v = y + 2 + row*4
            for level in range(4):
                z = 1.7 + level * 4.15
                u = edge + side*0.08
                face((u,v-1,z),(u,v+1,z),(u,v+1,z+2.5),(u,v-1,z+2.5),glass)


def sign(x, y, z, name, size):
    # Compact uppercase lettering, modeled so both renderers show the same sign.
    glyphs = {
        "P": (30,17,17,30,16,16,16), "A": (14,17,17,31,17,17,17),
        "M": (17,27,21,21,17,17,17), "L": (16,16,16,16,16,16,31),
        "I": (31,4,4,4,4,4,31), "N": (17,25,25,21,19,19,17),
        "T": (31,4,4,4,4,4,4), "O": (14,17,17,17,17,17,14),
    }
    width = (len(name)*6-1)*size
    block(x, y, z, width+1.1, 1.7, 7*size+0.55, wine)
    panel(x, y-0.04, z, width+1.1, 0.1, (236, 112, 44))
    for i, letter in enumerate(name):
        for row, bits in enumerate(glyphs[letter]):
            for col in range(5):
                if bits & (16 >> col):
                    u = x-width/2 + (i*6+col+0.5)*size
                    panel(u, y-0.05, z+0.31+(6-row)*size, size, size, (255,235,191), 150)


def finish_tile(x, y, radius, start=0):
    count = len(snow) - start
    tiles.append([count, x, y, 9, radius, 0, count, count])


# The main block and shorter west return stand beyond the end of the map.
wing(-93, 218, 64, 41, 16)
wing(-132.5, 219, 15, 12, 4)
wing(-69.5, 196, 17, 22, 4)
for x in (-77.5, -73.75, -69.5, -65.25, -61.5):
    block(x, 195.6, 0, 0.52, 0.55, 18.4, trim)
# A glass vestibule and canopy aligned with the existing footpath.
block(-68, 194.9, 0, 5.9, 1.4, 4.4, trim)
panel(-68, 194.8, 0.2, 5.25, 3.95, glass)
for x in (-69.35, -68, -66.65):
    panel(x, 194.7, 0.2, 0.1, 3.95, trim)
panel(-68, 194.7, 3.2, 5.25, 0.12, trim)
for x in (-68.2, -67.8):
    panel(x, 194.63, 1.25, 0.08, 0.8, trim)
block(-67.75, 193.2, 4.15, 6.4, 3.2, 0.32, slate)
sign(-67.65, 193.3, 4.47, "PAMPLIN", 0.109375)
finish_tile(-100, 225, 60)
start = len(snow)
# Patton is already modeled. Mark the double-height trim over the existing door.
sign(105.85, 124.18, 4, "PATTON", 0.125)
finish_tile(106, 125, 10, start)


def read(name):
    raw = gzip.decompress((out / name).read_bytes())
    length = struct.unpack_from("<I", raw)[0]
    return json.loads(raw[4:4+length]), raw[4+length:]


def write(name, data, header=None):
    if header is not None:
        prefix = json.dumps(header, separators=(",", ":")).encode()
        data = struct.pack("<I", len(prefix)) + prefix + data
    (out / name).write_bytes(gzip.compress(data, compresslevel=7, mtime=0))


entries, mesh = read("campus.bin")
lights, energy = read("lights.bin")
n = len(mesh) // 21
assert len(energy) == n + lights["width"] * lights["height"]
write("campus.bin", mesh + triangles, entries + tiles)
write("lights.bin", energy[:n] + emission + energy[n:], lights)
for name, extra in (("snow.bin", snow), ("seasons.bin", bytes(2*len(snow)))):
    data = gzip.decompress((out / name).read_bytes())
    write(name, data + extra)

walls = json.loads((out / "walls.json").read_text())
walls["polys"].append([[-78.4,195.2],[-71.3,195.2],[-71.3,194.4],[-64.7,194.4],
                       [-64.7,195.2],[-60.6,195.2],[-60.6,221],[-78.4,221],[-78.4,195.2]])
(out / "walls.json").write_text(json.dumps(walls, separators=(",", ":")))

plan = Image.open(out / "map.webp").convert("RGB")
scale = plan.width / 1350
pen = ImageDraw.Draw(plan)
for a, b, y in [(-140, -125, 219), (-125, -61, 218), (-78, -61, 196)]:
    pen.rectangle(((990+a)*scale, 0, (990+b)*scale, (231-y)*scale), fill=slate, outline=stone)
plan.save(out / "map.webp", quality=94)
