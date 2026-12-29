from pathlib import Path
import base64, json, subprocess

d = Path(__file__).resolve().parent.parent / "web"


def url(f, kind):
    return "data:" + kind + ";base64," + base64.b64encode((d / f).read_bytes()).decode()


html = (d / "index.html").read_text()
try:
    date, commit = subprocess.check_output(
        ["git", "log", "-1", "--format=%cs %H"], cwd=d, text=True, stderr=subprocess.DEVNULL
    ).split()
except (OSError, subprocess.CalledProcessError):
    pass  # Keep any label already present in a downloaded archive.
else:
    build = date.replace("-", ".") + "." + commit[-4:]
    html = html.replace('<small id="buildVersion"></small>', f'<small id="buildVersion">{build}</small>')
css = (d / "style.css").read_text()
for font in d.glob("*.woff2"):
    css = css.replace(font.name, url(font.name, "font/woff2"))
for cover in ("hero.webp", "spring.webp", "summer.webp", "winter.webp"):
    css = css.replace(cover, url(cover, "image/webp"))
html = html.replace(
    '<link rel="stylesheet" href="style.css">', "<style>" + css + "</style>"
).replace("map.webp", url("map.webp", "image/webp"))
js = (d / "game.js").read_text()
obj = {
    k: url(k, m)
    for k, m in [
        ("campus.bin", "application/octet-stream"),
        ("lights.bin", "application/octet-stream"),
        ("seasons.bin", "application/octet-stream"),
        ("snow.bin", "application/octet-stream"),
        ("shade.png", "image/png"),
        ("south.png", "image/png"),
        ("walls.json", "application/json"),
        ("raster.wasm", "application/wasm"),
    ]
}
html = html.replace(
    '<script src="sky.js"></script>',
    "<script>" + (d / "sky.js").read_text() + "</script>",
)
html = html.replace(
    '<script src="world.js"></script>',
    "<script>window.files="
    + json.dumps(obj)
    + "</script><script>"
    + (d / "world.js").read_text()
    + "</script>",
)
for script in ("seasons.js", "progress.js", "snow.js", "weather.js", "motion.js", "walkers.js", "together.js", "minimap.js"):
    html = html.replace(
        f'<script src="{script}"></script>',
        "<script>" + (d / script).read_text() + "</script>",
    )
html = html.replace(
    '<script src="game.js"></script>', "<script>" + js + "</script>"
).replace("leaf.svg", url("leaf.svg", "image/svg+xml"))
html = html.replace(
    "</html>",
    "<!--\n"
    + "\n".join(p.read_text() for p in d.glob("*-license.txt"))
    + "\n-->\n</html>",
)
(d.parent / "Virtual Campus Tour.html").write_text(html)
