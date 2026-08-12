# Building Chess Ultimate v2

The supported application lives in `v2`. The root JavaScript/HTML application is the preserved v1 reference.

## Prerequisites

- Windows x64
- Node.js 24
- PowerShell

## Verify the source build

```powershell
cd v2
npm ci
npm run typecheck
npm run test:v2
npm run test:server
npm run test:electron
npm audit
```

Electron tests open off-screen, stay muted, and use per-process temporary player profiles.

## Build the Windows archive

```powershell
cd v2
npm run build
```

Outputs:

- Unpacked application: `C:\Temp\ChessUltimateV2Build\ChessUltimate-win32-x64`
- Local archive: `v2/dist-pkg/ChessUltimate-v2.0.0-win64.zip`

Verify the release archive:

```powershell
cd v2
$env:CHESS_PACKAGED_EXE='C:\Temp\ChessUltimateV2Build\ChessUltimate-win32-x64\ChessUltimate.exe'
npm run test:packaged
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-release.ps1
```

The current release is intentionally unsigned. Windows may show an unknown-publisher warning.

## Private-room server

```powershell
cd v2
npm run package:server
```

This creates `v2/dist-pkg/ChessUltimate-v2.0.0-server.zip`. Deployment is currently deferred. See [`v2/SERVER-README.md`](v2/SERVER-README.md) and [`v2/deploy/`](v2/deploy/) for the prepared self-hosting files.

## Legacy v1

Historical v1 instructions are preserved in [`docs/legacy-v1/BUILDING.md`](docs/legacy-v1/BUILDING.md). Existing v1 tags and GitHub releases remain intact.
