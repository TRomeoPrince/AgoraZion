# SENTINEL PC — native Windows desktop host

This is the native Windows desktop shell for the existing local SENTINEL application. It embeds the existing dashboard in a WinForms window through Microsoft Edge WebView2; it does not create a second UI or a second data store.

## Requirements

- Windows 10 or 11 (x64 package by default).
- The Windows package includes a verified Node.js 22 runtime. A Node.js 22+ installation on PATH is used only when running the host from a source build without the bundled runtime.
- Microsoft Edge WebView2 Evergreen Runtime. Install the official runtime if it is missing: https://developer.microsoft.com/microsoft-edge/webview2/.

## Build and install

From the repository root in PowerShell:

```powershell
.\projects\sentinel\desktop\build.ps1
.\projects\sentinel\desktop\Install-SentinelPC.ps1
```

The package is written to `projects/sentinel/desktop/artifacts/win-x64`. The installer copies it to the current user's LocalAppData Programs directory and creates a desktop shortcut. It does not require administrator rights and does not remove or replace existing SENTINEL data.

To uninstall the native app:

```powershell
.\projects\sentinel\desktop\Uninstall-SentinelPC.ps1
```

Uninstalling preserves `%USERPROFILE%\.sentinel`, Fibratus, the scheduled server task, sensor configuration, telemetry and threat-intelligence data.

## Runtime boundaries

- The server is forced to `127.0.0.1:4173`; the desktop host does not expose a network listener.
- The WebView is restricted to that exact loopback origin. External HTTP(S) and mail links open in the system browser.
- Developer tools and default context menus are disabled in the embedded view.
- If a server is already healthy on the local port, the desktop host reuses it and does not stop it on exit. If it starts the server itself, it stops only that child process when the desktop app closes.
- The server loads the project `.env` first and then `%USERPROFILE%\.sentinel\.env` for packaged installations. Existing process environment variables take precedence.
- The native host runs with the current user's permissions; it does not request elevation or perform response actions.

## Packaging status

The project builds a native Windows executable, but the first package is not code-signed and is not an MSI/MSIX installer. The user must have the Microsoft Edge WebView2 Runtime; Node.js is bundled in the Windows package. Windows execution, installer UX, runtime recovery and signing still require device-level validation before public release.
