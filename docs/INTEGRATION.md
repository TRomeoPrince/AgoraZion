# Echo + CONTINUUM integration

Echo is the parent experience. CONTINUUM is embedded as the Engineering Memory section at `#/engineering`.

## Integration boundary

- Echo owns the primary navigation, personal universe, milestones, ideas, letters, profile and preferences.
- CONTINUUM retains its own project-memory UI and data model inside `continuum/`.
- The embedded workspace is loaded from `continuum/index.html` in a same-origin iframe. Its internal navigation and dialogs remain isolated from Echo's routes.
- Echo and CONTINUUM use separate local-storage namespaces. This deliberately avoids overwriting either application's existing user data.
- Public GitHub requests are still made directly by CONTINUUM. No private repository credentials or server-side proxy are introduced.

## Backups

Use Echo's Settings & backup export for Echo data. Use CONTINUUM's Export workspace control for engineering notes, repository snapshots and time capsules. Keep both archives when moving browsers or devices.

## Development

CONTINUUM's original application files are preserved under `continuum/`. Update the embedded copy when changing the standalone CONTINUUM project, and keep the two workspaces' storage schemas separate unless a deliberate migration is designed and tested.
