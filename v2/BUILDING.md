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

For a public client build, set the deployed room endpoint first:

```powershell
$env:CHESS_SERVER_URL='wss://chess.example.com/v2'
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
HOST='127.0.0.1' CHESS_ORIGINS='app://bundle' CHESS_DATA_DIR='/var/lib/chess-ultimate' PORT=8787 npm start
```

Persist `CHESS_DATA_DIR`, proxy `/v2` as WebSocket traffic behind TLS, and supervise `/health`. The server archive includes `deploy/Caddyfile`, `deploy/chess-ultimate.service`, and `deploy/chess-ultimate.env.example`. Configure the client with the resulting `wss://` address. VPS credentials, domain DNS, and TLS deployment are operator-owned and are not embedded in the repository.

## Verify local archives

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-release.ps1
```

After signing, add `-RequireSignature`. The verifier checks both SHA-256 entries, inspects the executable inside the client archive, and fails unless its Authenticode status is valid.

To sign the unpacked client with a certificate already installed in the Windows certificate store:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/sign-client.ps1 -CertificateThumbprint 'YOUR_THUMBPRINT'
```

This deliberately refuses missing/expired/non-code-signing certificates. It signs the unpacked executable, recreates the client zip, updates `SHA256SUMS.txt`, and verifies the signature inside the archive. Re-run `npm run build` only before signing; rebuilding replaces the signed executable.

## Pinned production tools

- Electron 43.3.0
- Phaser 4.2.1
- TypeScript 7.0.2
- esbuild 0.28.1
- Playwright 1.62.1
- Electron Packager 20.1.1
- Node 24, ws 8.21.2, better-sqlite3 13.0.3

See [RELEASE-AUDIT.md](RELEASE-AUDIT.md) for the last verified commands, checksums, and external release steps.
