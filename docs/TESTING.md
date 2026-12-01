# Test guide

## Automated checks

```bash
npm run check
npm test
```

The Node built-in test suite checks starter data integrity, HTML escaping, safe links, schema/version validation, hostile and oversized fields, duplicate IDs, localStorage round-trip, recovery from corrupt storage, future-letter dates and date formatting. GitHub Actions runs the same checks on future pushes/PRs.

## Browser acceptance checklist

- Open on desktop and mobile. Check no horizontal overflow, readable cards, bottom navigation, dialog scroll, reduced motion and dark theme.
- Explore all six views. On Universe, filter categories, search, click a star and click a project in the list.
- Add/edit/delete a project, a milestone and an idea. Move an idea between stages using the stage dropdown.
- Save today's intention and refresh; confirm persistence.
- Write a letter due today, and a second letter due in the future. Confirm the latter displays as sealed and cannot be opened through the interface.
- Export a JSON backup. Add an extra idea, import the backup, approve replacement and confirm the extra idea is gone.
- Test a malformed import. Confirm it is rejected with a message and original state is intact.
- Try GitHub sync while online (rate limits possible); revisit offline and confirm core app works.
- Install the PWA if browser supports it. Refresh offline after the first successful online visit.
- Navigate with keyboard; focus should be visible on controls. Check all project functionality without needing canvas input.
- Inspect browser console for errors and run the checks on the deployed GitHub Pages URL.

## Known constraints

A future letter is *not* encrypted; it is only concealed by the app UI. Browser data can be lost if storage is cleared. GitHub's unauthenticated API may rate-limit. Offline capability starts only after service worker install on a supported secure origin. Google Fonts may not be available offline, and the CSS falls back to system fonts.
