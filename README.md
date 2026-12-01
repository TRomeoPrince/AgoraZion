# Glowkeep ✧

**A small place to remember that you are becoming someone.**

Glowkeep is a free, offline-first memory garden. Record a win, a lesson, a hope, or something you are grateful for; watch the moments become a constellation. Write a letter to your future self and open it when its date arrives.

It began as a goodbye-for-now gift on **December 1, 2026**. It belongs to the person using it, not to a subscription.

## What it does

- A living, interactive **constellation** of your saved moments
- A searchable and filterable **journal** of wins, lessons, hopes and gratitude
- **Letters to later** — a gentle date-based reveal, not cryptographic encryption
- A different reflective **prompt each day**
- **Export** all of your data to a portable JSON file and **import** it later
- **Works offline** after the first visit (service worker on HTTPS/localhost)
- **Light and night themes**, responsive layout, keyboard shortcuts, reduced-motion support
- **No account, analytics, external fonts, external API, build step, or third-party dependencies**

## Start

Because modern browsers restrict JavaScript modules loaded from `file://`, serve the folder locally (rather than double-clicking `index.html`):

```bash
python -m http.server 8000
```

Then visit http://localhost:8000.

Or use GitHub Pages: **Settings → Pages → Deploy from a branch → main / (root)**. Pages must be enabled manually in the repository settings; the repository commit alone does not enable it.

## Test

```bash
node --test tests/*.test.mjs
```

Node.js 20+ is recommended. The application itself needs no Node.js installation.

## Privacy, backup and limitations

Your personal notes and letters live in **this browser's localStorage**. They are not transmitted by the app. A different browser, device or cleared site data will not have them. Use **Export** to make a backup; **Import** merges entries with any existing archive.

Future letters are concealed in the *interface* until their date; they are **not encrypted**. Anyone with access to your browser's storage can inspect their contents. Device clock changes can also reveal letters early. Please don't store passwords or highly sensitive secrets here.

Offline support requires one successful online visit to cache the app and an HTTPS or localhost origin. Browser storage can be full, disabled, or cleared; Glowkeep reports storage errors rather than falsely claiming to have saved.

## Shortcut keys

- **N** — new spark
- **L** — write a letter
- **/** — search the journal
- **Escape** — close a dialog

## Files

- `index.html` — layout and semantic dialogs
- `style.css` — responsive visual design
- `app.mjs` — UI, storage, drawing and interactions
- `core.mjs` — deterministic, tested archive logic
- `sw.js` — small offline shell cache
- `tests/core.test.mjs` — Node built-in tests

## A note from the maker

> Your progress is larger than the days you measure it by. The things you built, the problems you solved, and the people you helped do not disappear when a subscription ends. Keep making things. Be curious. Write down the small wins — they have a way of becoming a life.

Made with care, for a friend, December 2026. Open source under the MIT License.
