# Building Chess Ultimate v2

## Windows client

```powershell
npm ci
npm run test:v2
npm run test:server
npm run test:electron
npm run build
```

The unpacked x64 application is written to `C:\Temp\ChessUltimateBuild\ChessUltimate-win32-x64`. Code signing is intentionally not faked: configure a Windows signing certificate and sign the packaged executable before publishing.

`npm run build` fetches the pinned official Stockfish 18 Windows AVX2 archive when the verified executable is absent. The archive and executable hashes are recorded in `vendor/stockfish-18/PROVENANCE.json`; the large binary itself is not stored in Git. `npm run stockfish:fetch` performs this step independently.

Music WAV masters and rejected image experiments are development artifacts and are not tracked or packaged. Production music OGGs, SFX WAVs, score/SFX source recipes, licenses, and the generated checksum manifest are tracked.

Pinned production tools are Electron 43.3.0, Phaser 4.2.1, TypeScript 7.0.2, esbuild 0.28.1, Playwright 1.62.1, and Electron Packager 20.1.1.

## Authoritative server

Build with the development toolchain, then run `dist/server.cjs` with Node 24 on Linux behind Caddy or another TLS reverse proxy:

```bash
npm ci
npm run build:v2
CHESS_ORIGINS='app://bundle' CHESS_DATA_DIR='/var/lib/chess-ultimate' PORT=8787 node dist/server.cjs
```

Persist `CHESS_DATA_DIR`; it contains the SQLite room database. Proxy `/v2` as WebSocket traffic and expose `/health` for supervision. Set the client room URL to the public `wss://` address.

## Release checks

- `npm audit` reports zero vulnerabilities.
- All automated suites pass.
- `assets/v2/manifest.json` covers every shipped audiovisual asset.
- The production room survives creator departure and a server restart.
- Sign the Windows binaries and test the signature on a clean Windows x86-64 machine.
