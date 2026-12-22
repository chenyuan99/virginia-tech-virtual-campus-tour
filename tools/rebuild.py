"""Rebuild the campus in an isolated generated directory, offline."""

import argparse
import gzip
import shutil
import subprocess
import sys
from pathlib import Path

tools = Path(__file__).resolve().parent
root = tools.parent
work = root / "generated"
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--publish", action="store_true", help="copy completed geometry into web/"
)
parser.add_argument(
    "--render-cover", action="store_true", help="also render a new hero.png with Cycles"
)
parser.add_argument(
    "--render-seasons",
    action="store_true",
    help="also render seasonal WebP title screens",
)
args = parser.parse_args()


def run(*command):
    subprocess.run(command, cwd=work, check=True)


def blender(script, *files, flags=()):
    run(
        "blender",
        "--background",
        "--factory-startup",
        "--disable-autoexec",
        *files,
        "--python-exit-code",
        "1",
        "--python",
        tools / script,
        "--",
        *flags,
    )


for folder in ["north", "combined"]:
    (work / folder).mkdir(parents=True, exist_ok=True)
for name in ["campus.osm", "south.osm"]:
    (work / name).write_bytes(
        gzip.decompress((tools / "data" / (name + ".gz")).read_bytes())
    )
shutil.copyfile(tools / "data/north.webp", work / "north/map.webp")
run(sys.executable, tools / "extract.py")
blender("scene.py")
blender(
    "cover.py",
    "Drillfield.blend",
    flags=[
        flag
        for flag, enabled in [
            ("--render-cover", args.render_cover),
            ("--render-seasons", args.render_seasons),
        ]
        if enabled
    ],
)
if args.publish and args.render_seasons:
    for name in ("spring.webp", "summer.webp", "winter.webp"):
        shutil.copyfile(work / name, root / "web" / name)
blender("export_web.py", "campus-web.blend")
for script in ["pack.py", "bake-lights.py", "south.py", "academic.py"]:
    run(sys.executable, tools / script)
blender("burruss.py")
for name in [
    "campus.bin",
    "seasons.bin",
    "snow.bin",
    "walls.json",
    "lights.bin",
    "map.webp",
    "south.png",
    "shade.png",
]:
    folder = "north" if name == "shade.png" else "combined"
    if args.publish:
        shutil.copyfile(work / folder / name, root / "web" / name)
print(
    "Updated web assets."
    if args.publish
    else "Rebuilt in generated/. Run with --publish to replace web assets."
)
