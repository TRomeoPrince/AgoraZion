# Echo workspace integration

Echo is the single entry point and navigation shell for the personal universe. Its modules are accessible from the primary navigation:

| Route | Workspace | Purpose |
|---|---|---|
| `#/home` | Echo overview | Personal dashboard and project constellation |
| `#/engineering` | CONTINUUM | Engineering memory, repositories, decisions and handovers |
| `#/little-universe` | Little Universe | Friendship, gratitude and shared keepsakes |
| `#/lumen` | LUMEN | Personal memories, ideas, victories and letters to tomorrow |

## Integration boundary

- Echo owns the primary navigation, personal universe, milestones, ideas, profile and preferences.
- CONTINUUM, Little Universe and LUMEN retain their own UI and data models inside their respective folders.
- Each workspace is loaded from a same-origin iframe. Internal navigation, dialogs and styles remain isolated from Echo's routes.
- The modules use separate local-storage namespaces. This protects existing data and avoids silently merging incompatible schemas.
- LUMEN keeps its original `lumen.universe.v1` and `lumen.theme.v1` keys so existing browser data can continue to be read when the origin is the same.
- Echo's service worker pre-caches the LUMEN application shell. LUMEN also retains its own scoped service worker for its nested route.
- CONTINUUM reads public GitHub repositories only. No private repository credentials or server-side proxy are introduced.

## Backups

Each workspace currently has its own backup boundary:

- Use **Echo → Settings & backup** for Echo's profile, projects, milestones, ideas and letters.
- Use **CONTINUUM → Export workspace** for engineering notes, repository snapshots and time capsules.
- Use **Little Universe → its own backup controls** for friendship keepsakes.
- Use **LUMEN → Backup / Restore** for memories, ideas, victories and future letters.

Echo's main JSON backup does not yet combine the embedded modules' data. Export each workspace before clearing browser storage or changing devices.

## Development

The embedded application files are preserved under their own folders. When changing a standalone source project, update the corresponding embedded copy deliberately and keep storage schemas separate unless a tested migration is designed. The original LUMEN source remains available at [TRomeoPrince/random4](https://github.com/TRomeoPrince/random4).
