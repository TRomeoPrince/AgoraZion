import test from "node:test";
import assert from "node:assert/strict";
import { appendActivity, describeActivity, filterActivity, normalizeActivity, summarizeActivity } from "../src/activity.js";

test("normalizes only approved connected workspace activity routes", () => {
  const at = "2026-12-09T08:00:00.000Z";
  const clean = normalizeActivity([
    { id: "ok", kind: "workspace", action: "updated", subject: "CONTINUUM", workspace: "engineering", at },
    { id: "bad", kind: "workspace", action: "updated", subject: "Private", workspace: "unknown", at }
  ]);
  assert.equal(clean.length, 1);
  assert.equal(clean[0].workspace, "engineering");
  assert.equal(clean[0].subject, "CONTINUUM");
  assert.equal(describeActivity(clean[0]), "CONTINUUM was updated");
});

test("coalesces repeated updates from the same workspace without record details", () => {
  const first = { kind: "workspace", action: "updated", subject: "PRINCE OS", workspace: "prince-os", at: "2026-12-09T08:00:00.000Z" };
  const second = { ...first, at: "2026-12-09T08:03:00.000Z" };
  const log = appendActivity([], [first, second], () => "test");
  assert.equal(log.length, 1);
  assert.equal(log[0].workspace, "prince-os");
  assert.equal(log[0].detail, "");
  assert.equal(describeActivity(log[0]), "PRINCE OS was updated");
});

test("rejects workspace activity entries without an allowed workspace route", () => {
  const clean = normalizeActivity([
    { kind: "workspace", action: "updated", subject: "Unknown", workspace: "settings", at: "2026-12-09T08:00:00.000Z" }
  ]);
  assert.deepEqual(clean, []);
});


test("filters activity by workspace and time window without mutating its source", () => {
  const log = normalizeActivity([
    { id: "a", kind: "workspace", action: "updated", subject: "CONTINUUM", workspace: "engineering", at: "2026-12-08T08:00:00.000Z" },
    { id: "b", kind: "workspace", action: "updated", subject: "LUMEN", workspace: "lumen", at: "2026-11-01T08:00:00.000Z" }
  ]);
  const before = JSON.stringify(log);
  const filtered = filterActivity(log, { workspace: "engineering", range: "7d", now: Date.parse("2026-12-09T08:00:00.000Z") });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].workspace, "engineering");
  assert.equal(JSON.stringify(log), before);
});

test("summarizes total and per-workspace activity with latest timestamps", () => {
  const summary = summarizeActivity([
    { id: "a", kind: "workspace", action: "updated", subject: "LUMEN", workspace: "lumen", at: "2026-12-08T08:00:00.000Z" },
    { id: "b", kind: "workspace", action: "updated", subject: "LUMEN", workspace: "lumen", at: "2026-12-09T08:00:00.000Z" },
    { id: "c", kind: "workspace", action: "updated", subject: "CONTINUUM", workspace: "engineering", at: "2026-12-07T08:00:00.000Z" }
  ]);
  assert.equal(summary.total, 3);
  assert.equal(summary.byWorkspace.lumen.count, 2);
  assert.equal(summary.byWorkspace.lumen.latest, "2026-12-09T08:00:00.000Z");
  assert.equal(summary.byWorkspace.engineering.count, 1);
});
