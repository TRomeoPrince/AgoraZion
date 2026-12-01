// Dependency-free, local-only static server for previewing CONTINUUM.
import http from "node:http";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const mime = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8", ".png": "image/png",
  ".ico": "image/x-icon"
};
const port = Number(process.env.PORT) || 4173;

http.createServer(async (req, res) => {
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "Allow": "GET, HEAD" }); res.end("Method not allowed"); return;
    }
    const url = new URL(req.url, "http://localhost");
    const requested = decodeURIComponent(url.pathname);
    const segments = requested.split("/").filter(Boolean);
    if (segments.some(segment => segment === ".git" || segment === "node_modules" || /^\.env(?:\..*)?$/i.test(segment))) {
      res.writeHead(403); res.end("Forbidden"); return;
    }
    const resolved = path.resolve(root, "." + requested);
    if (!(resolved === root || resolved.startsWith(root + path.sep))) {
      res.writeHead(403); res.end("Forbidden"); return;
    }
    let file = resolved;
    if ((await stat(file)).isDirectory()) file = path.join(file, "index.html");
    const data = await readFile(file);
    res.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-cache",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Permissions-Policy": "geolocation=(), microphone=(), camera=()"
    });
    res.end(data);
  } catch {
    res.writeHead(404); res.end("Not found");
  }
}).listen(port, "127.0.0.1", () => {
  console.log("CONTINUUM → http://127.0.0.1:" + port);
});
