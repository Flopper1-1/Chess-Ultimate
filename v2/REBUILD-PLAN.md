# Chess Ultimate v2 — Recovery and Completion Plan

Updated August 9, 2026 from the verified working build. This is the canonical execution plan for `v2`. It replaces every earlier v2 plan where they disagree.

This plan does not call a prototype “done” because it launches. It separates four states:

- **verified foundation:** reusable architecture protected by tests;
- **mechanically partial:** real rules exist, but parity/content is incomplete;
- **presentation prototype:** timing and rendering are wired, but the result is not approved art;
- **production approved:** the still frame, motion, sound, accessibility, and game readability all pass together.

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
- Start the production pieces from an established, human-designed, license-verified chess font or SVG set. Redraw and separate it into authored vector layers for animation instead of asking a generator to invent finished art.
- Build environments and effects from edited SVG, Phaser geometry, typography, particles, lighting, and provenance-recorded textures only where they materially help.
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
| Battle | Standard perft; defining fixtures for Superchess, Antichess, Atomic, Three-Check, Hill, Crazyhouse, Petrified, Setup, and Chess960 edge castling; team alliances/no-move completion; Bughouse transfer | Core parity substantially improved; modifier intersections and full match/online breadth remain |
| Classic | All 39 legacy Joker IDs and four Luck IDs are named in executable fixtures; hands, gating, rewards, permission/draw/capture/economy passives, card-engine actives, targeted rites, hazards, movement replacements, timed effects, Siege Rook push, and deterministic Maxwell possession run through the authoritative session | Broad parity baseline; tuning and edge cases remain |
| Crown | One scripted first-Court loop demonstrates Trial, reward, shop, boss Decree, victory, Crown award, and exact resume | Identity prototype only |
| Regicide | Watched chess, one deterministic parallel result, upgrade purchase, offline Souls, Throne labeling, and Ascension reset exist | Identity prototype only |
| Bots | Stockfish bridge for Standard/Chess960 and deterministic internal search for other rules | Foundation; strength/tuning incomplete |
| Online | Private rooms, tokens, authoritative commands, SQLite state, restart recovery, creator departure, chat escaping | Foundation; hardening incomplete |
| Saves | Versioned checksummed JSON, atomic writes, rolling backups | Foundation |
| Migration | Input classification, achievement fixture, malformed-entry handling | Export/conversion UI incomplete |
| Music | Authored scores exist for menu and all four modes | Best accepted presentation asset so far |
| SFX | Movement/victim cues remain clean deterministic DSP; captures and semantic stingers are locally rendered MIDI-sample/DSP hybrids, with ordinary landings and capture contact aligned to their animation | New listening proof; approval remains |
| Art/UI | Generated and mascot-like studies are rejected. The live proof now returns to severe classical chess glyphs with restrained code-authored weapon marks, obsidian/ember versus ivory/cyan materials, Full-mode edit choreography, and a split cinematic launcher | New visual proof; approval remains |

Current verification on August 12, 2026:

- `npm run test:v2`: **55 passing**.
- `npm run build:v2`: **passing**.
- Most recent Electron suite: **16 passing scenarios**.
- Most recent server suite: **one broad passing integration scenario**.
- Review images and clips exist in `screenshots`, but they prove wiring and timing—not final quality.
- Gate 0 is preserved at commit `526b4ab`. The three-way piece study is preserved separately at commit `9679248` on branch `prototype/piece-directions` so rejected directions do not remain in the production tree.

## 4. Why the current art misses the goal

The first game did not generate a set of painted pieces. It used standard Unicode chess glyphs, CSS color/glow/drop-shadow treatment, small emoji weapon accents, and DOM/Web Animations movement. That small coherent vocabulary made it feel more intentional than a collection of unrelated generated pictures.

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

### 5.1 Human-designed base, authored animation kit

First select one license-compatible, human-designed Staunton/gothic chess set by checking its source files, author, license, attribution requirements, and redistribution terms. Do not select by screenshot alone. Preserve the unmodified source and license in the asset provenance folder.

Then create six production vector masters by manually drawing or deliberately editing and separating that geometry into:

- body silhouette;
- face/crown/class landmark;
- transient weapon or power layer used only during action;
- rim-light mask;
- damage/break mask;
- ground contact shadow;
- optional mode ornament.

At normal board size, every piece must read instantly in solid black. Detail is allowed only after the silhouette passes at 48–64 pixels. The original Unicode treatment remains the fallback and a visual reference for clarity.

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

### 5.5 Art production rules

