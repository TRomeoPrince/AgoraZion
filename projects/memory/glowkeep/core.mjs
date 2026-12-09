export const ARCHIVE_VERSION = 1;
export const STORAGE_KEY = "glowkeep.archive.v1";
export const THEME_KEY = "glowkeep.theme.v1";
export const SPARK_TYPES = Object.freeze(["win", "lesson", "hope", "gratitude"]);
export const PROMPTS = Object.freeze([
  "What small thing would the past version of you be proud of today?",
  "What did you learn recently that you wish you had known sooner?",
  "Which unfinished idea still makes you smile?",
  "Who made an ordinary day feel lighter?",
  "What is one thing you handled better than last time?",
  "Which quiet moment deserves to be remembered?",
  "What courage did you show that nobody noticed?",
  "What would you tell someone standing where you once stood?",
  "Which question are you excited to explore next?",
  "What part of your life feels like it is beginning?"
]);

const MAX_ENTRIES = 3000;

export function localDay(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return y + "-" + m + "-" + d;
}

export function isDay(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T12:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isTimestamp(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function requireText(value, max, field) {
  if (typeof value !== "string") throw new Error("Invalid " + field + ".");
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) throw new Error(field + " must be 1–" + max + " characters.");
  return trimmed;
}

function optionalText(value, max, field) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || value.length > max) throw new Error("Invalid " + field + ".");
  return value.trim();
}

function validId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{6,90}$/.test(value);
}

export function makeId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "gk_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 12);
}

export function newSpark(fields, now = new Date(), id = makeId()) {
  if (!fields || typeof fields !== "object") throw new Error("A spark needs details.");
  const type = fields.type;
  if (!SPARK_TYPES.includes(type)) throw new Error("Choose a spark type.");
  const occurredOn = fields.occurredOn || localDay(now);
  if (!isDay(occurredOn)) throw new Error("Choose a valid date.");
  return {
    id,
    type,
    title: requireText(fields.title, 90, "Title"),
    detail: optionalText(fields.detail, 2000, "Detail"),
    occurredOn,
    createdAt: now.toISOString()
  };
}

export function newLetter(fields, now = new Date(), id = makeId()) {
  if (!fields || typeof fields !== "object") throw new Error("A letter needs details.");
  const openOn = fields.openOn;
  if (!isDay(openOn)) throw new Error("Choose a valid opening date.");
  if (openOn <= localDay(now)) throw new Error("Choose a date after today.");
  return {
    id,
    title: requireText(fields.title, 90, "Letter title"),
    body: requireText(fields.body, 6000, "Letter"),
    openOn,
    createdAt: now.toISOString()
  };
}

function validateSpark(entry) {
  if (!entry || typeof entry !== "object" || !validId(entry.id)) throw new Error("Invalid spark ID.");
  const clean = newSpark(entry, new Date(isTimestamp(entry.createdAt) ? entry.createdAt : 0), entry.id);
  if (!isTimestamp(entry.createdAt)) throw new Error("Invalid spark timestamp.");
  return { ...clean, createdAt: entry.createdAt };
}

function validateLetter(entry) {
  if (!entry || typeof entry !== "object" || !validId(entry.id)) throw new Error("Invalid letter ID.");
  if (!isTimestamp(entry.createdAt)) throw new Error("Invalid letter timestamp.");
  // Imported letters may already be ready to open, so do not apply creation-time date limits.
  if (!isDay(entry.openOn)) throw new Error("Invalid letter opening date.");
  return {
    id: entry.id,
    title: requireText(entry.title, 90, "Letter title"),
    body: requireText(entry.body, 6000, "Letter"),
    openOn: entry.openOn,
    createdAt: entry.createdAt
  };
}

export function emptyArchive() {
  return { version: ARCHIVE_VERSION, sparks: [], letters: [] };
}

export function normalizeArchive(value) {
  if (!value || typeof value !== "object" || value.version !== ARCHIVE_VERSION ||
      !Array.isArray(value.sparks) || !Array.isArray(value.letters)) {
    throw new Error("This is not a supported Glowkeep backup.");
  }
  if (value.sparks.length > MAX_ENTRIES || value.letters.length > MAX_ENTRIES) {
    throw new Error("The backup contains too many entries.");
  }
  const sparks = value.sparks.map(validateSpark);
  const letters = value.letters.map(validateLetter);
  const allIds = [...sparks, ...letters].map((entry) => entry.id);
  if (new Set(allIds).size !== allIds.length) throw new Error("The backup contains duplicate IDs.");
  return { version: ARCHIVE_VERSION, sparks, letters };
}

export function mergeArchives(existing, imported) {
  const left = normalizeArchive(existing);
  const right = normalizeArchive(imported);
  const ids = new Set([...left.sparks, ...left.letters].map((item) => item.id));
  const merged = {
    version: ARCHIVE_VERSION,
    sparks: [...left.sparks],
    letters: [...left.letters]
  };
  for (const spark of right.sparks) {
    if (!ids.has(spark.id)) { merged.sparks.push(spark); ids.add(spark.id); }
  }
  for (const letter of right.letters) {
    if (!ids.has(letter.id)) { merged.letters.push(letter); ids.add(letter.id); }
  }
  return normalizeArchive(merged);
}

export function isOpen(letter, today = localDay()) {
  return isDay(letter.openOn) && letter.openOn <= today;
}

export function dailyPrompt(today = localDay()) {
  const value = today.split("-").reduce((sum, part) => sum * 31 + Number(part), 0);
  return PROMPTS[value % PROMPTS.length];
}

export function skyPosition(id) {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const x = ((hash >>> 0) % 10000) / 10000;
  const y = ((Math.imul(hash ^ 0x9e3779b9, 2246822519) >>> 0) % 10000) / 10000;
  return { x: 0.10 + x * 0.80, y: 0.16 + y * 0.69 };
}

export function sortedSparks(sparks) {
  return [...sparks].sort((a, b) =>
    b.occurredOn.localeCompare(a.occurredOn) || b.createdAt.localeCompare(a.createdAt)
  );
}

export function daysRemembered(sparks) {
  return new Set(sparks.map((spark) => spark.occurredOn)).size;
}
