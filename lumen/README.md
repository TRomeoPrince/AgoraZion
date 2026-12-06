# LUMEN — Echo memory garden

LUMEN is Echo's dedicated personal keepsake workspace, available from the main navigation at **LUMEN · Keepsakes** (`#/lumen`). It keeps its original visual identity and focused experience while living inside the Echo platform.

The original standalone project is preserved at [TRomeoPrince/random4](https://github.com/TRomeoPrince/random4). The copy in this folder is the version integrated into Echo.

## What it does

- Save, categorize, search, edit and delete memories, ideas, victories, gratitude and keepsakes.
- Revisit saved moments as an interactive constellation.
- Write future letters that remain hidden in the app until their chosen date.
- Switch between warm day and atmospheric night themes.
- Export and restore a portable JSON archive.
- Work offline after the app shell has been cached.

## Run locally

From the Echo repository root, start a local web server:

```bash
python3 -m http.server 8000
```

Open `http://localhost:8000/#/lumen`. Do not open the HTML file directly with a `file://` URL; the app uses JavaScript modules and a service worker.

## Data and privacy

LUMEN stores its keepsakes locally in the browser using the existing `lumen.universe.v1` key and stores its theme separately under `lumen.theme.v1`. This preserves the standalone LUMEN data namespace and keeps it separate from Echo, CONTINUUM and Little Universe.

**LUMEN's backup is separate from Echo's main backup.** Use LUMEN's own Backup and Restore controls before clearing site data or moving to another browser/device. Exported JSON contains your writing in plain text, so store it privately.

Future-date letters are a gentle interface time lock, not encryption. Anyone with access to the browser storage, the exported backup or the device clock may access them early. LUMEN does not send notifications when a letter unlocks.

## Verification

From the Echo repository root:

```bash
npm run check
npm test
```

The root checks include LUMEN's JavaScript modules and its data/date/backup tests.
