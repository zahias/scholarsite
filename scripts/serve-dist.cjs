// Serves dist/public as a single-page app (unknown paths get index.html), for
// the visual tests. API calls are not served, so pages render their logged-out,
// no-data state. Usage: node scripts/serve-dist.cjs [port]
const http = require("http");
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..", "dist", "public");
const port = Number(process.argv[2] || 4173);
const types = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".json": "application/json" };
http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split("?")[0]));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, "index.html");
  res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
}).listen(port, () => console.log("serving dist/public on " + port));