- No batch generation of portraits, backgrounds, cards, or pieces.
- No “painted concept art” is promoted directly into the game.
- Every new asset starts with a silhouette/material/role brief and is reviewed in the game at its real display size.
- Reuse is intentional: one piece kit, one effect grammar, four environment material kits. Variety comes from composition and motion, not mismatched images.
- Cards use typography, borders, sigils, engraving, and a limited set of authored symbols. They do not require 39 unrelated character portraits.
- Portrait-like cut-ins, if retained at all, use posterized vector profiles built from the same shape library as the pieces.
- The asset manifest records the base source, human author, license, every edit, and checksum.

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

### Gate 1 — Battle art reset and impact benchmark

**Status: third complete six-class and launcher proof implemented; approval remains.** The flat-neon Cburnett layer proof, manually drawn carved-gothic Pawn/Knight proof, live font-glyph set, and mascot-like custom silhouettes were rejected. Cburnett remains only as an audited BSD-3-Clause reference with exact upstream bytes, published SHA-1 values, revisions, contributors, import script, and checksums. The live proof now follows the original game's strongest principle: immediately recognizable classical chess glyphs, treated as ivory/cyan and obsidian/ember war relics, with restrained code-authored marks for Pawn dagger, Knight crossed blades, Bishop staff, Rook cannon, Queen orbit, and King sword. Ordinary Full-mode moves have direction wakes and landing seals; every Knight move arcs. Captures add a class title cut, anticipation, afterimage, authored trajectory, exact contact flash, victim recoil, debris, camera impulse, and letterboxed CHECKMATE finisher. The launcher is again a split cinematic title screen with a large identity field and four compact edition choices.

- Amend the art bible with the no-generated-art rules and the exact lessons from the original Unicode/CSS presentation.
- **Done:** audit Cburnett, Noto Symbols, and Skak against primary sources; select and import Cburnett under BSD-3-Clause.
- **Rejected:** the flat-neon Cburnett-derived proof and the carved-gothic SVG proof.
- **Rejected:** the unified font-glyph set; it remained generic and did not carry the old game's class personality.
- **In approval:** replace every live class with one hand-built vector silhouette plus a separately animated combat layer.
- **Done:** rebuild the Iron Cathedral board plane as dark teal gunmetal with grounded shadows and cyan/ember armies.
- **In approval:** use the split cinematic title screen rather than the rejected centered cover and four-poster row.
- **Rejected:** sampled/DSP hybrid impacts; simultaneous attacker/victim layers sounded mangled.
- **In approval:** regenerate clean class-specific DSP effects, schedule one attacker impact at contact, and keep music unchanged.
- **Review:** `review/launcher-title-v3.png`, `review/battle-relic-v3.png`, `review/battle-knight-v3.webm`, and `review/sfx-war-impact-v3.wav`.

**Pass condition:** the board looks authored in a still frame; all six classes are readable; the clip feels like a chess edit without hiding the game state; the user accepts the direction before it is propagated.

### Gate 2 — Shared presentation kit and four mode identities

**Status: identity wiring exists; visual approval has not begun.** Mode-aware frames, compact event bands, Velvet Ossuary smoke/chandelier layers, Shattered Palace ruins/House colors, Obsidian organ architecture, and mode-specific sidebars share the renderer. The existing screenshots prove routing only and must not be called production art.

- Convert the approved Battle layers into reusable Phaser components rather than duplicated animations.
- Build Velvet Ossuary, Shattered Palace, and Obsidian Throne Room with their own material and prop kits.
- Give Classic cards, Crown rewards/Decrees, and Regicide upgrades the same edge, type, material, and motion discipline as their boards.
- Remove giant generic event words; create restrained event badges and a separate mate/boss cinematic band.
- Extend modular music sections and mode-specific stingers.
- Capture one approved 20-second sequence per mode.

**Pass condition:** each mode is identifiable without its title, but all four still look like one product.

### Gate 3 — Joker's Gambit Classic parity

**Status: broad authoritative catalog baseline complete; edge-case parity remains.** Every one of the 39 Joker IDs and four Luck IDs is named by an executable fixture. Black Market remains reusable. Card-engine, targeted-rite, hazard, replacement-movement, timed-state, permission/draw, capture/insurance/privacy/victory, Pawn Shop/Clover, Heavy Rook/Siege push, and Maxwell bot-possession families execute through `submit()`, use saved RNG, resume exactly, and have golden coverage. The main remaining risks are invalid-target depth, private online effect views, balance tuning, and presentation polish.

- **Done:** implement the passive, hazard, privacy, insurance, economy, and Heavy Rook families.
- **Done:** implement Woodie, Wortox, WX78, Maxwell, and Wanda through deterministic authoritative commands.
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

**Status: direct core-family baseline in progress.** Superchess and Antichess now capture non-royal kings correctly; Superchess no-move positions draw; Atomic, Three-Check, Hill, Crazyhouse, Petrified, and seeded Setup behavior have direct end-state fixtures; Chess960 castling is atomic when a king or rook begins on a destination square; Four-Player Teams respects partner alliances and both Teams/FFA resolve immediately after no-move or king-capture elimination. Bughouse transfer, surrender, Board A/Board B team completion, deterministic clocks, and all four promotion directions are covered. Modifier intersections, analysis/PGN, tutorials/achievements, and complete online matrices remain.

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

