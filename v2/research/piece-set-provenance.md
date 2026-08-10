# Human-Designed Chess Piece Foundations

Research date: 2026-08-09

## Decision

Use the **Cburnett standard SVG set, sourced directly from Wikimedia Commons and elected under its BSD 3-clause option**, as the anatomical foundation for the first Knight-versus-Pawn production proof.

This is the best fit for Chess Ultimate v2 because it is already native SVG, was designed at a 45 × 45 board-piece size, has immediately recognizable Staunton silhouettes, and has the least restrictive modification and redistribution terms of the three credible options examined. It can be recolored, split into authored animation layers, and shipped in a proprietary or open game without requiring the game's code or unrelated artwork to adopt another license. The required BSD notice, conditions, and disclaimer still need to ship.

The recommendation is deliberately a **foundation**, not a proposal to ship stock Cburnett unchanged. Preserve its readable proportions, then redraw surface breaks, armor, weapons, material edges, and animation joints in Chess Ultimate's own visual language. That approach retains human-designed structure without making the board look like a generic web chess client.

This is a provenance and license-engineering assessment, not legal advice.

## Comparison

| Rank | Foundation | Upstream format | License path | Proprietary-game fit | 48–64 px readability | Knight/Pawn layer work |
|---:|---|---|---|---|---|---|
| 1 | Cburnett | Individual SVG | Elect BSD 3-clause from the upstream multi-license grant | Excellent; retain notice and disclaimer, no share-alike | Excellent; nominal source size is 45 × 45 | Knight is already four paths; pawn needs one deliberate manual split |
| 2 | Noto Sans Symbols 2 | Font plus editable Glyphs source; no official per-piece SVG package | SIL OFL 1.1 | Good, but extracted/modified glyph assets should conservatively remain OFL | Excellent functionally; official proof renders them at 20 pt | More conversion and semantic regrouping; knight has five unnamed contours, pawn two |
| 3 | Skak | METAFONT source | LPPL 1.3c | Compatible with aggregation, but derived-asset distribution is comparatively burdensome | Good; purpose-built for chess diagrams and supplied at several design sizes | Best semantic knight source, but requires a custom conversion and a manual pawn split |

## 1. Cburnett standard SVG set

### Authorship and provenance

