// Stamp the exported HTML only. A source file cannot contain its own commit ID.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "..");

function version() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA;
  const revision = /^[a-f0-9]{40}$/i.test(sha) ? sha : "HEAD";
  try {
    const [date, hash] = execFileSync("git", ["log", "-1", "--format=%cs %H", revision], {
      cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).trim().split(" ");
    return date.replaceAll("-", ".") + "." + hash.slice(-4);
  } catch {
    // A deployment may include the SHA but no Git history.
    if (revision === "HEAD") return "";
    return new Date().toISOString().slice(0, 10).replaceAll("-", ".") + "." + sha.slice(-4);
  }
}

const build = version();
function stamp(html) {
  if (!build) return html;
  return html.replace(/(<small id="buildVersion">)[^<]*(<\/small>)/, `$1${build}$2`);
}
module.exports = stamp;

if (require.main === module) {
  const output = path.join(root, "dist", "web");
  fs.cpSync(path.join(root, "web"), output, { recursive: true });
  const page = path.join(output, "index.html");
  fs.writeFileSync(page, stamp(fs.readFileSync(page, "utf8")));
  console.log("Built dist/web", build);
}