Work proceeds in two narrow lanes so mechanics continue without mass-producing rejected presentation.

### Lane A — production identity

1. **Done:** preserve the deterministic renderer, semantic-event choreography, four presentation presets, and accepted MIDI score identities.
2. **Done:** audit and import Cburnett from Wikimedia Commons under BSD-3-Clause with byte verification and packaged provenance.
3. **Rejected:** the first flat-neon Knight/Pawn vector layers and permanently attached spears.
4. **Rejected:** the manually drawn carved-gothic SVG proof; it still looked generic and clashed with the other four live classes.
5. **Rejected:** the layered non-AI font-glyph family remained generic.
6. **Done:** rebuild Full capture timing around a brief class edit cut, anticipation, afterimage, class trajectory, contact flash, victim recoil, debris, camera impulse, and exact audio contact.
7. **Rejected:** the first cinematic split launcher still read as a dashboard.
8. **Rejected:** dense sampled/DSP SFX stacks sounded mangled; keep the approved music unchanged.
9. **Rejected:** the live glyph set, launcher composition, and current SFX still do not reach the requested chess-edit quality.
10. **Rejected:** the hand-built mascot-like silhouettes and centered cover still did not read like the original game's chess-edit identity.
11. **Done:** restore severe classical silhouettes, restrained authored weapon marks, a split cinematic title screen, clean landing timing, and locally rendered hybrid capture/stinger SFX.
12. **Rejected:** the v3 launcher still reads like a UI list; duplicate glyph rims and permanent weapon marks weaken the resting pieces; the hybrid SFX remain unsatisfying.
13. **Review:** the v4 proof uses a four-poster launcher, one monumental material silhouette per resting piece, and capture-only weapons/type.
14. **Now:** replace hybrid sample stacks with one clean deterministic class signature per effect while preserving every approved music file byte-for-byte.
15. Only after approval, propagate the accepted presentation kit to Classic, Crown, and Regicide.

### Lane B — Classic rules parity

1. **Done:** card gating, private hands, deterministic capture rewards, replacement, Black Market, the four card-engine actives, and the four targeted rites.
2. **Done:** implement and golden-test Webber webs, Wormwood flowers, and Wurt tentacles as one capture-hazard family.
3. **Done:** implement Woodie and Wortox as one movement/teleport family, including original check/mate/fork exclusions and exact armed-state resume.
4. **Done:** implement WX78, Maxwell, and Wanda as one timed-state family.
5. **Done:** expose and execute Siege Rook's normal-capture versus push command through the shared protocol.
6. **Done:** restore deterministic Maxwell possession through the shared command seam and the real Electron client.
7. **Next after the presentation proof:** close tuning and compatibility edge cases.
8. Add bot decisions, private online views, invalid-target tests, save/resume at each duration boundary, and tactile UI/SFX only after the rules are stable.

### Lane C — Battle rules parity

1. **Done:** replace opening-only confidence with direct defining fixtures for every two-player base family.
2. **Done:** restore non-royal king capture in Superchess/Antichess and atomic Chess960 castling for destination-overlap positions.
3. **Done:** enforce Four-Player Teams alliances and immediate victory after automatic no-move elimination.
4. **Done:** add authoritative surrender across two-player, four-player, Bughouse, the private-room protocol, saves, and the real client.
5. **Done:** add deterministic per-seat clocks through `GameSession`, including post-move increment, Standard timeout, four-player elimination, both simultaneous Bughouse boards, old-save key normalization, and exact resume.
6. **Done:** wire clock presets, accessible live display, local autosave/Continue, server-side ticking, command-time settlement, and bounded empty-room grace into the real Electron and authoritative-room paths.
7. **Done:** close Bughouse mate/team completion, four-color promotion and king-capture elimination, plus a real-client underpromotion selector.
8. **Done:** make Chess960 modifiers change setup/castling metadata, preserve Atomic + Crazyhouse behavior, define simultaneous Hill/Three-Check precedence, reject forged unsupported save combinations, and keep variant positions out of Stockfish.
9. **In progress:** authoritative rooms now preserve claimed-seat ownership separately from connection state, prevent reconnect-token duplication, reject wrong-seat/stale commands, transfer Bughouse captures across private board views, and permanently fill unclaimed `bot` seats after grace. Continue the remaining restart and seat-filter matrices.

No environment batch, portrait batch, or complete card skin batch begins before the new Battle presentation proof is approved. Mechanic work may continue because it does not lock in rejected art.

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
