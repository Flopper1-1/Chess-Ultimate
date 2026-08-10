# Chess Ultimate v2 — Rebuild Plan From the Current State

Updated August 9, 2026. This is the canonical execution plan for `v2`. It replaces every earlier v2 plan where they disagree.

## 1. The game we are making

Chess Ultimate v2 is one Windows application with four supported modes:

1. **Chess Ultimate — Battle Edition**: normal chess plus the complete Battle variant collection.
2. **Joker's Gambit Classic**: the original card-gated Balatro-like chess mode, behaviorally preserved and visually rethemed.
3. **Crown Run**: the new seeded chess roguelike.
4. **Regicide Eternal — The Obsidian Court**: gothic idle/dynasty chess.

Wilderness Chess, Terraria Chess, and Kerbal Space Chess remain unchanged Legacy Experiments. The launcher must label each one:

> UNFINISHED / BROKEN — This unsupported experiment may never be completed. Saves and online play are not guaranteed. Launch anyway?

The product promise is simple: **quiet, readable chess while thinking; a short, brutal “chess edit” when a move matters.** Captures, checks, promotions, Joker activations, boss Decrees, and mate should combine motion, camera, typography, VFX, music ducking, and class-specific sound as one timed event.

## 2. Decisions that are final

- Keep Electron, Phaser, TypeScript, esbuild, the shared deterministic `GameSession`, and the authoritative Node/WebSocket server.
- Stay 2.5D. Do not add Godot, Unity, full 3D models, character rigs, or a second production runtime.
- Keep all rebuild work inside `v2`; do not rewrite the original game.
- Use the original Battle and Classic pages as behavioral references and golden fixtures.
- Ship no diffusion-generated or AI-painted production images.
- Rebuild production art from deliberately authored SVG layers, Phaser geometry, typography, particles, lighting, and licensed textures only where they materially help.
- Keep familiar chess silhouettes at gameplay scale. Spectacle comes from motion, weapons, light, material breakage, and timing—not from making pieces hard to recognize.
- Keep the current authored-MIDI musical identity. Do not return to ACE-Step or generated music.
- Use MIDI and sampled instruments for music and tonal stingers. Use layered DSP and clearly licensed recordings for impacts, movement, debris, cards, mechanisms, and room tails.
- Battle and Classic support local play and authoritative private-room online play. Crown and Regicide remain local single-player.
- Animation never changes rules, RNG, clocks, saves, replay order, or online authority.

## 3. Honest baseline: what is actually done

The existing v2 is a useful technical prototype, not a nearly finished game.

| Area | What exists now | Honest status |
|---|---|---|
| Application shell | Sandboxed Electron window, `app://`, CSP, context isolation, allowlisted preload API | Strong foundation |
| Core session | Deterministic command/sequence/save seam used by local play, bots, server, Crown, and Regicide | Strong foundation |
| Standard chess | Legal play, canonical perft through depth three, castling, promotion, en passant, repetition, and fifty-move fixtures | Verified core |
| Battle | Every advertised base can open; four-player and Bughouse have dedicated state | Broad skeleton, not parity |
| Classic | 39 legacy Joker IDs and four Luck IDs are mapped; hands, gating, rewards, several passives, and Black Market work | Partial mechanics |
| Crown | One scripted first-Court loop demonstrates Trial, reward, shop, boss Decree, victory, Crown award, and exact resume | Identity prototype only |
| Regicide | Watched chess, one deterministic parallel result, upgrade purchase, offline Souls, Throne labeling, and Ascension reset exist | Identity prototype only |
| Bots | Stockfish bridge for Standard/Chess960 and deterministic internal search for other rules | Foundation; strength/tuning incomplete |
| Online | Private rooms, tokens, authoritative commands, SQLite state, restart recovery, creator departure, chat escaping | Foundation; hardening incomplete |
| Saves | Versioned checksummed JSON, atomic writes, rolling backups | Foundation |
| Migration | Input classification, achievement fixture, malformed-entry handling | Export/conversion UI incomplete |
| Music | Authored scores exist for menu and all four modes | Best accepted presentation asset so far |
| SFX | Class pools and semantic stingers exist | Usable prototype; needs mix and stronger source layers |
| Art/UI | Code-drawn environment lines, Unicode pieces, tiny weapon overlays, mode palettes, cards, event text | Rejected as the production look |

Current verification on August 9, 2026:

