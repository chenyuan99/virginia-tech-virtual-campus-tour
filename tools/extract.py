from data import *

extra()
import shapely as sh, random, json
from shapely.geometry import Polygon, LineString, Point, box

random.seed(88)
A = box(-301, -191, 301, 191).buffer(20)
D = next(Polygon(p) for t, p, i in ws if i == "43586074")
G = {
    "foot": [],
    "road": [],
    "walk": [],
    "ring": [],
    "cross": [],
    "path": [],
    "steps": [],
}
lamps = []
asphalt = []
B = []
blocks = []
ps = []
cars = []
people = []
for t, p, i in ws:
    l = LineString(p)
    if not A.intersects(l):
        continue
    n = t.get("name", "")
    if (
        "building" in t
        and n
        and n not in ("The Pylons", "Burruss Hall", "Torgersen Bridge")
        and len(p) > 3
    ):
        b = Polygon(p).buffer(0)
        if b.area < 140 or not A.buffer(1).contains(b.centroid):
            continue
        b = b.intersection(A.buffer(-4)).simplify(0.65)
        if b.geom_type != "Polygon" or b.area < 100:
            continue
        height = 4.15 * int(t.get("building:levels") or 4) + 2
        if "Slusher" in n:
            height = min(height, 30)
        if n == "War Memorial Hall":
            height = 15
        B.append((n, height, list(sh.geometry.polygon.orient(b).exterior.coords)))
        blocks.append(b)
    h = t.get("highway")
    if not h or t.get("tunnel") or t.get("access") == "private":
        continue
    if h in (
        "residential",
        "tertiary",
        "service",
        "unclassified",
        "secondary",
        "living_street",
        "primary",
        "tertiary_link",
    ):
        key, w = (
            ("ring", 5.5)
            if n == "Drillfield Drive"
            else ("road", 3.4 if h == "service" else 4.6)
        )
        if key == "ring":
            for d in range(11, int(l.length) - 6, 16):
                u = l.interpolate(d)
                v = l.interpolate(d + 0.4)
                a = math.atan2(v.y - u.y, v.x - u.x)
                if random.random() < 0.53:
                    cars.append([u.x + 3.65 * math.sin(a), u.y - 3.65 * math.cos(a), a])
    elif h in ("footway", "pedestrian", "path", "steps", "cycleway"):
        key, w = "foot", 1.1
        if h == "steps":
            key, w = "steps", max(1.6, min(5, l.length * 0.37))
        if t.get("footway") == "crossing":
            key, w = "cross", 1.9
        if D.contains(l.interpolate(0.5, normalized=True)):
            key, w = "path", 2.2 if t.get("informal") != "yes" else 1.25
        elif l.length > 40:
            w = 1.55
        for d in range(5, int(l.length) - 1, 12):
            u = l.interpolate(d)
            if A.buffer(-4).contains(u) and random.random() < (
                0.65 if key == "path" else 0.18
            ):
                people.append([u.x, u.y])
    else:
        continue
    if key == "path" and l.length > 80 and t.get("surface") == "asphalt":
        if i in ("32709504", "32709511", "32709501", "32691848", "108239854"):
            asphalt.append(l.buffer(1.94))
        for d in range(13, int(l.length) - 6, 27):
            u = l.interpolate(d)
            v = l.interpolate(d + 0.3)
            a = math.atan2(v.y - u.y, v.x - u.x)
            lamps.append([u.x + 3.24 * math.sin(a), u.y - 3.24 * math.cos(a)])
    G[key].append(l.buffer(w, quad_segs=4))
G = {k: sh.union_all(v).intersection(A).simplify(0.12) for k, v in G.items()}
G["walk"] = G["ring"].buffer(1.6).intersection(A)
G["asphalt"] = sh.union_all(asphalt)
G["edge"] = G["path"].buffer(0.42)
G["field"] = D
G["island"] = A
G["lines"] = G["ring"].buffer(-2.55).boundary.buffer(0.105).intersection(A)
G["cross"] = G["cross"].intersection(G["ring"].union(G["road"]))
G["stripes"] = sh.union_all(
    [box(j * 16, -120, j * 16 + 8, 120) for j in range(-16, 16)]
).intersection(D)


def tri(b):
    return [
        list(sh.geometry.polygon.orient(t).exterior.coords)[:3]
        for t in sh.constrained_delaunay_triangles(b).geoms
    ]


T = {k: tri(g) for k, g in G.items()}
avoid = sh.union_all(
    blocks
    + [G[k] for k in ("path", "foot", "steps", "walk", "road")]
    + [box(-51, 115, 47, 211), box(-23, 84, 18, 120), box(173, -22, 227, 23)]
)
trees = []


def place(x, y, r):
    if abs(x) > 315 or abs(y) > 205 or (abs(x) < 21 and y > 79):
        return
    u = Point(x, y)
    if avoid.distance(u) < 1.1:
        return
    if any((x - X) ** 2 + (y - Y) ** 2 < (0.72 * (r + R)) ** 2 for X, Y, R in trees):
        return
    trees.append([x, y, r])


for n in root.findall("node"):
    if tags(n).get("natural") == "tree":
        place(*rot(*ll(n)), random.uniform(4.3, 8.3))
for i in range(3500):
    x, y = random.uniform(-315, 315), random.uniform(-205, 205)
    if D.buffer(-20).contains(Point(x, y)):
        continue
    if abs(x) < 220 and abs(y) < 110 and random.random() < 0.85:
        continue
    if 222 < x < 316 and abs(y) < 27:
        continue
    if abs(y) > 171 or abs(x) > 257 or random.random() < 0.32:
        place(x, y, random.uniform(4, 8.5))
print(len(trees), len(people), len(cars), [k[0] for k in B])
lamps = [k for k in lamps if G["path"].distance(Point(*k)) > 0.62 and abs(k[1]) < 92]
json.dump(
    dict(lamps=lamps, tri=T, buildings=B, people=people, trees=trees, cars=cars),
    open("layout.json", "w"),
)
