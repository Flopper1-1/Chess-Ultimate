# Chess Ultimate v2 — completed local rebuild plan

Updated August 12, 2026. This is the canonical state of the rebuild; earlier prototype/recovery descriptions are obsolete.

## Product

The v2 folder contains one secure 2.5D Windows application with four finished modes:

1. Battle Edition
2. Joker's Gambit Classic
3. Crown Run
4. Regicide Eternal

Wilderness, Terraria, and Kerbal remain unchanged legacy experiments behind the permanent unfinished/broken warning. The original application outside `v2` remains the migration and behavioral reference.

## Completed gates

1. **Data protection:** deterministic core fixtures, 61 original achievement paths, checksummed saves, rolling recovery, v1 archive/classification, and supported Battle/Classic/Idle conversion.
2. **Foundation:** secure Electron shell, one authoritative session seam, Stockfish bridge, deterministic variant search, accessible board input, and semantic animation/audio events.
3. **Online:** private codes, 256-bit seat tokens, reconnect, clocks, bot/wait policies, creator departure, SQLite restart recovery, origin/payload/rate checks, private Classic state, four-player, and Bughouse.
4. **Battle parity:** all 15 advertised bases, allowed modifier subsets, two/four-player rules, clocks, bots, SAN/PGN, analysis, surrender, saves, and online room creation.
5. **Classic parity:** preserved five-card economy, all 39 Joker IDs and four Luck IDs, active/passive/hazard/reward behavior, private online state, and original royal-occult retheme.
6. **Crown Run:** three Houses, 36 Tactics, 24 Relics, nine Decrees, 18 unlocks, three Courts/nine encounters, deterministic rewards/shops, exact resume, defeat, and Crown progression.
7. **Regicide Eternal:** ten-match seasons, three doctrines, four upgrade trees, watched legal chess, up to three legal Parallel Courts, capped/idempotent offline Souls, Decrees, and Ascension.
8. **Production replacement:** code-authored 2.5D environments and pieces, class choreography, four presentation presets, launcher, help, achievements, mixer, 13 long-form score files, 63 SFX, and checksum/license manifests.
9. **Local cutover:** production-only asset packaging, pinned Stockfish, local Windows archive, minimal self-hostable server archive, and packaged smoke tests.

## Non-negotiable architecture

- Every state mutation passes through `GameSession.submit()` with actor, command ID, and expected sequence.
- Rendering and audio consume ordered semantic events; presentation timing cannot affect authoritative state.
- Clients never submit positions, hands, rewards, or RNG outcomes.
- Finished modes share one move generator, save path, networking protocol, and audio director.
- Production ships no AI-painted art, generated music, rejected proof art, model weights, or generation tools.
- Automated desktop tests stay hidden and muted; normal launches remain visible and retain player audio settings.
- No release command uploads to GitHub.

## Release boundary

All repository-controlled implementation and local packaging work is complete and evidenced in [RELEASE-AUDIT.md](RELEASE-AUDIT.md). Public release still requires the operator to provide an Authenticode certificate, a VPS/domain/TLS endpoint, and a separate target-class Windows machine for signature/performance confirmation. Those secrets and external systems are intentionally not fabricated or stored in the game.
