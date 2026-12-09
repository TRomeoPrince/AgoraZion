import test from "node:test";
import assert from "node:assert/strict";
import { appendActivity, describeActivity, normalizeActivity } from "../src/activity.js";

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
