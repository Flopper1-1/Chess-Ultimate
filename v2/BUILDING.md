# Building Chess Ultimate v2

## Windows client

```powershell
npm ci
npm run typecheck
npm run test:v2
npm run test:server
npm run test:electron
npm audit
npm run build
```

The unpacked x64 application is written to `C:\Temp\ChessUltimateV2Build\ChessUltimate-win32-x64`. The local archive is written to `dist-pkg/ChessUltimate-v2.0.0-win64.zip`. The build keeps Electron/Chromium and Stockfish license material, packages only production-status audiovisual assets, and prints no publishing command.

`npm run build` verifies or fetches the pinned official Stockfish 18 Windows AVX2 release. Its distribution and executable hashes, GPL notice, and corresponding complete source are under `vendor/stockfish-18`.

The local archive is unsigned. Before distributing it publicly, sign the executable with the project's Authenticode certificate and verify that signature on a separate clean Windows x86-64 machine.

## Authoritative server

```powershell
npm run package:server
```

This writes `dist-pkg/ChessUltimate-v2.0.0-server.zip`. On a Node 24 Linux host:

```bash
unzip ChessUltimate-v2.0.0-server.zip -d chess-ultimate-server
cd chess-ultimate-server
npm ci --omit=dev
CHESS_ORIGINS='app://bundle' CHESS_DATA_DIR='/var/lib/chess-ultimate' PORT=8787 npm start
```

Persist `CHESS_DATA_DIR`, proxy `/v2` as WebSocket traffic behind TLS, and supervise `/health`. Configure the client with the resulting `wss://` address. VPS credentials, domain DNS, and TLS deployment are operator-owned and are not embedded in the repository.

## Pinned production tools

- Electron 43.3.0
- Phaser 4.2.1
- TypeScript 7.0.2
- esbuild 0.28.1
- Playwright 1.62.1
- Electron Packager 20.1.1
- Node 24, ws 8.21.2, better-sqlite3 13.0.3

See [RELEASE-AUDIT.md](RELEASE-AUDIT.md) for the last verified commands, checksums, and external release steps.