- `npm run test:v2`: **34 passing**.
- `npm run build:v2`: **passing**.
- Most recent Electron suite: **13 passing scenarios**.
- Most recent server suite: **one broad passing integration scenario**.
- Review images and clips exist in `screenshots`, but they prove wiring and timing—not final quality.
- Gate 0 is preserved at commit `526b4ab`. The three-way piece study is preserved separately at commit `9679248` on branch `prototype/piece-directions` so rejected directions do not remain in the production tree.

## 4. Why the current art misses the goal

The first game looked more interesting because it used a small coherent vocabulary: recognizable Unicode chess silhouettes, CSS treatment, simple weapon accents, strong color, and direct event animation. It did not depend on unrelated painted assets, so it felt like one game.

The current v2 kept the glyph idea but flattened it into a technical UI:

- pieces look like symbols sitting on circles rather than combatants occupying a world;
- the same piece treatment is reused with palette swaps, so modes do not feel physically different;
- tiny line-art weapons do not create a readable silhouette or sell impact;
- backgrounds are mostly abstract lines behind a flat board;
- event words can become larger than the action and obscure the position;
- material, shadow, contact, and victim reactions are too weak;
- polished side panels make the unfinished board art more obvious.

The answer is not another batch of generated images. It is a small authored visual system that can be revised consistently.

## 5. New production art method

### 5.1 One master piece kit

Create six layered vector masters, designed in code-authored SVG and rendered by Phaser:

- body silhouette;
- face/crown/class landmark;
- weapon or power layer;
- rim-light mask;
- damage/break mask;
- ground contact shadow;
- optional mode ornament.

At normal board size, every piece must read instantly in solid black. Detail is allowed only after the silhouette passes at 48–64 pixels.

| Class | Visual verb | Weapon/power | Capture identity | Defeat material |
|---|---|---|---|---|
| Pawn | Surges | Short spear/dagger | Low forward lunge | Ceramic chip and cloth snap |
| Knight | Dives | Lance/long blade | Arcing leap and skid | Armor buckle and sparks |
| Bishop | Cuts | Crozier/ritual blade | Diagonal light slash | Glass/holy fracture |
| Rook | Crushes | Ram/cannon gauntlet | Linear charge and recoil | Masonry collapse |
| Queen | Commands | Orbiting blade/orb | Fast multi-axis strike | Crown-tone shatter |
| King | Executes | Greatsword and crown aura | Deliberate finishing blow | Bell, stone fall, extinguished light |

Two sides share geometry and differ through material, light direction, heraldry, and palette. Four-player variants use the same masters with controlled side accents.

### 5.2 Four environments, one shared camera grammar

- **Battle — Iron Cathedral:** basalt board, cyan/orange war light, iron arches, sparks, banners, distant mechanisms.
- **Classic — Velvet Ossuary:** bone/ivory board, wine velvet, brass card table fittings, candle smoke, occult inlay.
- **Crown — Shattered Palace:** broken royal floor, House-specific banners and weather, visible road toward the King.
- **Regicide — Obsidian Throne Room:** black stone, gold mechanisms, candles, organ pipes, dynasty banners, throne depth.

Each environment uses a foreground frame, board plane, middle-distance architecture, background depth, and one or two ambient motions. It must look like a miniature stage, not a wallpaper.

### 5.3 Animation grammar

- Normal move: 120–180 ms travel and a short settle.
- Capture: 80–140 ms anticipation, 40–80 ms synchronized contact/hit-stop, 180–400 ms victim release.
- Check: local king pulse, short camera push, restrained wordmark.
- Mate: class-specific finisher, music cut, royal reaction, hit, emblem, result; 1.2 seconds by default and always skippable.
- Full, Fast, Reduced VFX, and Reduced Motion consume the same semantic events and end on the same frame/state.
- Event typography sits near the involved squares or in a dedicated cinematic band. It never covers most of the board.

### 5.4 The visual approval rule

No broad content production resumes until one Battle benchmark contains:

- a finished Iron Cathedral board;
- all six approved silhouettes for both sides;
- quiet movement for every class;
- a knight-versus-pawn capture;
- a rook-versus-heavy-piece capture;
- one promotion;
- one check pulse;
- one rook or queen checkmate finisher;
- Full, Fast, Reduced VFX, and Reduced Motion recordings;
- a clean readable final position after every effect.

Approval uses a title-free screenshot and 15–20 second clip at 1080p. If the still frame looks weak, effects are not allowed to hide it.

