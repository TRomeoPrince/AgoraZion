import {
  ARCHIVE_VERSION, STORAGE_KEY, THEME_KEY, SPARK_TYPES,
  localDay, newSpark, newLetter, emptyArchive, normalizeArchive,
  mergeArchives, isOpen, skyPosition, sortedSparks, daysRemembered, dailyPrompt, makeId
} from "./core.mjs";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const TYPE_LABELS = { win: "Little win", lesson: "Lesson learned", hope: "A hope", gratitude: "Gratitude" };
let state = emptyArchive();
let canWrite = true;
let activeFilter = "all";
let searchTerm = "";
let toastTimer = null;
let skyPoints = [];
let hoveredStar = -1;
let skyIsVisible = true;

function notice(message, isError = false) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.toggle("error", isError);
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3800);
}

function loadArchive() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    state = stored ? normalizeArchive(JSON.parse(stored)) : emptyArchive();
  } catch (error) {
    state = emptyArchive();
    canWrite = false;
    setTimeout(() => notice("Your saved archive could not be read. It has not been overwritten.", true), 350);
    console.error("Glowkeep could not read local archive:", error);
  }
}

function saveArchive(next, successText) {
  if (!canWrite) {
    notice("Saving is paused to protect an unreadable archive in this browser.", true);
    return false;
  }
  try {
    const cleaned = normalizeArchive(next);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
    state = cleaned;
    renderAll();
    if (successText) notice(successText);
    return true;
  } catch (error) {
    notice("Unable to save in this browser. Please check storage permissions and space.", true);
    console.error("Glowkeep save failed:", error);
    return false;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function formatDay(day) {
  if (!day) return "";
  return new Intl.DateTimeFormat(undefined, { day: "numeric", month: "short", year: "numeric" }).format(new Date(day + "T12:00:00"));
}

function twoDigits(number) {
  return String(number).padStart(2, "0");
}

function renderStats() {
  $("#stat-sparks").textContent = twoDigits(state.sparks.length);
  $("#stat-days").textContent = twoDigits(daysRemembered(state.sparks));
  $("#stat-letters").textContent = twoDigits(state.letters.length);
  $("#sky-live-count").textContent = twoDigits(state.sparks.length) + " / ∞";
}

function renderJournal() {
  const grid = $("#journal-grid");
  grid.replaceChildren();
  const matches = sortedSparks(state.sparks).filter((spark) =>
    (activeFilter === "all" || spark.type === activeFilter) &&
    (spark.title + " " + spark.detail).toLocaleLowerCase().includes(searchTerm)
  );
  for (const spark of matches) {
    const card = element("button", "spark-card");
    card.type = "button";
    card.dataset.type = spark.type;
    card.setAttribute("aria-label", "Read " + spark.title + ", " + TYPE_LABELS[spark.type]);
    const top = element("span", "spark-top");
    top.append(element("span", "spark-dot"), document.createTextNode(TYPE_LABELS[spark.type]));
    const heading = element("h3", "", spark.title);
    const preview = element("span", "spark-preview", spark.detail || "A moment worth keeping.");
    const bottom = element("span", "spark-bottom");
    bottom.append(element("span", "", formatDay(spark.occurredOn)), element("span", "", "↗"));
    card.append(top, heading, preview, bottom);
    card.addEventListener("click", () => showSpark(spark.id));
    grid.append(card);
  }
  const empty = $("#journal-empty");
  empty.hidden = matches.length > 0;
  if (state.sparks.length > 0) {
    empty.querySelector("h3").textContent = "Nothing here just yet.";
    empty.querySelector("p").textContent = "Try a different word or category, or make a new moment.";
  } else {
    empty.querySelector("h3").textContent = "Every sky starts with one spark.";
    empty.querySelector("p").textContent = "Your moments don't have to be monumental. Start with something small.";
  }
}

function renderLetters() {
  const grid = $("#letters-grid");
  grid.replaceChildren();
  const ordered = [...state.letters].sort((a, b) => a.openOn.localeCompare(b.openOn));
  for (const letter of ordered) {
    const opened = isOpen(letter);
    const card = element("button", "letter-card" + (opened ? " ready" : ""));
    card.type = "button";
    card.setAttribute("aria-label", (opened ? "Read letter: " : "Sealed letter: ") + letter.title);
    card.append(
      element("span", "letter-icon", opened ? "✉" : "✧"),
      element("span", "letter-status", opened ? "Ready to open" : "Sealed with care"),
      element("h3", "", letter.title),
      element("span", "letter-open", (opened ? "Opened for you " : "To open ") + formatDay(letter.openOn) + " ↗")
    );
    card.addEventListener("click", () => showLetter(letter.id));
    grid.append(card);
  }
  $("#letters-empty").hidden = state.letters.length > 0;
}

function renderAll() {
  renderStats();
  renderJournal();
  renderLetters();
  renderSky();
}

function minTomorrow() {
  const now = new Date();
  now.setDate(now.getDate() + 1);
  return localDay(now);
}

function showDialog(selector) {
  const dialog = $(selector);
  if (!dialog.open) dialog.showModal();
}

function closeDialog(dialog) {
  if (dialog && dialog.open) dialog.close();
}

function openSparkForm(spark = null) {
  const form = $("#spark-form");
  form.reset();
  $("#spark-error").hidden = true;
  $("#spark-id").value = spark && spark.id ? spark.id : "";
  $("#spark-type").value = spark && SPARK_TYPES.includes(spark.type) ? spark.type : "win";
  $("#spark-title").value = spark && spark.title ? spark.title : "";
  $("#spark-detail").value = spark && spark.detail ? spark.detail : "";
  $("#spark-date").value = spark && spark.occurredOn ? spark.occurredOn : localDay();
  $("#spark-dialog-heading").innerHTML = spark && spark.id ? "Edit your <em>spark.</em>" : "A new <em>spark.</em>";
  $("#save-spark").textContent = spark && spark.id ? "Save changes ↗" : "Keep this spark ↗";
  showDialog("#spark-dialog");
  $("#spark-title").focus();
}

function submitSpark(event) {
  event.preventDefault();
  const id = $("#spark-id").value;
  const old = id ? state.sparks.find((spark) => spark.id === id) : null;
  if (id && !old) return notice("This spark could not be found.", true);
  try {
    const spark = newSpark({
      type: $("#spark-type").value,
      title: $("#spark-title").value,
      detail: $("#spark-detail").value,
      occurredOn: $("#spark-date").value
    }, new Date(), old ? old.id : makeId());
    if (old) spark.createdAt = old.createdAt;
    const next = { ...state, sparks: old ? state.sparks.map((item) => item.id === old.id ? spark : item) : [...state.sparks, spark] };
    if (saveArchive(next, old ? "Your moment has been updated." : "One more star in your sky. ✳")) {
      closeDialog($("#spark-dialog"));
    }
  } catch (error) {
    const msg = $("#spark-error");
    msg.textContent = error.message;
    msg.hidden = false;
  }
}

function openLetterForm() {
  $("#letter-form").reset();
  $("#letter-error").hidden = true;
  $("#letter-date").min = minTomorrow();
  $("#letter-date").value = minTomorrow();
  showDialog("#letter-dialog");
  $("#letter-title").focus();
}

function submitLetter(event) {
  event.preventDefault();
  try {
    const letter = newLetter({
      title: $("#letter-title").value,
      body: $("#letter-body").value,
      openOn: $("#letter-date").value
    });
    if (saveArchive({ ...state, letters: [...state.letters, letter] }, "Your letter is sealed for later. ✉")) {
      closeDialog($("#letter-dialog"));
    }
  } catch (error) {
    const msg = $("#letter-error");
    msg.textContent = error.message;
    msg.hidden = false;
  }
}

function detailButton(label, className, handler) {
  const button = element("button", className, label);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function showSpark(id) {
  const spark = state.sparks.find((item) => item.id === id);
  if (!spark) return;
  $("#detail-eyebrow").textContent = TYPE_LABELS[spark.type].toUpperCase();
  $("#detail-mark").textContent = spark.type === "gratitude" ? "♥" : spark.type === "lesson" ? "✧" : "✳";
  $("#detail-title").textContent = spark.title;
  $("#detail-date").textContent = formatDay(spark.occurredOn);
  $("#detail-body").textContent = spark.detail || "A moment you chose to remember.";
  const actions = $("#detail-actions");
  actions.replaceChildren();
  actions.append(detailButton("Edit this moment", "button secondary", () => {
    closeDialog($("#detail-dialog"));
    openSparkForm(spark);
  }));
  actions.append(detailButton("Delete", "danger-button", () => {
    if (!window.confirm("Delete this moment? This cannot be undone.")) return;
    if (saveArchive({ ...state, sparks: state.sparks.filter((item) => item.id !== spark.id) }, "Moment removed.")) {
      closeDialog($("#detail-dialog"));
    }
  }));
  showDialog("#detail-dialog");
}

function showLetter(id) {
  const letter = state.letters.find((item) => item.id === id);
  if (!letter) return;
  const opened = isOpen(letter);
  $("#detail-eyebrow").textContent = opened ? "A LETTER FROM YOUR PAST SELF" : "STILL WAITING FOR ITS DAY";
  $("#detail-mark").textContent = opened ? "✉" : "✧";
  $("#detail-title").textContent = letter.title;
  $("#detail-date").textContent = (opened ? "Opened " : "To open ") + formatDay(letter.openOn);
  $("#detail-body").textContent = opened ? letter.body : "Some words are still on their way. Come back on " + formatDay(letter.openOn) + ".";
  const actions = $("#detail-actions");
  actions.replaceChildren();
  actions.append(detailButton("Delete letter", "danger-button", () => {
    if (!window.confirm("Permanently delete this letter? This cannot be undone.")) return;
    if (saveArchive({ ...state, letters: state.letters.filter((item) => item.id !== letter.id) }, "Letter removed.")) {
      closeDialog($("#detail-dialog"));
    }
  }));
  showDialog("#detail-dialog");
}

async function importBackup(event) {
  const file = event.target.files && event.target.files[0];
  event.target.value = "";
  if (!file) return;
  if (file.size > 2_000_000) return notice("That backup exceeds the 2 MB import limit.", true);
  try {
    const input = normalizeArchive(JSON.parse(await file.text()));
    const merged = mergeArchives(state, input);
    const added = merged.sparks.length + merged.letters.length - state.sparks.length - state.letters.length;
    if (added === 0) return notice("Nothing new to import. Your archive is unchanged.");
    if (saveArchive(merged, "Imported " + added + " new " + (added === 1 ? "memory." : "memories."))) {
      $("#journal").scrollIntoView({ behavior: "smooth", block: "start" });
    }
  } catch (error) {
    notice(error instanceof SyntaxError ? "This file is not valid JSON." : "Import stopped: " + error.message, true);
  }
}

function exportBackup() {
  try {
    const backup = { ...normalizeArchive(state), exportedAt: new Date().toISOString(), application: "Glowkeep" };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "glowkeep-backup-" + localDay() + ".json";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    notice("Your backup is ready. Keep it somewhere safe.");
  } catch {
    notice("Unable to create a backup from this archive.", true);
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const button = $("#theme-toggle");
  const night = theme === "night";
  button.setAttribute("aria-label", night ? "Switch to light theme" : "Switch to night theme");
  button.setAttribute("title", night ? "Light theme" : "Night theme");
  button.innerHTML = night
    ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>'
    : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M20 15.3A8.5 8.5 0 0 1 8.7 4a8.5 8.5 0 1 0 11.3 11.3Z"/></svg>';
  renderSky();
}

function readTheme() {
  try { return localStorage.getItem(THEME_KEY) === "night" ? "night" : "light"; }
  catch { return "light"; }
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "night" ? "light" : "night";
  try { localStorage.setItem(THEME_KEY, next); }
  catch { notice("Theme cannot be remembered in this browser.", true); }
  applyTheme(next);
}

function starPalette() {
  const css = getComputedStyle(document.documentElement);
  const color = (name) => css.getPropertyValue("--" + name).trim();
  return { win: color("win"), lesson: color("lesson"), hope: color("hope"), gratitude: color("gratitude"), sage: color("sage"), paper: color("panel") };
}

function drawSky() {
  const canvas = $("#star-canvas");
  const box = canvas.getBoundingClientRect();
  if (!box.width || !box.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const pixelWidth = Math.round(box.width * dpr);
  const pixelHeight = Math.round(box.height * dpr);
  if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const width = box.width, height = box.height;
  ctx.clearRect(0, 0, width, height);
  const color = starPalette();
  const night = document.documentElement.dataset.theme === "night";
  const t = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : Date.now() / 1200;

  // Faint hand-drawn guides to suggest a sky chart, never implying stored data.
  ctx.strokeStyle = night ? "rgba(200,222,221,.085)" : "rgba(96,126,104,.11)";
  ctx.lineWidth = 1;
  for (const radius of [55, 103, 158, 222]) {
    ctx.beginPath();
    ctx.ellipse(width * .5, height * .49, radius, radius * .74, -.13, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(width * .5, 0); ctx.lineTo(width * .5, height);
  ctx.moveTo(0, height * .49); ctx.lineTo(width, height * .49);
  ctx.stroke();

  // Decoration is deliberately separate from the user's actual saved stars.
  for (let i = 0; i < 36; i++) {
    const pt = skyPosition("decorative-" + i);
    const x = pt.x * width, y = pt.y * height;
    ctx.globalAlpha = .16 + .10 * Math.sin(i * 2.4 + t);
    ctx.fillStyle = night ? "#e7f2ee" : "#6e947e";
    ctx.beginPath(); ctx.arc(x, y, i % 9 === 0 ? 1.7 : 1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;

  skyPoints = sortedSparks(state.sparks).slice(0, 160).map((item, index) => {
    const point = skyPosition(item.id);
    return { x: point.x * width, y: point.y * height, item, index };
  });
  if (skyPoints.length > 1) {
    ctx.strokeStyle = night ? "rgba(203,229,209,.28)" : "rgba(87,133,101,.24)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    skyPoints.forEach((point, index) => {
      if (index === 0) ctx.moveTo(point.x, point.y);
      else ctx.lineTo(point.x, point.y);
    });
    ctx.stroke();
  }
  for (const point of skyPoints) {
    const hover = hoveredStar >= 0 && point.index === hoveredStar;
    const pulse = 1 + .1 * Math.sin(t + point.index * 1.73);
    const radius = (hover ? 7.5 : 4.1) * pulse;
    const gradient = ctx.createRadialGradient(point.x, point.y, 1, point.x, point.y, hover ? 32 : 23);
    gradient.addColorStop(0, color[point.item.type] + (night ? "bb" : "aa"));
    gradient.addColorStop(1, color[point.item.type] + "00");
    ctx.fillStyle = gradient;
    ctx.beginPath(); ctx.arc(point.x, point.y, hover ? 32 : 23, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = color[point.item.type];
    ctx.beginPath(); ctx.arc(point.x, point.y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = color[point.item.type];
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(point.x - radius - 6, point.y); ctx.lineTo(point.x + radius + 6, point.y);
    ctx.moveTo(point.x, point.y - radius - 6); ctx.lineTo(point.x, point.y + radius + 6);
    ctx.stroke();
    ctx.fillStyle = night ? "#243a42" : "#fffef9";
    ctx.beginPath(); ctx.arc(point.x, point.y, hover ? 2.8 : 1.7, 0, Math.PI * 2); ctx.fill();
  }
  const point = skyPoints.find((target) => target.index === hoveredStar);
  if (point) {
    const title = point.item.title.length > 27 ? point.item.title.slice(0, 26) + "…" : point.item.title;
    ctx.font = "600 12px Segoe UI, sans-serif";
    const labelWidth = Math.min(width - 18, ctx.measureText(title).width + 22);
    const labelX = Math.min(Math.max(9, point.x - labelWidth / 2), width - labelWidth - 9);
    const labelY = point.y < 60 ? point.y + 20 : point.y - 43;
    ctx.fillStyle = night ? "#e3eee8" : "#2d4b3a";
    ctx.beginPath();
    ctx.roundRect(labelX, labelY, labelWidth, 28, 6); ctx.fill();
    ctx.fillStyle = night ? "#23352d" : "#fff";
    ctx.fillText(title, labelX + 11, labelY + 18);
  }
}

function renderSky() {
  $("#sky-empty").hidden = state.sparks.length > 0;
  $("#sky-hint").hidden = state.sparks.length === 0;
  drawSky();
}

function skyNearest(event) {
  const rect = $("#star-canvas").getBoundingClientRect();
  const x = event.clientX - rect.left, y = event.clientY - rect.top;
  let nearest = null, best = 16 * 16;
  for (const pt of skyPoints) {
    const distance = (x - pt.x) ** 2 + (y - pt.y) ** 2;
    if (distance < best) { best = distance; nearest = pt; }
  }
  return nearest;
}

function initializeSky() {
  const canvas = $("#star-canvas");
  canvas.addEventListener("pointermove", (event) => {
    const point = skyNearest(event);
    const next = point ? point.index : -1;
    canvas.style.cursor = point ? "pointer" : "crosshair";
    if (next !== hoveredStar) { hoveredStar = next; drawSky(); }
  });
  canvas.addEventListener("pointerleave", () => { hoveredStar = -1; drawSky(); });
  canvas.addEventListener("click", (event) => {
    const point = skyNearest(event);
    if (point) showSpark(point.item.id);
  });
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(drawSky).observe(canvas);
  else window.addEventListener("resize", drawSky);
  if (typeof IntersectionObserver !== "undefined") {
    new IntersectionObserver((entries) => { skyIsVisible = !!entries[0]?.isIntersecting; }, { threshold: .05 }).observe(canvas);
  }
  // A deliberately low refresh rate; animations also stop when the document is hidden.
  setInterval(() => {
    if (skyIsVisible && !document.hidden && state.sparks.length && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) drawSky();
  }, 110);
}

function handleShortcuts(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if ($$("dialog").some((dialog) => dialog.open)) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  if (event.key.toLowerCase() === "n") { event.preventDefault(); openSparkForm(); }
  else if (event.key.toLowerCase() === "l") { event.preventDefault(); openLetterForm(); }
  else if (event.key === "/") { event.preventDefault(); $("#journal-search").focus(); $("#journal").scrollIntoView({ block: "start" }); }
}

function initialize() {
  loadArchive();
  applyTheme(readTheme());
  $("#daily-prompt").textContent = dailyPrompt();
  $$("[data-new-spark]").forEach((button) => button.addEventListener("click", () => openSparkForm()));
  $$("[data-new-letter]").forEach((button) => button.addEventListener("click", openLetterForm));
  $$("[data-close-dialog]").forEach((button) => button.addEventListener("click", () => closeDialog(button.closest("dialog"))));
  $$("[data-filter]").forEach((button) => button.addEventListener("click", () => {
    activeFilter = button.dataset.filter;
    $$("[data-filter]").forEach((item) => {
      const active = item === button;
      item.classList.toggle("active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderJournal();
  }));
  $("#journal-search").addEventListener("input", (event) => {
    searchTerm = event.target.value.trim().toLocaleLowerCase();
    renderJournal();
  });
  $("#spark-form").addEventListener("submit", submitSpark);
  $("#letter-form").addEventListener("submit", submitLetter);
  $("#theme-toggle").addEventListener("click", toggleTheme);
  $("#open-gift").addEventListener("click", () => showDialog("#gift-dialog"));
  $("#respond-prompt").addEventListener("click", () => {
    openSparkForm({ type: "gratitude", title: "Something worth remembering", detail: dailyPrompt() + "\n\n" });
    $("#spark-detail").focus();
  });
  $("#export-data").addEventListener("click", exportBackup);
  $("#import-trigger").addEventListener("click", () => $("#import-file").click());
  $("#import-file").addEventListener("change", importBackup);
  document.addEventListener("keydown", handleShortcuts);
  initializeSky();
  renderAll();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("./sw.js").catch((error) => console.warn("Offline mode unavailable:", error));
  }
}

initialize();
