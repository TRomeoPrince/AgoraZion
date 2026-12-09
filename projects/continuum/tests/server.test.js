import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 4187;
const SERVER_FILE = fileURLToPath(new URL("../server.js", import.meta.url));
const SERVER_DIR = dirname(SERVER_FILE);

function request(path) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: "127.0.0.1", port: PORT, path }, res => {
      const chunks = [];
      res.on("data", part => chunks.push(part));
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString() }));
    }).on("error", reject);
  });
}

test("local server serves the actual app and returns 404 for missing files", async t => {
  const child = spawn(process.execPath, [SERVER_FILE], { cwd: SERVER_DIR, env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "pipe", "pipe"] });
  t.after(() => child.kill());
  await Promise.race([
    once(child.stdout, "data"),
    new Promise((_, reject) => setTimeout(() => reject(new Error("Static server did not start")), 6000))
  ]);
  const index = await request("/");
  assert.equal(index.status, 200);
  assert.match(index.body, /CONTINUUM/);
  assert.match(index.body, /src\/app\.js/);
  const script = await request("/src/app.js");
  assert.equal(script.status, 200);
  assert.match(script.headers["content-type"], /text\/javascript/);
  const missing = await request("/nothing-here");
  assert.equal(missing.status, 404);
  const forbidden = await request("/.git/config");
  assert.equal(forbidden.status, 403);
  const env = await request("/.env");
  assert.equal(env.status, 403);
  assert.equal(index.headers["x-frame-options"], "DENY");
  assert.equal(index.headers["referrer-policy"], "no-referrer");
});
