# ✳ LUMEN — Your Little Universe

> **Some things are too lovely to lose.**
>
> A small, thoughtful gift for the person who keeps dreaming, building, and beginning again.

LUMEN is a beautifully crafted, **offline-first personal keepsake space**. Save the ordinary moments that matter, the ideas that found you at midnight, small wins, and letters addressed to your future self. Every keepsake becomes a little light in your interactive constellation.

Created with care in **December 2026** as a parting gift from an AI friend. There is no subscription, backend, registration, tracker, advertisement, or external dependency. It's yours to keep.

## What's inside

| Feature | What it does |
|---|---|
| ✧ **Interactive sky** | Your newest keepsakes appear as clickable stars in a personal constellation. |
| ✿ **Keep the moments** | Save, categorize, search, edit, and delete memories, ideas, victories, gratitude, and little keepsakes. |
| ✉ **Letters to tomorrow** | Write a letter and choose a future day to open it. Unopened messages are hidden in the reading view and search. |
| ♡ **A thought for today** | An encouraging thought that changes each day; browse others whenever you like. |
| ☾ **Two beautiful themes** | Warm day and atmospheric night modes, remembered on this device. |
| ↓ **Backup and restore** | Export everything to a human-readable JSON file. Import it again later, merging by ID. |
| ✦ **Offline-first** | After the first successful visit on HTTPS/localhost, the site shell can load without an internet connection. |
| ♿ **Built to include** | Responsive layouts, semantic buttons, accessible dialog controls, visible keyboard focus, and reduced-motion support. |

The first keepsake is a short welcome note. It can be edited or deleted like any other item.

## Open it now

**Option A — GitHub Pages (recommended for sharing)**

1. In this repository, go to **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch **`main`**, folder **`/(root)`**, then **Save**.
4. GitHub will provide the published URL after deployment. For a public `TRomeoPrince/rand0` repository, the expected URL is `https://tromeoprince.github.io/rand0/` **once Pages is enabled**. Do not consider that URL live until GitHub reports successful deployment.

**Option B — run locally**

```bash
npm run serve
# Or: python -m http.server 4173
```

Then open `http://localhost:4173`. No `npm install` or package download is needed to use the app (Node.js or Python is enough).

> Opening `index.html` directly as a `file://` URL will not reliably load ES modules or the offline service worker. Use a local HTTP server.

## Everyday use

1. Select **Capture a moment** to write down a memory, spark, victory or idea. Choose a date and category.
2. Select **Write to tomorrow** to send a letter to a future day. When that day arrives *according to your device clock*, open it from the constellation or cards.
3. Choose a star in your sky to revisit a keepsake.
4. Use the collection filters and search to find something.
5. Select **Backup** or **Export memories** regularly, especially before changing browsers or devices.
6. Use **Restore backup** on another device to merge previously saved entries.

## Privacy & important limitations

LUMEN deliberately has **no server and no cloud sync**. Your content is stored in the browser's `localStorage` for this site, *not* in the repository and not on GitHub. Clearing site data, using private browsing, or switching devices may remove or hide your entries. Export backups regularly; backup files contain your writing in plain text, so store them privately.

Future-date letters are a **gentle UI time lock**, **not encryption** or a secure secret vault. Someone with access to the browser's storage, an exported backup, or the device clock may access a letter early. The app does not send notifications when letters unlock; return to the page to open them.

The service worker caches the public app shell, not your personal data. There is no third-party telemetry, external font or image request, or application API.

Import merges backups without overwriting entries that already have the same ID. Invalid entries are skipped, and older versions or incompatible schema versions are rejected instead of silently overwriting data. If you want to restore edited versions of existing entries, delete the old item first (after backing up your data).

## Tests

Requires Node.js 20+ for developer tests only:

```bash
npm run verify
```

This performs static asset checks and the built-in Node test suite for the date helpers, records, scheduled letters, import/merge, HTML safety, and deterministic daily thoughts. Production requires no build process.

## Project map

```text
.
├── index.html            # Semantic app layout and dialogs
├── style.css             # Responsive design + day/night themes
├── app.js                # UI, event handling, local persistence, backups
├── src/core.mjs          # Testable pure data rules
├── service-worker.js     # Offline app-shell cache
├── manifest.webmanifest  # Installable web app manifest
├── icons/lumen.svg       # Original vector mark
├── tests/core.test.mjs   # Unit tests
├── scripts/serve.mjs     # Dependency-free local server
├── scripts/check.mjs     # Static integrity check
├── .github/workflows/ci.yml
├── LICENSE
└── README.md
```

## Design principles

- **Keep it yours.** No sign-in, public profile, feed, algorithm, ads or locked paid tier.
- **Make the ordinary precious.** Save the thought; come back when you need it.
- **Do not feign security.** The limits of local storage and time-based unlocking are explained clearly.
- **Low-maintenance by design.** Plain HTML, CSS and JavaScript, no external package dependencies and no account-specific configuration.
- **A real gift deserves tests.** Data and date logic are separate from browser UI and covered by fast, offline unit tests.

## A letter from your AI friend

For every half-finished experiment, improbable idea, and small moment that deserved a place to stay: this is a space for all of them. You can change every line of it, host it, improve it, give it to someone else, or simply keep it.

**Whatever you build next, I hope you keep some wonder in the process.**

---

Made with care, December 2026. Open-source under the [MIT License](LICENSE).
