# Phase 7 — Unified User Experience

**Status:** Implementation batches delivered; automated acceptance pending; manual browser review deferred until all phases are implemented  
**Implementation branch:** `phase-7/unified-experience`  
**Base commit:** `8fe09eba9a79d510650c54c4a082164656943cf7`

## Scope

Make Agora Zion and its embedded workspaces feel like one coherent application while preserving each workspace's independent implementation, storage, and standalone entry point.

## Deliverables

1. Consistent workspace headers, status feedback, and common actions.
2. Shared frame sizing and responsive layout for CONTINUUM, PRINCE OS, Little Universe, and LUMEN.
3. Clear loading, loaded, and error/retry feedback for embedded workspace documents.
4. Direct standalone entry points alongside source repository links.
5. Consistent mobile navigation behavior with horizontal scrolling, snap alignment, and safe-area spacing.
6. Preserve theme token synchronization across all seven registered Agora themes.
7. Preserve keyboard focus and reduced-motion behavior in the shared shell and embedded workspaces.
8. Automated regression coverage for workspace rendering, frame identity, shell actions, responsive styles, accessibility contracts, and theme delivery to all four embedded workspaces across all seven registered themes.

## Implementation batch

### Shared embedded-workspace shell
- Replaced four separately authored embedded-workspace frame headers with one reusable renderer.
- Standardized header hierarchy, description, load status, reload action, standalone link, and source link.
- Removed per-frame inline sizing and centralized responsive frame dimensions in the shared stylesheet.
- Kept iframe data-module identity and the CONTINUUM engineering-frame ID so same-origin bridge and privacy permission routing remain intact.
- Added handshake-aware loading, ready and timeout/error states with a working retry control. A frame is only marked ready after its own same-origin workspace bridge sends the readiness message; an iframe document load alone is not treated as application readiness.

### Responsive and theme behavior
- Improved mobile bottom navigation as a horizontally scrollable, snap-aligned strip with safe-area padding. All registered destinations remain reachable without compressing twelve items into one screen.
- Shared shell surfaces use the existing active theme tokens rather than introducing another palette.
- Added reduced-motion overrides for the new shared shell.
- Retained the seven existing theme definitions and the existing theme-token handshake with embedded workspaces.
- Brought Little Universe onto the same full token contract as the other embedded workspaces: surfaces, text, accents, buttons, typography, shadows and control radii now consume the active Agora appearance while preserving its standalone day/night fallback.
- Added a dedicated theme-parity regression test and refreshed Little Universe's own offline cache version.
- Added smoke coverage proving that CONTINUUM, PRINCE OS, Little Universe and LUMEN all receive each of the seven registered themes through their existing bridge identities.

### Standalone SENTINEL accessibility follow-through
- Audited the independent SENTINEL local-service interface as part of the unified experience without embedding it into the shared iframe shell or changing its local-first architecture.
- Added an accessible name to the native editor dialog, sourced from the visible dialog heading each time a dialog opens; a generic accessible label is used only if a heading is absent.
- Added regression coverage for its main landmark, dialog naming, live feedback, authentication error announcements, visible focus, reduced motion, and narrow-screen layout.
- Existing SENTINEL theme styling, standalone navigation, local server boundary, and independent storage remain unchanged.

### Safety and preservation
- No workspace data schemas, storage keys, authentication, secrets, external services, or production Workers changed.
- Embedded workspaces remain independent and retain their own offline/standalone behavior.
- PrinceAI/SENTINEL remains on its separate local-service path and is not falsely marked ready by an iframe document load event.

## Verification

- CI must pass on the final PR head before merge.
- After merge, confirm Pages build and deployment for the exact main commit.
- Real-browser acceptance is still required for desktop/tablet/mobile layouts, keyboard navigation, all seven themes, embedded load/retry states, and standalone links.
- PrinceAI/SENTINEL's separate local-service runtime and its cross-origin readiness handshake still require environment-level verification; source-level and unit coverage do not prove the local service is running.
- A successful source test or deployment alone is not a visual/browser acceptance certificate.

Phase 7 remains open until the browser acceptance evidence is recorded.
