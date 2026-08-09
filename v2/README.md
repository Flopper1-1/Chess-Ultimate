# Chess Ultimate v2

Chess Ultimate v2 is a Windows 2.5D gothic chess game built with Electron, Phaser, TypeScript, and one deterministic session engine.

## Modes

- **Battle Edition** — Standard Chess and compatible rule modifiers, local AI/hot-seat play, saves, and private authoritative rooms.
- **Joker's Gambit Classic** — the original five-card movement economy, legacy Joker IDs under new royal-occult identities, deterministic rewards, and online play.
- **Crown Run** — a seeded nine-encounter roguelike with three Courts, shops, 36 Tactics, 24 Relics, and nine Royal Decrees.
- **Regicide Eternal** — ten-match gothic dynasty seasons, four upgrade trees, capped offline Souls, and Ascension.

Wilderness Chess, Terraria Chess, and Kerbal Space Chess remain under **Legacy Experiments** with a permanent unfinished/broken warning. Their old pages and saves are not rewritten.

## Run

```powershell
npm install
npm start
```

Start the private-room server separately:

```powershell
$env:CHESS_ORIGINS='app://bundle'
$env:CHESS_DATA_DIR='server-data'
npm run server
```

The client defaults to `ws://localhost:8787/v2` for development. Use a `wss://` endpoint behind TLS in production.

## Verify

```powershell
npm run test:v2
npm run test:server
npm run test:electron
npm audit
```

The suites cover canonical Standard perft through depth three, deterministic replay/save recovery, private views, Classic rewards, Crown offers/resume, Idle offline claims, migration fixtures, creator departure, server restart, Electron sandboxing, packaged Stockfish, asset checksums, and piece-class SFX headroom. The 61 legacy achievement paths remain frozen in the original application's test suite.

## Data and migration

V2 saves are checksummed JSON under Electron `userData/v2` with three rolling backups. Use **Export v1 data** before migration. Imports are retained unchanged, keyed by content hash, and accompanied by a visible report; the source localStorage is never deleted.

## Presentation and audio

Finished modes use code-authored layered pieces and environments; the rejected generated PNG art is not copied into production builds. Full, Fast, Reduced VFX, and Reduced Motion presentation presets keep the same authoritative game state.

Music is a file-backed adaptive score with calm, active, and crisis mixes. Production compositions are authored as MIDI and rendered locally through pinned sampled instruments; the rejected ACE-Step experiments are not a production path. Menu, Battle, and Classic have long-form clean scores, while Crown and Idle remain temporary prototypes. Piece-class movement, capture, and victim-material effects are authored offline with deterministic layered DSP. The mixer has independent Master, Music, Ambience, SFX, and UI buses plus bounded voice playback.

Asset provenance and SHA-256 checksums live in [`assets/v2/manifest.json`](assets/v2/manifest.json). Generated candidate directories and model weights are excluded from the application. See [`REBUILD-PLAN.md`](REBUILD-PLAN.md) for the verified baseline and remaining release gates.

## Architecture

- Sandboxed renderer with context isolation, restrictive CSP, `app://` resources, typed allowlisted IPC, and validated save paths.
- One `GameSession.submit()` mutation path shared by local play, bots, saves, replay, and the server.
- Node/WebSocket/SQLite private-room server; clients send commands, never authoritative state or randomness.
- DOM UI and accessibility layer around one Phaser canvas.
- Official Stockfish 18 runs as a separately packaged UCI process for Standard and Chess960; the shared deterministic search handles other variants.

See [`BUILDING.md`](BUILDING.md) for packaging and server deployment.

## License

MIT — see [`LICENSE`](LICENSE).
