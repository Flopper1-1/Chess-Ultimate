<h1 align="center">Chess Ultimate v2</h1>

<p align="center"><strong>Four gothic chess games. One deterministic engine. A complete 2.5D rebuild.</strong></p>

<p align="center">
  <a href="https://github.com/Flopper1-1/Chess-Ultimate/releases/latest">
    <img alt="Download Chess Ultimate" src="https://img.shields.io/badge/Download-Windows%20x64-d6a84f?style=for-the-badge&logo=windows">
  </a>
  <a href="v2/RELEASE-AUDIT.md">
    <img alt="Release audit" src="https://img.shields.io/badge/Release-audited-42c6dd?style=for-the-badge">
  </a>
</p>

<p align="center">
  <img src="screenshots/v2-launcher.png" alt="Chess Ultimate v2 launcher with four finished editions">
</p>

## The rebuild

Chess Ultimate v2 replaces the original presentation, audio, bots, save layer, and duplicated game logic with one secure Windows application. The current game lives in [`v2/`](v2/). The original root application remains in the repository as the behavioral and migration reference; its releases and source history have not been removed.

### Chess Ultimate — Battle Edition

<p align="center">
  <img src="screenshots/v2-battle.png" alt="Battle Edition in the Iron Cathedral">
</p>

Standard Chess plus Chess960, Three-Check, Atomic, King of the Hill, Fog of War, Antichess, Crazyhouse, Four-Player Teams and FFA, Bughouse, Chaturaji, Setup Chess, Petrified, Superchess, and the supported modifier combinations. Standard and Chess960 use the packaged Stockfish 18 process; other rules use deterministic search over the shared legal generator.

### Joker's Gambit Classic

The original five-card movement economy rebuilt around a tactile occult-casino presentation. It preserves five Joker slots, Luck cards, capture rewards, rarity, active and passive powers, legacy card IDs, unlocks, and compatible saves.

### Crown Run

A seeded chess roguelike spanning three Courts and nine encounters. Choose Iron, Ash, or Veils; collect 36 Tactics and 24 Relics; shop with Favor; defeat Kings with Royal Decrees; and unlock persistent Crown progression.

### Regicide Eternal — The Obsidian Court

Idle chess as a gothic dynasty. Play ten-match seasons, choose a doctrine, improve four upgrade trees, simulate legal Parallel Courts, earn capped offline Souls, choose seasonal Decrees, and Ascend after the Throne match.

## Presentation and sound

- Code-authored 2.5D boards, recognizable classical silhouettes, piece-class weapons, particles, hit-stop, camera choreography, checks, promotions, explosions, and royal finishers.
- Thirteen original 48 kHz stereo score files, including adaptive calm, active, and crisis mixes for each mode.
- Sixty-three original DSP sound effects for movement, captures, UI, cards, rewards, special rules, and progression.
- Full, Fast, Reduced VFX, and Reduced Motion presets that never change rules, clocks, RNG, saves, or results.
- Keyboard and controller navigation, scalable UI, DOM status and move history, color-safe cues, and accessible motion controls.

## Download

Download the unsigned Windows x64 ZIP from [the latest GitHub release](https://github.com/Flopper1-1/Chess-Ultimate/releases/latest), extract it, and run `ChessUltimate.exe`.

Windows may display an unknown-publisher warning because this independent build is not Authenticode-signed. The release page publishes the SHA-256 checksum for verification.

## Build and test

Requires Node.js 24 and Windows x64.

```powershell
cd v2
npm ci
npm run typecheck
npm run test:v2
npm run test:electron
npm run build
```

The packaged client is written to `v2/dist-pkg/ChessUltimate-v2.0.0-win64.zip`. Automated desktop tests run hidden, muted, and in isolated temporary profiles.

See [`BUILDING.md`](BUILDING.md) for the full workflow and [`v2/RELEASE-AUDIT.md`](v2/RELEASE-AUDIT.md) for current verification evidence.

## Architecture

- Electron 43, Phaser 4, TypeScript 7, and esbuild.
- One `GameSession.submit()` mutation seam across local play, bots, campaigns, saves, migration, replays, and private rooms.
- Checksummed atomic saves with rolling backups and idempotent v1 migration.
- Sandboxed renderer, context isolation, restrictive CSP, typed IPC, validated paths, and an `app://` origin.
- Optional authoritative Node/WebSocket/SQLite private-room server. Public multiplayer deployment is currently deferred.

## Repository map

| Path | Purpose |
|---|---|
| [`v2/`](v2/) | Current supported game, tests, assets, server, and release audit |
| [`docs/legacy-v1/`](docs/legacy-v1/) | Preserved v1 README and historical build instructions |
| Root v1 source files | Frozen behavioral/migration reference and legacy experiments |
| [`screenshots/`](screenshots/) | Current v2 previews plus preserved historical screenshots |

## Legacy experiments

Wilderness Chess, Terraria Chess, and Kerbal Space Chess remain launchable under **Legacy Experiments** and are permanently labeled unfinished, broken, and unsupported. Their old saves and pages remain unchanged.

## License

Project code is MIT licensed. Third-party licenses and audiovisual provenance are stored beside their corresponding v2 assets and packaged components.