The source pages identify **Cburnett** as the author, the work as self-authored in Inkscape on 27 December 2006, and each standard piece as an SVG on a transparent 45 × 45 canvas. The [white Knight source page](https://commons.wikimedia.org/wiki/File:Chess_nlt45.svg) and [white Pawn source page](https://commons.wikimedia.org/wiki/File:Chess_plt45.svg) provide the relevant authorship, creation date, dimensions, revision history, and license declarations. Wikimedia's [standard SVG piece index](https://commons.wikimedia.org/wiki/Template:SVG_chess_pieces) identifies the family as pieces originally created by Cburnett for computer applications.

The current files have received later mechanical adjustments from other Commons contributors. Therefore, production should pin the exact file-page revision and checksum actually imported rather than describing the asset merely as “Cburnett from the internet.” Commons exposes both revision history and a structured SHA-1 on each source page.

### Exact license obligations

Each inspected standard-piece page publishes the work under several licenses and explicitly permits the recipient to select one. The BSD option is the familiar three-clause grant: source and binary redistribution with or without modification are allowed if the copyright notice, conditions, and disclaimer are retained; the author's or contributors' names may not endorse the product without permission. The Knight page states all of those terms and says the license may be selected by the recipient; the Pawn page contains the same grant. See the [Knight licensing section](https://commons.wikimedia.org/wiki/File:Chess_nlt45.svg#Licensing) and [Pawn licensing section](https://commons.wikimedia.org/wiki/File:Chess_plt45.svg#Licensing).

For Chess Ultimate, elect **only the BSD option** in the provenance manifest. Do not label the imported files CC BY-SA or GPL, because doing so would create needless share-alike or copyleft obligations that the author did not require when BSD is selected.

Required release handling:

- Preserve the full BSD copyright notice, three conditions, and disclaimer in the packaged third-party notices.
- Identify Cburnett and later file contributors through the pinned Commons file pages; do not imply endorsement.
- Record each downloaded file-page revision, upstream URL, SHA-256, import date, and every material modification.
- Keep Chess Ultimate's derivative SVG source in the repository for maintainability, although BSD itself does not impose source disclosure.

There is **no share-alike requirement** under the selected BSD grant. The modified piece SVGs, animation code, game code, and unrelated art may remain under the project's chosen licenses.

### SVG availability and small-size readability

All twelve ordinary black/white pieces are downloadable as individual, transparent SVGs. The source files are nominally 45 × 45, and the file pages provide 60-pixel previews as well as larger rasterizations. That is unusually direct evidence for the target: the silhouettes were authored for essentially the same board size as Chess Ultimate's 48–64 px pieces, not reduced from concept art.

At target size the large base masses, piece-class crowns, and black outline remain identifiable. The familiar proportions also reduce the recognition cost when VFX, weapon trails, palette changes, or perspective treatment are added. The main visual risk is not readability but familiarity: unchanged Cburnett will look like a standard chess website. The production redraw must supply the game's material and motion identity.

### Knight and Pawn animation-layer practicality

The current white Knight SVG contains four paths inside one group: a rear/base silhouette, a head-and-neck silhouette, an eye, and a nostril/detail. That is a strong starting seam for separate base, torso/head, and facial/accent layers. The neck needs a newly drawn overlap patch so the head can lunge or recoil without exposing a gap.

The white Pawn is one continuous path. It is easy to render but is not animation-ready. Split it manually into at least `base`, `body/collar`, `head`, and `front highlight` while preserving the original outer silhouette at rest. This is a small, bounded redraw rather than an automated vector segmentation task.

Practical assessment: **best overall**. The Knight is close to animation-ready, the Pawn split is simple, and the exact 45-pixel design target is ideal for the acceptance clip.

## 2. Noto Sans Symbols 2

### Authorship and provenance

The current upstream is Google's verified Noto organization repository, [notofonts/symbols](https://github.com/notofonts/symbols). Its copyright file names **The Noto Project Authors** rather than an individual chess-piece designer; the repository's [AUTHORS.txt](https://github.com/notofonts/symbols/blob/main/AUTHORS.txt) is the authoritative attribution. That is solid institutional provenance, but it does not give Chess Ultimate a named individual artist for the twelve chess glyphs.

The editable source explicitly maps the Unicode chess repertoire: U+2654–U+265F are present as white and black King, Queen, Rook, Bishop, Knight, and Pawn glyphs. The pinned source inspected for this report is commit [`d8bee720`](https://github.com/notofonts/symbols/tree/d8bee72031076afc4177f005f1f2e69732fac050); the [white Knight glyph](https://github.com/notofonts/symbols/blob/d8bee72031076afc4177f005f1f2e69732fac050/sources/NotoSansSymbols2.glyphspackage/glyphs/knightW_hiteC_hess.glyph) and [white Pawn glyph](https://github.com/notofonts/symbols/blob/d8bee72031076afc4177f005f1f2e69732fac050/sources/NotoSansSymbols2.glyphspackage/glyphs/pawnW_hiteC_hess.glyph) are first-party editable outlines.

### Exact license obligations

Noto Symbols is licensed under the [SIL Open Font License 1.1](https://github.com/notofonts/symbols/blob/main/OFL.txt). The upstream README also states the license directly. OFL permits use, study, copying, merging, embedding, modification, redistribution, and sale of modified or unmodified Font Software, subject to these material conditions:

- The Font Software or an individual component cannot be sold by itself.
- Bundled copies must contain the copyright notice and OFL text.
- Modified versions cannot use a declared Reserved Font Name without permission. The inspected Noto Symbols copyright header declares no Reserved Font Name, but a modified production derivative should still be given a Chess Ultimate-specific asset name to avoid confusion.
- The copyright holder's or authors' names cannot be used for endorsement except as attribution.
- Font Software, including derivatives or format ports, remains entirely under OFL; it cannot be relicensed as proprietary.

The last point matters for SVG extraction. OFL defines a modified version to include changing formats or porting the Font Software to a new environment. The conservative, release-safe interpretation is that SVG outlines exported from these glyphs—and Chess Ultimate modifications based on those outlines—remain OFL assets. That obligation applies to the font-derived assets, **not to documents made with the font, game code, or unrelated assets**. OFL expressly allows the font to be bundled with software.

### SVG availability and small-size readability

The official project publishes OTF/TTF builds and editable `.glyphspackage` source, but it does not publish the chess pieces as a ready-to-import twelve-file SVG set. The project's [official build page](https://notofonts.github.io/symbols/) links current font builds and proof sheets. Converting only U+2654–U+265F to SVG is technically straightforward, but it adds a reproducible font-to-path tool and an asset-license boundary that Cburnett does not need.

The official [Noto glyph proof](https://notofonts.github.io/symbols/proof/NotoSansSymbols2/Regular-diffbrowsers_glyphs.html) renders the chess glyphs at 20 pt, already below the proposed 48–64 px game size. The shapes are therefore functionally safe at the target size. Their limitation is stylistic: they are typographic Unicode symbols, with a compact, neutral voice that provides less immediate “battle piece” character than either Cburnett or Skak.

### Knight and Pawn animation-layer practicality

At the pinned revision the white Knight is expressed as five closed contours and the white Pawn as two. Those contours are editable, but they are not named as anatomical parts. A tool can export them to paths, yet an artist still has to decide which contours become `base`, `head`, `mane/neck`, and accents. The Pawn again needs a manual semantic split for squash, stagger, or defeat reactions.

Practical assessment: **excellent fallback for a maximally conservative, typographic board**, but slower to turn into expressive animation layers and less distinctive as an art foundation.

## 3. Skak chess font

### Authorship and provenance

Skak is a long-running chess-diagram font and LaTeX package. The official [CTAN package record](https://ctan.org/pkg/skak) identifies version 1.5.3, describes it as fonts and macros for chess diagrams, says it builds on work by **Piet Tutelaers**, and names **Torben Hoffmann** as maintainer. The official repository is [lehoff/skak](https://github.com/lehoff/skak).

The pinned source inspected for this report is commit [`31b40a89`](https://github.com/lehoff/skak/tree/31b40a8987d2890a879f604ae10c2faf07f09436). Its [METAFONT piece source](https://github.com/lehoff/skak/blob/31b40a8987d2890a879f604ae10c2faf07f09436/mf/skakbase.mf) explicitly notes Hoffmann's smaller pieces and revised Knight and defines the geometry used by the piece glyphs.

### Exact license obligations

The package is under [LPPL 1.3c](https://github.com/lehoff/skak/blob/master/LICENSE), also confirmed by CTAN. LPPL allows use and local modification. For distribution, the important rules in the [official LPPL text](https://www.latex-project.org/lppl/lppl-1-3c/) are:

- A complete, unmodified Work may be redistributed.
- A non-maintainer's Derived Work must identify itself as modified, carry a prominent change notice or reference to a complete change log, avoid implying upstream support, and ship either the complete unmodified Work or sufficient information to obtain it.
- A Compiled Work made from a Derived Work must be accompanied by that Derived Work, with the same conditions met.
- Alternative-format distribution does not erase those obligations.
- LPPL explicitly places no restrictions on unrelated works or aggregation.

Therefore Skak does **not** require Chess Ultimate's code or unrelated assets to use LPPL. It does, however, create more packaging work around a derivative SVG set than BSD or OFL: the derived sources and change record must travel with the compiled assets, and upstream retrieval information must be clear.

There is a convenient community conversion at [MuTsunTsai/skak-svg](https://github.com/MuTsunTsai/skak-svg), whose README credits Tutelaers and Hoffmann and describes the METAFONT-to-SVG process. Do **not** import those SVG files for production: the inspected repository revision contains no explicit license file or grant for the converter's manual corrections. A public repository is not itself permission to redistribute. If Skak is chosen, generate vectors reproducibly from the licensed official upstream and satisfy LPPL directly.

### SVG availability and small-size readability

Official Skak is a font source, not a ready SVG pack. It provides METAFONT variants named for 10, 15, 20, and 30 design sizes and is specifically intended for printed chess diagrams. That is strong functional evidence that its silhouettes survive below the game's target size. The heavier, rounder forms also tolerate texture overlays well. A 48–64 px Electron render test would still be required after conversion because the conversion and stroke treatment can change perceived weight.

### Knight and Pawn animation-layer practicality

Skak has the strongest semantic Knight source of the three: `skakbase.mf` names separate paths for `knight`, `ear`, `eye`, `nose`, `mouth`, and `neck`. A custom conversion can retain those boundaries and make expressive head, ear, and facial motion straightforward.

The Pawn is defined as one contour path, so it still needs a manual split. More importantly, the project must first establish a deterministic METAFONT-to-SVG pipeline that preserves layers instead of flattening them. That conversion and LPPL packaging work offsets the Knight's superior source organization.

Practical assessment: **artistically promising, operationally third**. It is worth revisiting if the Cburnett proof feels too familiar after the authored redesign, but it is not the shortest safe path to the first acceptance clip.

## Copyleft boundary summary

The licenses do not have the same downstream effect:

- **Cburnett under BSD:** permissive. Retain notices; modified SVGs may use the project's asset license. No source or share-alike duty.
- **Noto under OFL:** asset/font copyleft. Bundling with proprietary software is allowed, but the font-derived SVGs and their modifications should remain OFL and ship with the notice/license. Unrelated code and art are unaffected.
- **Skak under LPPL:** derived-work conditions attach to Skak-derived files and their corresponding source/change information. LPPL explicitly exempts unrelated aggregated works, so the game is unaffected, but the asset-release procedure is heavier.

“Copyleft does not contaminate unrelated code” does not mean “no obligations.” Each imported asset must remain traceable as a separate work in the asset manifest and packaged notices.

## Recommended import procedure

1. Download the twelve Cburnett standard-transparent SVGs directly from their Wikimedia Commons file pages, not from Lichess or another redistribution whose repository-level license could muddy provenance.
2. For every file, record the exact Commons page revision, original filename, source URL, upstream SHA-1 if published, locally calculated SHA-256, author/contributor history, selected license `BSD-3-Clause`, and import date.
3. Add the full selected BSD notice and disclaimer to the packaged third-party notices before the first build containing the assets.
4. Preserve an untouched `upstream` copy and create separately named `derived` source files with a concise change log. BSD does not require this separation, but it makes the art provenance auditable.
5. Build only the Knight and Pawn first. Maintain the Cburnett resting silhouette while creating named layers for animation and Chess Ultimate-specific material treatment.
6. Render both sides at exactly 48, 56, and 64 px on the lightest and darkest production squares. Accept only if piece class, side, selection state, and capture pose remain readable without glow.
7. Produce the Knight-versus-Pawn capture clip with effects disabled once and enabled once. If the no-effects version is not already visually convincing, fix the piece drawing rather than hiding it under particles.
8. Do not expand to the other ten piece/color files until that proof passes the art gate.

## Recommendation in one sentence

Start with **Cburnett under BSD-3-Clause**, treat it as human-authored anatomy rather than finished art, and invest the saved licensing/conversion effort in the layered Knight/Pawn redraw, material language, and capture choreography that will make Chess Ultimate look authored instead of generated.
