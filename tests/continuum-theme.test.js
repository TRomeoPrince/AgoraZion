import test from "node:test";
import assert from "node:assert/strict";
import { applyEchoTheme, isEchoTheme } from "../continuum/src/theme.js";

function makeRoot() {
  const properties = new Map();
  return {
    attributes: {},
    style: {
      colorScheme: "",
      setProperty(name, value) { properties.set(name, value); },
      getPropertyValue(name) { return properties.get(name) || ""; }
    },
    setAttribute(name, value) { this.attributes[name] = value; },
    properties
  };
}

test("CONTINUUM accepts every Echo appearance", () => {
  for (const theme of ["light", "dark", "continuum-light", "continuum-dark", "little-universe-light", "little-universe-dark"]) {
    assert.equal(isEchoTheme(theme), true);
  }
  assert.equal(isEchoTheme("unrecognized-theme"), false);
});

test("CONTINUUM applies the exact Echo palette and typography tokens", () => {
  const root = makeRoot();
  const tokens = {
    canvas: "#faf8f3",
    surface: "#ffffff",
    surfaceSoft: "#f5f0e7",
    ink: "#222c3e",
    muted: "#68768a",
    softInk: "#526076",
    border: "#e7ded1",
    nav: "#f7f1e8",
    navActive: "#eee2d1",
    accent: "#ad7844",
    accentHover: "#8c6136",
    accentSoft: "#f3e7d8",
    lime: "#ad7844",
    shadow: "0 12px 38px rgba(35,36,47,.07)",
    fontBody: '"DM Sans",system-ui,sans-serif',
    fontHeadline: 'Georgia,"Times New Roman",serif',
    colorScheme: "light",
    hero: { brandDeep: "#1c2943", brandMid: "#28354a", heroMuted: "#e4d4bf" }
  };

  assert.equal(applyEchoTheme(root, "little-universe-light", tokens), true);
  assert.equal(root.attributes["data-theme"], "agora-little-universe-light");
  assert.equal(root.style.getPropertyValue("--bg"), "#faf8f3");
  assert.equal(root.style.getPropertyValue("--accent"), "#ad7844");
  assert.equal(root.style.getPropertyValue("--headline"), 'Georgia,"Times New Roman",serif');
  assert.equal(root.style.getPropertyValue("--brand-deep"), "#1c2943");
  assert.equal(root.style.colorScheme, "light");
});

test("invalid theme values and unsafe CSS tokens are rejected", () => {
  const root = makeRoot();
  assert.equal(applyEchoTheme(root, "not-a-theme", { canvas: "#fff" }), false);
  assert.equal(root.attributes["data-theme"], undefined);

  assert.equal(applyEchoTheme(root, "dark", {
    canvas: "url(https://bad.example/image)",
    accent: "#aabbcc"
  }), true);
  assert.equal(root.style.getPropertyValue("--bg"), "");
  assert.equal(root.style.getPropertyValue("--accent"), "#aabbcc");
});