## 6. Music and sound plan

### 6.1 Preserve what worked

Keep the accepted harmonic and instrumental identities:

- **Menu:** 60 BPM royal gothic organ, bells, restrained choir.
- **Battle:** 96 BPM industrial-orchestral pressure.
- **Classic:** 104 BPM occult noir jazz.
- **Crown:** 80 BPM dark royal journey.
- **Regicide:** 60 BPM organ, bowed strings, bells, stone-room ritual.

### 6.2 Make the scores seamless and less repetitive

Rebuild each score as a modular authored arrangement:

- one non-looping four-bar intro;
- six or more compatible eight-bar sections;
- calm, active, and crisis orchestration sharing tempo, key, bar count, and downbeat;
- deterministic transition graph with no immediate repeat;
- motif budgets so bells, choir, timpani, lead melody, and large cadences do not fire every section;
- bar-quantized scheduling in Web Audio;
- continuous ambience/reverb bed across section changes;
- at least 3–5 minutes before the same body path repeats.

Loop masters are rendered across multiple traversals and cut from a middle traversal so reverb exists on both sides of the boundary. The decoded OGG—not only the WAV—must survive 30 automated boundaries without a click, silence gap, phase jump, or abrupt tail.

### 6.3 SFX are not “all MIDI”

MIDI can make bells, organ hits, brass stabs, strings, tonal magic, and royal stingers. It is the wrong source for every impact.

Each gameplay sound uses a deliberate stack:

1. timing transient;
2. physical body;
3. attacker-class signature;
4. victim-material reaction;
5. current-room tail.

Common actions need at least four deterministic variations. Captures briefly duck music before contact, and the strongest transient lands on the hit-stop frame. Source, creator, license, edits, render settings, and checksum stay in the asset manifest.

## 7. Architecture we keep

All game changes continue through one authoritative seam:

```ts
interface GameSession {
  view(viewer: ViewerId): SessionView;
  submit(
    actor: ActorId,
    commandId: string,
    expectedSequence: number,
    command: GameCommand
  ): StepResult;
  snapshot(): SaveV2;
}
```

Rules:

- Renderers, bots, animations, and network clients never mutate game state directly.
- All randomness comes from the saved seeded RNG.
- Private hands, rewards, Fog information, hidden Jokers, and seat tokens are filtered before leaving the authoritative session/server.
- A semantic event drives rendering and sound; presentation can be skipped without skipping the rule event.
- Standard/Chess960 may use packaged Stockfish. Every other mode searches the shared legal move generator in a worker.
- One save format, one networking path, one audio director, and one move generator serve every supported mode.

## 8. Execution roadmap

### Gate 0 — Protect the current baseline

**Status: complete at `526b4ab`.**

- Put `v2` under version control without touching original files.
- Record the current passing core/build/Electron/server evidence and asset checksums.
- Remove rejected AI-art experiments and temporary masters from release packaging while retaining any intentionally archived research outside production assets.
- Freeze original Battle and Classic behavior into read-only fixture inputs.

**Pass condition:** the current prototype can be restored exactly and all baseline commands are green from a clean checkout.

### Gate 1 — Battle art and impact benchmark

**Status: benchmark implemented and recorded; visual approval remains.** The Herald direction is now the production piece kit, the Iron Cathedral is a staged board environment, and the automated benchmark covers Knight capture, Rook heavy capture/checkmate, promotion, check, and all four presentation presets. The 15.6-second acceptance recording is `review/battle-herald-acceptance.webm` (kept outside production packaging).

- Write a one-page art bible: silhouettes, proportions, palette, materials, typography, VFX shapes, camera rules, and forbidden treatments.
- Replace the current glyph-plus-line-weapon prototype with the six layered vector masters.
- Rebuild the Iron Cathedral as a staged environment with board contact and depth.
- Implement the benchmark movements, captures, promotion, check, mate, and four presentation presets.
- Remaster the corresponding movement/capture/victim sounds around exact animation timing.
- Record the title-free acceptance still and clip.

**Pass condition:** the board looks authored in a still frame; all six classes are readable; the clip feels like a chess edit without hiding the game state; the user accepts the direction before it is propagated.

### Gate 2 — Shared presentation kit and four mode identities

