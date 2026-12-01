import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyArchive, localDay, isDay, newSpark, newLetter,
  normalizeArchive, mergeArchives, isOpen, skyPosition,
  dailyPrompt, sortedSparks, daysRemembered
} from "../core.mjs";

const NOW = new Date("2026-12-01T10:00:00Z");
const first = () => newSpark(
  { type: "win", title: "  shipped something  ", detail: "a little progress", occurredOn: "2026-12-01" },
  NOW,
  "spark_first"
);
const letter = () => newLetter(
  { title: "Dear future me", body: "Keep going.", openOn: "2027-01-01" },
  NOW,
  "letter_first"
);

test("empty archive uses version 1", () => {
  assert.deepEqual(emptyArchive(), { version: 1, sparks: [], letters: [] });
});

test("validates real calendar days, including leap years", () => {
  assert.equal(isDay("2024-02-29"), true);
  assert.equal(isDay("2025-02-29"), false);
  assert.equal(isDay("2026-02-31"), false);
  assert.equal(isDay("2026-12-01"), true);
});

test("spark trims title and preserves content", () => {
  const spark = first();
  assert.equal(spark.title, "shipped something");
  assert.equal(spark.detail, "a little progress");
  assert.equal(spark.type, "win");
  assert.equal(spark.occurredOn, "2026-12-01");
});

test("spark rejects unsupported types and oversized data", () => {
  assert.throws(() => newSpark({ type: "other", title: "hello" }, NOW), /type/i);
  assert.throws(() => newSpark({ type: "win", title: "a".repeat(91) }, NOW), /Title/);
  assert.throws(() => newSpark({ type: "win", title: "hello", detail: "z".repeat(2001) }, NOW), /Detail/);
});

test("future letter opens based on local day comparison", () => {
  const item = letter();
  assert.equal(isOpen(item, "2026-12-31"), false);
  assert.equal(isOpen(item, "2027-01-01"), true);
  assert.throws(() => newLetter({ title: "today", body: "hi", openOn: "2026-12-01" }, NOW), /after today/);
});

test("backup normalization rejects broken data and duplicate IDs", () => {
  assert.deepEqual(normalizeArchive({ version: 1, sparks: [first()], letters: [letter()] }).sparks.length, 1);
  assert.throws(() => normalizeArchive({ version: 9, sparks: [], letters: [] }), /not a supported/);
  assert.throws(() => normalizeArchive({ version: 1, sparks: [first(), first()], letters: [] }), /duplicate/);
  assert.throws(() => normalizeArchive({ version: 1, sparks: [{ ...first(), id: "<script>" }], letters: [] }), /ID/);
});

test("import merges safely without deleting existing entries", () => {
  const original = { version: 1, sparks: [first()], letters: [] };
  const incoming = { version: 1, sparks: [first()], letters: [letter()] };
  const merged = mergeArchives(original, incoming);
  assert.equal(merged.sparks.length, 1);
  assert.equal(merged.letters.length, 1);
});

test("the constellation position remains stable and bounded", () => {
  const pos = skyPosition("spark_first");
  assert.deepEqual(pos, skyPosition("spark_first"));
  assert.ok(pos.x >= 0.10 && pos.x <= 0.90);
  assert.ok(pos.y >= 0.16 && pos.y <= 0.85);
});

test("daily prompts are deterministic", () => {
  assert.equal(dailyPrompt("2026-12-01"), dailyPrompt("2026-12-01"));
  assert.equal(typeof dailyPrompt("2026-12-01"), "string");
});

test("journal sorting and day counts", () => {
  const old = { ...first(), id: "spark_old", occurredOn: "2026-11-01" };
  assert.equal(sortedSparks([old, first()])[0].id, "spark_first");
  assert.equal(daysRemembered([old, first(), first()]), 2);
});

test("local day is a stable YYYY-MM-DD value", () => {
  assert.match(localDay(new Date("2026-12-01T12:00:00Z")), /^\d{4}-\d{2}-\d{2}$/);
});
