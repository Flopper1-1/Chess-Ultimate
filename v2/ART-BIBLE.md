# Chess Ultimate v2 Art Bible

This document defines the production visual language. It is an implementation constraint, not a mood board.

## Direction

The game is **graphic theatrical gothic chess**. The board is calm and immediately readable while the player thinks. Important moves briefly become a tightly edited confrontation, then return to a clean chess position.

Production uses authored vector geometry, Phaser shapes, type, lighting, particles, and clearly licensed textures when necessary. It does not use diffusion-generated pieces, portraits, cards, environments, or icons.

The three-way piece prototype is preserved at commit `9679248` on branch `prototype/piece-directions`:

- Relic was readable but too close to the rejected glyph prototype.
- Effigy was atmospheric but made the six classes too structurally similar.
- Herald was the strongest technical prototype, but the resulting production attempt was rejected. Its semantic animation plumbing remains; its piece anatomy and full-body aura do not.

The first direct Cburnett layering proof was rejected: its flat neon tint and permanently attached spears looked like decorated game tokens, not physical chess pieces. Cburnett's human-designed standard SVGs remain an audited proportion reference, sourced directly from Wikimedia Commons under the offered BSD-3-Clause option. Exact upstream bytes, revisions, contributors, license, and checksums live under `assets/v2/pieces/cburnett`.

Production candidates use manually drawn Chess Ultimate SVG geometry with no generative image model. They retain recognizable Staunton proportions, a shared carved plinth, sculpted light-to-shadow material, and separable head/body articulation. Weapons and supernatural powers appear only during action; they are not glued to the idle silhouette.

## Shape language

Every piece is constructed at an 80-pixel reference tile from separable layers:

1. ground/contact shadow;
2. dark base/plinth;
3. class body/head articulation;
4. restrained engraving/rim detail;
5. restrained rim/highlight.

There is no permanent full-body disc or aura. Selection, check, haunting, protection, and other temporary states may use a local ground ring that disappears with the state.

The silhouette must remain identifiable at 48 pixels in solid black. A transient weapon or power may reinforce the capture verb, but it never rescues an ambiguous body or remain visible while thinking.

| Class | Primary shape | Combat verb | Weapon/power | Defeat language |
|---|---|---|---|---|
| Pawn | Sphere, narrow neck, compact column | Surges | Brief edge/blade trail | Ceramic chip and cloth snap |
| Knight | Angular horse head and forward chest | Dives | Spectral diagonal cut | Armor buckle and sparks |
| Bishop | Tall split mitre and diagonal body | Cuts | Crozier/ritual blade | Glass and sacred fracture |
| Rook | Wide crenellated tower | Crushes | Ram/cannon | Masonry collapse |
| Queen | Three-point crown and flared body | Commands | Orbiting blade/orb | Crown-tone shatter |
| King | Cross crown, broad shoulders, stable base | Executes | Greatsword | Bell, stone fall, extinguished light |

Rules:

- Outer contour is more important than internal detail.
- Body edges use two- or three-pixel dark strokes at the reference scale.
- One white highlight describes material; avoid airbrushed gradients and noisy surface detail.
- Side color is restrained by a dark material mix. Dark material occupies the base, outline, and recesses; the brightest color is reserved for edges, eyes, and action.
- Four-player palettes reuse identical geometry and preserve equivalent contrast.
- At 14×14 scale, remove small internal marks before shrinking the silhouette.

## Mode materials

Shared geometry connects the product; material, heraldry, lighting, and environment distinguish the modes.

| Mode | Ivory material | Enemy material | Accent | Physical world |
|---|---|---|---|---|
| Battle | Cyan-lit steel | Ember iron | Hot gold | Basalt, iron arches, sparks, machinery |
| Classic | Warm ivory/bone | Wine lacquer | Tarnished brass | Velvet, candles, smoke, card-table fittings |
| Crown | House metal or enamel | Rival royal enamel | Crown gold | Broken palace stone, banners, weather |
| Regicide | Pale ash metal | Oxidized teal stone | Old gold | Obsidian, organ pipes, candles, mechanisms |

A palette swap alone is not a mode identity. Each mode needs at least one unique board material, environmental motion, UI edge treatment, and semantic VFX shape.

## Board and environment

The board is a physical stage with five depth bands:

1. foreground frame;
2. board and contact shadows;
3. props immediately behind the board;
4. architecture and practical lights;
5. distant atmospheric depth.

Board requirements:

- Squares retain a stable light/dark value split under every effect.
- Pieces appear planted through contact shadow, consistent rim light, and a visible base.
- Legal moves, selection, last move, check, turn, and hidden information remain readable during animation.
- The thinking camera is fixed. Camera motion is reserved for decisive semantic events.
- Ambient motion is slow, sparse, and disabled by Reduced Motion.
- A still frame must look intentional before particles or camera effects are added.

## Movement and capture grammar

| Event | Timing | Presentation |
|---|---:|---|
| Ordinary move | 120–180 ms plus settle | Class easing, small shadow response, quiet sound |
| Capture anticipation | 80–140 ms | Attacker compresses; music/ambience briefly ducks |
| Contact | 40–80 ms | Weapon, transient, flash, hit-stop, and camera impulse share one frame |
| Victim release | 180–400 ms | Class/material-specific break, fall, burn, or dissolve |
| Check | Under 500 ms | Local king pulse, restrained push, short tonal sting |
| Mate/boss finish | Up to 1.2 s | Music cut, royal reaction, class finisher, emblem, result |

Pawn surges, Knight dives, Bishop cuts diagonally, Rook charges linearly, Queen accelerates and redirects, and King moves with deliberate weight. Reusing one capture tween with different colors is forbidden.

Full, Fast, Reduced VFX, and Reduced Motion consume the same semantic events and must finish on the same state. Hit-stop and camera shake never delay clocks or online authority.

## VFX and typography

The shared VFX vocabulary is limited to:

- directional slash/travel line;
- contact ring;
- material debris;
- class-colored residual glow;
- royal seal for rare events.

Ordinary captures use no full-screen title. `CHECK`, `MATE`, boss Decrees, Ascension, and rare Joker events may use a dedicated cinematic band. Text never covers most of the board and disappears before the next input decision.

Bright cyan, ember orange, ivory, Crown gold, blood red, and spectral violet are state/impact colors. They are not persistent decoration everywhere at once.

## Audio relationship

Visual contact and the main audio transient use the same event timestamp. A capture sound contains timing transient, physical body, attacker signature, victim material, and current-room tail. The mix creates weight; additional particles do not compensate for a weak sound.

## Acceptance checklist

A visual slice is accepted only when:

- all six classes are identifiable at normal and four-player scale;
- both sides remain distinct under color-vision simulation and grayscale;
- the board reads before, during, and after every effect;
- the still frame works without particles;
- contact animation, hit-stop, SFX, flash, and camera impulse align;
- Full, Fast, Reduced VFX, and Reduced Motion end on identical positions;
- a title-free clip identifies the mode through material, lighting, motion, and sound;
- no production asset has uncertain provenance or generated-image origin.