**Status: in progress.** Mode-aware frame materials, compact non-mate cinematic bands, Velvet Ossuary chandelier/smoke, Shattered Palace ruins and House UI color, Obsidian organ architecture, and mode-specific sidebar treatments now share the Herald renderer. Current evidence is `screenshots/classic-herald-production.png`, `screenshots/crown-herald-production.png`, and `screenshots/idle-herald-production.png`; final 20-second approval sequences remain.

- Convert the approved Battle layers into reusable Phaser components rather than duplicated animations.
- Build Velvet Ossuary, Shattered Palace, and Obsidian Throne Room with their own material and prop kits.
- Give Classic cards, Crown rewards/Decrees, and Regicide upgrades the same edge, type, material, and motion discipline as their boards.
- Remove giant generic event words; create restrained event badges and a separate mate/boss cinematic band.
- Extend modular music sections and mode-specific stingers.
- Capture one approved 20-second sequence per mode.

**Pass condition:** each mode is identifiable without its title, but all four still look like one product.

### Gate 3 — Joker's Gambit Classic parity

**Status: in progress.** The original card-engine active family is authoritative: Black Market remains reusable, while Cloning/Mirror Scribe, Terror/Dread Visage, Wes/Silent Fool, and Wickerbottom/Forbidden Archivist now execute through `submit()`, consume themselves where required, use saved RNG, resume exactly, and have target UI plus golden fixtures. Board-target actives and capture hazards remain.

- Complete every remaining passive Joker, including Heavy Rook, Webber, Wormwood, Wurt, occult privacy, flowers, webs, tentacles, catapults, and haunted pieces.
- Complete every active Joker with deterministic target commands: Cloning, Terror, Wes, Wickerbottom, Woodie, Warly, Wigfrid, Wortox, Winona, Wendy, WX78, Maxwell, and Wanda.
- Preserve Black Market’s reusable behavior, all internal IDs, five Joker slots, five-card hand, Luck odds, capture rewards, rarity, reorder/replace/discard behavior, and save compatibility.
- Add server-side privacy and command validation for every active effect.
- Add golden fixtures for every Joker, Luck card, reward choice, invalid target, expiry, hazard, save/resume point, bot action, and online private view.
- Finish target-selection UI, tactile card motion, reward-chain escalation, and effect-specific sound.

**Pass condition:** equivalent original seeds and decisions reach equivalent golden states, except for documented bug fixes and renamed presentation text.

### Gate 4 — Crown Run complete campaign

- Replace generic catalog entries with 36 meaningful Tactics, 24 Relics, nine Decrees, three distinct Houses, and 18 unlocks.
- Validate the first Court’s curated legal positions and objectives before authoring Courts Two and Three.
- Finish nine encounters total: two Trials and one King per Court.
- Implement deterministic rewards, Favor shops, boss-secured Crowns, defeat, exact resume after every move/reward/purchase, and persistent unlock progression.
- Give every Decree visible rules text, legal implementation, board telegraph, AI awareness, and a fixture.
- Complete House palettes, boss cinematics, shop/victory/defeat cues, and a 30–45 minute pacing pass.

**Pass condition:** multiple seeded runs can be started, saved at any decision, resumed exactly, won or lost, and replayed deterministically.

### Gate 5 — Regicide Eternal complete dynasty

- Implement seven League matches, two Rival House matches, and one Throne match per season.
- Make Aggressive, Positional, and Chaotic doctrines alter evaluation, openings, and tie-breaking without changing legality.
- Run the watched court cinematically and up to three Parallel Courts legally in workers.
- Complete Library, Treasury, Hourglass, and Parallel Court upgrade trees, costs, caps, and UI.
- Complete Ascension rewards, permanent Crowns, doctrine/cosmetic unlocks, and modest starting choices.
- Preserve deterministic eight-hour offline Souls, idempotence, and backward-clock rejection; never invent offline move histories or wins.
- Replace Hint with three post-season economy/setup Decrees.

**Pass condition:** a complete dynasty can be played, closed, resumed, finished, and ascended without duplicate rewards or fabricated results.

### Gate 6 — Battle rules and multiplayer parity

- Complete Standard, Chess960, Three-Check, Atomic, King of the Hill, Fog, Antichess, Crazyhouse, Four-Player Teams, Four-Player FFA, Bughouse, Chaturaji, Setup Chess, Petrified, and Superchess.
- Verify every permitted modifier subset and reject every unsupported combination before start or load.
- Finish variant-aware bots, drops, multi-seat completion, surrender, clocks, saves, analysis, PGN where applicable, tutorials, and achievements.
- Add direct fixtures for every rule, modifier intersection, hidden-information view, four-seat result, Bughouse transfer, and restore point.
- Add production special-rule VFX/SFX for castling, drop, Atomic explosion, Three-Check, hill victory, elimination, and mate.

