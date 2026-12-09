import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { isTheme } from "../src/themes.js";

const source = fs.readFileSync(new URL("../src/workspace-bridge.js", import.meta.url), "utf8")
  .replace(/^import .*$/m, "")
  .replace(/^export function /gm, "function ")
  .replace("export { embedded };", "");

function boot() {
  const listeners = {};
  const dispatched = [];
  const parentMessages = [];
  const parent = { postMessage(message, targetOrigin) { parentMessages.push({ message, targetOrigin }); } };
  const root = { dataset: {} };
  const window = {
    parent,
    addEventListener(type, callback) { listeners[type] = callback; },
    dispatchEvent(event) { dispatched.push(event); }
  };
  const location = { search: "?embed=1", origin: "https://agora.example", pathname: "/continuum/index.html" };
  const sandbox = {
    window, location, isTheme, document: { documentElement: root },
    URLSearchParams,
    CustomEvent: function CustomEvent(type, options) { this.type = type; this.detail = options.detail; }
  };
  vm.runInNewContext(source + '\nthis.__publishWorkspaceActivity = publishWorkspaceActivity;', sandbox);
  return { listeners, dispatched, parentMessages, parent, root, window, publishWorkspaceActivity: sandbox.__publishWorkspaceActivity };
}

test("same-origin workspace bridge announces readiness to its exact parent origin", () => {
  const app = boot();
  assert.equal(app.parentMessages.length, 1);
  assert.equal(app.parentMessages[0].targetOrigin, "https://agora.example");
  assert.equal(app.parentMessages[0].message.type, "agora:workspace-ready");
});

test("appearance event publishes the selected theme and complete shared token payload", () => {
  const app = boot();
  const tokens = { canvas: "#faf8f3", accent: "#ad7844", radius: "18px" };
  app.listeners.message({
    origin: "https://agora.example",
    source: app.parent,
    data: { type: "agora:theme", theme: "little-universe-light", tokens }
  });
  assert.equal(app.root.dataset.theme, "agora-little-universe-light");
  assert.equal(app.window.__agoraThemeTokens.canvas, "#faf8f3");
  assert.deepEqual(JSON.parse(JSON.stringify(app.dispatched[0].detail)), {
    theme: "little-universe-light", tokens
  });
});

test("rejects messages from other origins, other windows and unknown themes", () => {
  const app = boot();
  const message = { type: "agora:theme", theme: "dark", tokens: { canvas: "#000" } };
  app.listeners.message({ origin: "https://attacker.example", source: app.parent, data: message });
  app.listeners.message({ origin: "https://agora.example", source: {}, data: message });
  app.listeners.message({
    origin: "https://agora.example", source: app.parent,
    data: { ...message, theme: "unknown" }
  });
  assert.equal(app.window.__agoraTheme, undefined);
  assert.equal(app.dispatched.length, 0);
});

test("workspace activity bridge publishes only a generic same-origin update signal", () => {
  const app = boot();
  app.publishWorkspaceActivity();
  assert.equal(app.parentMessages.length, 2);
  assert.equal(app.parentMessages[1].targetOrigin, "https://agora.example");
  assert.deepEqual(JSON.parse(JSON.stringify(app.parentMessages[1].message)), {
    type: "agora:workspace-activity", version: 1, action: "updated"
  });
});


test("workspace bridge source keeps record-open requests separate from context publication", () => {
  assert.match(source, /agora:workspace-context/);
  assert.match(source, /event\.source !== window\.parent/);
});
