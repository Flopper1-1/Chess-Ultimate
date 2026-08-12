# Chess Ultimate v2 — release audit

Audit date: August 12, 2026. Scope: current `v2` worktree and locally built artifacts. A green narrow test is not used as proof for a broader requirement.

## Requirement evidence

| Requirement | Current evidence | Result |
|---|---|---|
| Four finished modes and three warned legacy experiments | Registry/core tests plus Electron launch and legacy-warning scenarios | Proven |
| One deterministic session seam | Sequence/seat/replay/save/hash fixtures across Battle, Classic, Crown, Regicide, four-player, and Bughouse | Proven |
| Standard and all Battle rules | Canonical perft depth three; targeted rule fixtures; every advertised base and every allowed modifier subset opens legally | Proven |
| All Battle bases accepted online | Real WebSocket/SQLite suite creates an authoritative room for all 15 bases | Proven |
| Classic parity surface | All 39 Joker IDs and four Luck IDs named in executable golden fixtures; hands, gates, actives, passives, hazards, rewards, privacy, and save behavior covered | Proven |
| Crown full run | Catalog counts and deterministic three-Court/nine-encounter completion, reward, shop, boss, defeat, and resume fixtures | Proven |
| Regicide season and idle rules | Ten-match schedule, doctrines, legal workers, upgrades, offline cap/idempotence/rollback, Decree, and Ascension fixtures | Proven |
| Online authority and persistence | Wrong seat, stale/duplicate commands, private views, creator departure, reconnect token, server restart, bot takeover, clocks, chat text, four-player, Bughouse, Classic, origin rejection, and oversized payload execution | Proven |
| Save recovery and migration | Checksums, atomic writes, three backups, corrupt-latest recovery, content-hash import, supported conversion, incompatible/malformed retention, original 61-achievement baseline, and isolated per-process test profiles | Proven |
| Secure desktop boundary | Sandbox, context isolation, no renderer Node, restrictive CSP, typed preload, validated save names/paths, `app://` traversal guard, external-link allowlist, and blocked arbitrary file/remote navigation | Proven |
| Original audiovisual production | 13 original 48 kHz stereo OGG scores; 63 original 48 kHz stereo DSP SFX; checksums, notices, deterministic recipes, headroom checks, and silent failure paths | Proven |
| No rejected/generated art in release | Production build filters manifest statuses; distribution manifest has 79 production/notices and zero rejected proofs or PNGs | Proven |
| Accessibility/presentation | Keyboard and controller board input, DOM status/log, target viewport checks at 720p/1080p/1440p, non-overlapping Chronicle controls, color-safe cues, and Full/Fast/Reduced VFX/Reduced Motion semantic equivalence | Proven |
| Windows archive | `dist-pkg/ChessUltimate-v2.0.0-win64.zip`; packaged launcher and unpacked Stockfish smoke | Proven after final build in this audit |
| Self-hostable server archive | `dist-pkg/ChessUltimate-v2.0.0-server.zip`; clean extraction, `npm ci --omit=dev`, and `/health` protocol-2 smoke | Proven |
| No GitHub upload | Build scripts print local paths only and contain no release/push command | Proven |

## Last green commands

- `npm run typecheck` — strict TypeScript passed with no diagnostics.
- `npm run test:v2` — 78 passed, 0 failed.
- `npm run test:electron` — 24 passed, 0 failed; every automated window hidden and muted, input feedback under 100 ms, and suspended audio recovery exercised.
- `npm run test:server` — authoritative integration suite passed.
- Original root `npm run test:achievements` — 61 passed, 0 failed.
- `npm audit` and `npm audit --omit=dev` — 0 vulnerabilities in both scopes.
- All 13 production score files decode at 48 kHz stereo; observed decoded peaks range from −13.4 to −4.9 dBFS.
- A 170-frame software-rendered background sample sustained 45.2 FPS in Full and 46.5 FPS in Reduced Motion, proving the 30 FPS fallback target on this machine; the 60 FPS GTX 1060-class target remains an external hardware gate.

## Local artifacts

- `ChessUltimate-v2.0.0-win64.zip` — SHA-256 `8EAB35DAB5436AFB36DF9212400A9E61D91B08D81C9F7D5ADE8D06A5A6D8A35C`.
- `ChessUltimate-v2.0.0-server.zip` — SHA-256 `15CF76E47B3995E45A08B8E20ABB844823789FA7CE5424A084E2E427C73ED540`.

The Windows asar was inspected after the packaged smoke: no source/test/scripts/research/review/server/source-map/rejected-proof content, and the Chromium notice remains beside the executable. The final server archive contains `server.cjs`, its package/lock files, deployment README, project and WebSocket licenses, plus hardened systemd/Caddy/environment templates; a clean extraction installed two production packages and returned protocol 2 from `/health`.

## Accepted limits and deferred work

These are not part of the current local-game release:

- The owner accepted an unsigned Windows executable and waived separate target-hardware certification.
- Multiplayer deployment is intentionally deferred. First Moon VMID 146 is stopped with autostart disabled; the client remembers a validated `wss://` endpoint when multiplayer resumes.
- The measured software-rendered fallback result applies only to this machine; no GTX 1060-class 60 FPS certification is claimed.

The Windows archive is the completed local-game build. The server archive remains available for the deferred multiplayer deployment.