**Pass condition:** every advertised variant finishes locally and online from deterministic fixtures with correct seat-filtered views.

### Gate 7 — Online production hardening

- Complete reconnect, creator departure, server restart, clocks, stale/duplicate commands, invalid seats, payload caps, chat rate limits, wait/bot replacement, everyone-disconnected pause, expiry, and transaction recovery tests.
- Cover Battle two/four-player/Bughouse and Classic private state.
- Package a configurable `wss://` endpoint and deploy the Node server behind Caddy TLS on the Linux VPS.
- Keep private room codes only; no accounts, rankings, matchmaking, spectators, or voice in v2.0.

**Pass condition:** no player acts as host, the creator can leave forever, the server can restart, and remaining seats can reconnect to the exact saved session.

### Gate 8 — Migration and data protection

- Finish the v1.8.5 bridge exporter and archived manual exporter.
- Import settings, every `chessUltimate_saves_v1:*` record, progress, statistics, all 61 achievement IDs/dates, Classic unlocks, and Regicide/Idle keys once per content hash.
- Convert supported saves without modifying source data.
- Keep malformed and legacy-only records visible in a report with export and explicit delete controls.
- Verify repeat imports, partial/corrupt inputs, rolling backup recovery, and exact Classic compatibility.

**Pass condition:** migration is idempotent and nothing is silently discarded or rewritten.

### Gate 9 — UX, accessibility, performance, and content finish

- Complete launcher, saves, settings, tutorials, analysis, achievements, move history, corrupt-save recovery, and first-run guidance.
- Add keyboard/controller navigation, scalable UI, color-safe highlights, accessible status/move log, reduced flash, cue captions, and independent Master/Music/Ambience/SFX/UI controls.
- Test Full, Fast, Reduced VFX, and Reduced Motion at 720p, 1080p, and 1440p.
- Meet visible input feedback under 100 ms, 60 FPS at 1080p on a GTX 1060-class GPU, and at least 30 FPS reduced-VFX on integrated graphics.
- Audit every production audiovisual file for provenance, license, checksum, sample rate, peak, loop behavior, and packaging inclusion.

**Pass condition:** all four modes can start, play, save, quit, resume, and finish through an accessible, responsive interface with no AI-generated production art.

### Gate 10 — Release

- Run full core, golden, seed, dynasty, migration, online, security, visual, audio, and packaged-build suites.
- Audit CSP, IPC, paths, external links, injection, dependencies, licenses, checksums, and build contents.
- Build and sign Windows x86-64.
- Verify migration and online recovery on a clean Windows machine.
- Deploy and supervise the Linux server.
- Archive v1 untouched and expose the three experiments only behind their permanent warning.

## 9. Immediate work queue

1. **Done:** version and freeze the current v2 baseline at `526b4ab`.
2. **Done:** write the visual bible and compare three non-generated, live Phaser piece directions.
3. **Done:** select Herald for readability, personality, and animation potential; preserve the study only on the prototype branch.
4. **Done:** refine all six Herald masters and rebuild the Iron Cathedral board around physical depth and contact.
5. **Done:** build Knight capture, Rook heavy capture/checkmate, promotion, and local check benchmarks with synchronized semantic SFX.
6. **Now:** review the Herald still frame and acceptance clip before approving Gate 1.
7. Only after Gate 1 approval, propagate the presentation kit and resume full Classic mechanics.

The current partial Classic effect-state additions may remain in the code, but no new large mechanic batch should outrun the art benchmark.

## 10. Definition of done

Chess Ultimate v2 is complete only when:

- the four supported modes have distinct, approved audiovisual identities;
- the art looks authored and contains no generated production images;
- Battle and Classic match their original behavioral fixtures;
- Crown completes a deterministic three-Court run;
- Regicide completes and ascends a deterministic dynasty;
- Battle and Classic work authoritatively online after creator departure and server restart;
- all supported data migrates non-destructively;
- every presentation preset preserves state, RNG, clocks, and replay order;
- every shipped asset has provenance and legal permission;
- the signed Windows build and deployed Linux server pass release verification;
- no gate in this document remains partial, inferred, or accepted only because a menu launches.
