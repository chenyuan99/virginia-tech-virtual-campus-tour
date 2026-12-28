// Dependency-free local preview with the same weather route as production.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const weather = require("../api/weather.js");
const stamp = require("./build-version.cjs");
const types = {
  html: "text/html; charset=utf-8",
  js: "application/javascript",
  css: "text/css",
  json: "application/json",
  wasm: "application/wasm",
  svg: "image/svg+xml",
  png: "image/png",
  webp: "image/webp",
  woff2: "font/woff2",
  txt: "text/plain",
};
const root = path.resolve(__dirname, "../web");
const files = new Set(
  fs
    .readdirSync(root, { withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => "/" + f.name),
);
http
  .createServer(async (req, res) => {
    let route = req.url.split("?")[0];
    if (route === "/api/weather") {
      res.status = (code) => {
        res.statusCode = code;
        return res;
      };
      res.json = (value) => {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(value));
      };
      return weather(req, res);
    }
    if (route === "/") route = "/index.html";
    if (!files.has(route)) return res.writeHead(404).end();
    res.setHeader(
      "Content-Type",
      types[route.split(".").pop()] || "application/octet-stream",
    );
    if (route === "/index.html")
      return res.end(stamp(fs.readFileSync(path.join(root, route), "utf8")));
    fs.createReadStream(path.join(root, route))
      .on("error", () => res.destroy())
      .pipe(res);
  })
  .listen(4397, "127.0.0.1", () =>
    console.log("Campus tour at http://127.0.0.1:4397/"),
  );
