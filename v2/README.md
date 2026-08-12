# Chess Ultimate v2

Chess Ultimate v2 is a Windows 2.5D gothic chess game built around one deterministic rules engine, a sandboxed Electron client, Phaser presentation, and an optional authoritative private-room server.

## Finished modes

- **Battle Edition** — Standard, Chess960, Three-Check, Atomic, King of the Hill, Fog of War, Antichess, Crazyhouse, Four-Player Teams/FFA, Bughouse, Chaturaji, Setup Chess, Petrified, and Superchess.
- **Joker's Gambit Classic** — the preserved five-card movement economy, 39 legacy Joker IDs, four Luck IDs, deterministic capture rewards, and private online hands.
- **Crown Run** — three Houses and nine seeded encounters across three Courts, with 36 Tactics, 24 Relics, nine Royal Decrees, shops, rewards, and 18 unlocks.
- **Regicide Eternal** — ten-match gothic dynasty seasons, three doctrines, four upgrade trees, legal Parallel Courts, capped offline Souls, Decrees, and Ascension.

Wilderness Chess, Terraria Chess, and Kerbal Space Chess remain unchanged under **Legacy Experiments**. Each is permanently labeled unfinished, broken, and unsupported before launch.

## Run and verify

```powershell
npm ci
npm start
npm run typecheck
npm run test:v2
npm run test:server
npm run test:electron
npm audit
```

Automated Electron launches stay hidden in the background, muted, and isolated in temporary test profiles; a normal player launch opens visibly and uses the player's real saves and five-bus audio mixer. Current verification evidence is recorded in [RELEASE-AUDIT.md](RELEASE-AUDIT.md).

## Data and migration

V2 saves are checksummed JSON under Electron `userData/v2`, written atomically with three rolling backups. The v1 bridge/import flow preserves the original export, imports each content hash once, converts supported Battle, Classic, and Idle data, and keeps incompatible or malformed records visible rather than discarding them.

## Presentation and audio

The production presentation uses recognizable classical silhouettes, code-authored materials, class weapons, shadows, environments, particles, typography, and semantic choreography. No AI-painted or generated PNG art is shipped. Rejected vector studies remain local references and are excluded from the distribution manifest.

Each finished mode has its own original 48 kHz stereo score. Battle, Classic, Crown, and Regicide use aligned calm, active, and crisis mixes; the launcher has a 192-second seamless score. Sixty-three original DSP SFX cover piece-class movement and capture pools, victim materials, UI, checks, mate, promotion, Atomic explosions, cards, castling, drops, rewards, Decrees, upgrades, Parallel Courts, elimination, and Ascension.

Full, Fast, Reduced VFX, and Reduced Motion presets consume the same semantic events and never alter rules, clocks, RNG, saves, replay order, or online authority.

## Architecture

- One `GameSession.submit()` mutation path serves local play, bots, saves, migration, campaigns, replays, and online rooms.
- Standard and Chess960 can use the separately packaged Stockfish 18 UCI process; other rules use deterministic search over the shared legal generator.
- The renderer is sandboxed with context isolation, a restrictive CSP, an `app://` protocol, validated paths, and a small typed IPC bridge.
- The Node 24/WebSocket/SQLite server persists after creator departure and process restarts; clients send commands rather than positions or RNG results.
- Keyboard, controller, scalable DOM UI, status announcements, color-safe highlights, and reduced-motion paths are included.

See [BUILDING.md](BUILDING.md) for local packages and server deployment. Nothing in the release workflow uploads to GitHub.

## License

MIT for project code. Bundled third-party notices and asset provenance remain alongside their respective files.
