"""Extend the campus projection with the adjoining OpenStreetMap extract."""

from data import ws, extra, tags, rot, ll
import xml.etree.ElementTree as ET
from shapely.ops import linemerge

extra()
root = ET.parse("south.osm")
nodes = {n.get("id"): rot(*ll(n)) for n in root.findall("node")}
for w in root.findall("way"):
    ws.append((tags(w), [nodes[k.get("ref")] for k in w.findall("nd")], w.get("id")))
index = {i: p for t, p, i in ws}
for r in root.findall("relation"):
    t = tags(r)
    if "building" not in t:
        continue
    pp = [
        index[m.get("ref")]
        for m in r.findall("member")
        if m.get("role") == "outer" and m.get("ref") in index
    ]
    if pp:
        ring = linemerge(pp)
        if ring.geom_type == "LineString":
            ws.append((t, list(ring.coords), r.get("id")))
ws = list({i: (t, p, i) for t, p, i in ws}.values())
