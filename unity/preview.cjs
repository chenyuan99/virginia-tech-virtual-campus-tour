// Keep the original local origin so Walk Together uses the local Worker.
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const weather = require("../api/weather.js");
const types = {
  html: "text/html; charset=utf-8",
  js: "application/javascript",
  css: "text/css",
  wasm: "application/wasm",
  data: "application/octet-stream",
  json: "application/json",
  svg: "image/svg+xml",
  webp: "image/webp",
  woff2: "font/woff2",
  txt: "text/plain",
};
function server(root = __dirname) {
  const files = new Map();
  for (const [prefix, folder] of [
    ["/", "Preview"],
    ["/Build/", "Builds/Campus/Build"],
  ]) {
    const dir = path.join(root, folder);
    if (!fs.existsSync(dir))
      throw Error("Run prepare and Tour / Build web preview first");
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }))
      if (entry.isFile())
        files.set(prefix + entry.name, path.join(dir, entry.name));
  }
  for (const file of [
    "/index.html",
    "/Build/Campus.loader.js",
    "/Build/Campus.data",
    "/Build/Campus.framework.js",
    "/Build/Campus.wasm",
  ])
    if (!files.has(file)) throw Error("Missing preview file " + file);
  return http.createServer((req, res) => {
    const route = req.url.split("?")[0];
    if (route === "/api/weather") {
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (data) => {
        res.setHeader("Content-Type", types.json);
        res.end(JSON.stringify(data));
      };
      return weather(req, res);
    }
    const file = files.get(route === "/" ? "/index.html" : route);
    if (!file) return res.writeHead(404).end();
    res.setHeader(
      "Content-Type",
      types[path.extname(file).slice(1)] || types.data,
    );
    fs.createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  });
}
if (require.main === module)
  server().listen(4397, "127.0.0.1", () =>
    console.log("Unity preview http://127.0.0.1:4397/"),
  );
module.exports = server;
