import xml.etree.ElementTree as ET, math

root = ET.parse("campus.osm")


def tags(n):
    return {c.get("k"): c.get("v") for c in n.findall("tag")}


def ll(n):
    return (float(n.get("lon")) + 80.42189) * 88760, (
        float(n.get("lat")) - 37.22751
    ) * 110990


nodes = {n.get("id"): ll(n) for n in root.findall("node")}
ways = [
    (tags(w), [nodes[k.get("ref")] for k in w.findall("nd")], w.get("id"))
    for w in root.findall("way")
]
if __name__ == "__main__":
    for t, p, i in ways:
        if any(
            k in t.get("name", "")
            for k in [
                "Drill",
                "Burruss",
                "War Memorial",
                "Hutch",
                "Torgersen",
                "Eggleston",
                "April 16",
                "Davidson",
                "Williams Hall",
                "Patton Hall",
            ]
        ):
            print(
                i,
                t.get("name"),
                t.get("building", ""),
                len(p),
                tuple(round(x) for x in p[0]),
                tuple(round(x) for x in p[-1]),
            )
a = math.radians(42)
c = math.cos(a)
s = math.sin(a)


def rot(x, y):
    return x * c + y * s + 5, y * c - x * s - 26


ws = [(t, [rot(*k) for k in p], i) for t, p, i in ways]


def extra():
    from shapely.geometry import LineString
    from shapely.ops import linemerge

    index = {i: p for t, p, i in ws}
    for r in root.findall("relation"):
        t = tags(r)
        if not "building" in t:
            continue
        pp = [
            index[m.get("ref")]
            for m in r.findall("member")
            if m.get("role") == "outer" and m.get("ref") in index
        ]
        if not pp:
            continue
        l = linemerge(pp)
        if l.geom_type == "LineString":
            ws.append((t, list(l.coords), r.get("id")))
