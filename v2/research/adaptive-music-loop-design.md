# Adaptive Music Loop Design for Chess Ultimate v2

## Decision

Do not turn the approved 32-second launcher proof into one longer copy-pasted loop. Keep its D-minor identity, but rebuild it as a small musical system: a short one-time introduction, six compatible body sections, restrained instrumental variation, and exact bar-quantized playback. The target is roughly three to four minutes before the player hears the same complete path again.

This is a design inference from the sources below, not a claim that one duration fits every game. It balances recognition, variation, implementation risk, and the quiet concentration expected in a chess launcher.

## What the evidence supports

### Repetition needs familiarity and novelty

Szpunar, Schellenberg, and Pliner found an inverted-U relationship between repeated exposure and liking during focused listening: familiarity can initially improve liking, then excessive exposure can produce satiation. The effect was weaker during incidental listening. [Original study abstract and DOI](https://pubmed.ncbi.nlm.nih.gov/14979811/)

Vikram Dutta's player-interview study of video-game music similarly found that repetition can hurt enjoyment through overfamiliarity, while familiarity can also provide useful player feedback. [University of Huddersfield doctoral thesis record](https://pure.hud.ac.uk/en/studentTheses/the-repetition-of-video-game-music-its-impact-on-video-game-enjoy/)

For Chess Ultimate, the practical conclusion is not "avoid repetition." The crown motif should remain recognizable, but it should not fire at full volume every eight bars. Menu music may receive focused attention, so obvious bells, heavy timpani, bright choir attacks, and complete cadences need more rest than the underlying harmony and ambience.

### Use both horizontal and vertical variation

Audiokinetic's official Wwise model distinguishes horizontal re-sequencing from vertical variation of simultaneous layers. Current Wwise documentation implements those ideas with playlist containers that play segments in sequence or randomly, switch containers selected by game state, and aligned clips within music segments. [Wwise interactive-music overview](https://www.audiokinetic.com/en/public-library/2024.1.8_8898/?id=creating_interactive_music&source=Help) and [Wwise hierarchy documentation](https://www.audiokinetic.com/en/public-library/2024.1.7_8863/?id=building_interactive_music_hierarchy&source=Help)

Wwise's playlist editor also provides shuffle playback, weighted selection, and repetition limits; its shuffle mode removes an item from the pool until the pool resets and prevents the last item from immediately repeating. [Wwise Music Playlist Editor](https://www.audiokinetic.com/en/public-library/2024.1.5_8803/?id=music_playlist_editor&source=Help)

Chess Ultimate should use the same concepts without adding Wwise or FMOD:

- Horizontal: choose among musically compatible eight-bar body sections.
- Vertical: fade optional choir, bells, percussion, and upper strings over a stable organ/low-string foundation.
- Identity: keep the same tempo, key center, harmonic language, and four-note crown motif across the system.
- Memory: use a deterministic shuffle bag with no immediate section repeat, rather than unrestricted randomness.

### Transitions belong on musical boundaries

FMOD's official documentation uses tempo markers to establish bars and beats, quantizes transitions to musical intervals, and supports transition timelines between destinations. Its relative transition mode preserves the corresponding position within a bar or phrase. [FMOD authoring documentation](https://www.fmod.com/docs/2.03/studio/authoring-events.html) and [FMOD tempo quantization documentation](https://www.fmod.com/docs/2.03/studio/working-with-instruments.html)

Wwise likewise supports source exits on the next beat, bar, cue, or exit cue; destination entry cues; pre-entry and post-exit material; and configurable fades. [Wwise source and destination transition properties](https://www.audiokinetic.com/en/library/edge/?id=setting_source_and_destination_properties&source=Help)

Therefore, ordinary launcher and gameplay changes should wait for the next bar or phrase. Only deliberately composed stingers should interrupt immediately. All interchangeable sections and layers must share tempo, meter, length, downbeat, pickup convention, and harmonic boundary.

### Web Audio can schedule this accurately

The Web Audio specification defines `AudioBufferSourceNode` loop regions as the interval from `loopStart` up to, but not including, `loopEnd`. It also defines future playback scheduling in the `AudioContext` clock and time-based `AudioParam` automation. [W3C Web Audio specification: looping](https://www.w3.org/TR/webaudio-1.1/#looping-AudioBufferSourceNode), [scheduled source start](https://www.w3.org/TR/webaudio-1.1/#dom-audioscheduledsourcenode-start), and [AudioParam automation](https://www.w3.org/TR/webaudio-1.1/#AudioParam)

Ogg Vorbis records positions in decoded PCM samples and can declare a final boundary that discards trailing decoded samples. That makes sample-accurate assets possible, but the finished Electron decoder and playback path still need an audible boundary test. [Xiph Vorbis I specification](https://xiph.org/vorbis/doc/Vorbis_I_spec.html)

Use the audio clock, not `setTimeout()` or animation frames, to start the next section. For two-layer crossfades, use complementary equal-power curves rather than two linear gains, whose midpoint drops in perceived power.

## Launcher composition brief

Preserve the approved proof's core sound: 60 BPM, 4/4, D minor, cathedral organ, low strings, restrained wordless choir, ceremonial bells, and timpani.

### Form

| Part | Length | Purpose |
|---|---:|---|
| Intro | 4 bars / 16 seconds | Plays once on launch; establishes organ, room, and crown motif without a hard ending. |
| A: Crown | 8 bars / 32 seconds | Closest to the approved proof; full motif, restrained bell answer. |
| B: Procession | 8 bars / 32 seconds | Low strings and organ movement; no full melody. |
| C: Breath | 8 bars / 32 seconds | Sparse organ, distant choir, no timpani or bells. |
| D: Shadow | 8 bars / 32 seconds | Harmonic color and cello counterline; motif only as fragments. |
| E: Court | 8 bars / 32 seconds | Moderate ceremonial lift; choir enters gradually. |
| F: Return | 8 bars / 32 seconds | One controlled climax, then an unresolved handoff to A, B, or C. |

One pass through all six body sections lasts 3:12. The sequencing system should hear every section before resetting its bag, so the shortest complete body repetition is at least 3:12, while alternate legal orders make exact path repetition much less frequent.

### Anti-fatigue rules

- State the complete crown motif in A and F only. Elsewhere use one- or two-note shadows, inversion, slower augmentation, or no motif.
- Give bells a strict event budget: no more than two short appearances per 32-second section, and omit them entirely from at least half the sections.
- Do not run timpani continuously. Reserve it for section-level arrivals, not every bar.
- Alternate choir presence; include at least one full section without choir.
- Keep most of the loop at low or medium density. F may be fuller, but it must release into the sparse C or stable A/B texture.
- Vary voicing, register, countermelody, articulation, and dynamics while retaining the harmonic family. Do not obtain length by transposing or duplicating unchanged MIDI.
- Avoid a conclusive final cadence at each module boundary. Internal sections should hand off; only F should suggest a large arrival, and even F must lead naturally back into the system.
- Preserve dynamics. Do not master the music as loudly as combat SFX, and retain the project's existing headroom requirement.
- When the launcher loses focus or remains untouched for a long period, prefer the sparse section set rather than continually escalating.

### Allowed transitions

Use a simple directed graph rather than arbitrary random order:

```text
A -> B | C
B -> C | D
C -> A | D | E
D -> C | E
E -> C | F
F -> A | B | C
```

Apply a shuffle bag on top of the graph so every section is heard before any section repeats when a legal path permits it. Persist the seeded sequence for the current application session so suspend/resume does not reshuffle abruptly.

The launcher should not have "crisis" music. Its optional vertical layers are better described as `foundation`, `presence`, and `ceremony`. User interaction can gently introduce presence; launching a supported edition may briefly introduce ceremony or a dedicated transition sting. Merely moving a pointer or changing menu focus must not retrigger musical events.

## Rendering a truly circular seam

1. Author every body section to an exact number of bars at the common tempo.
2. Keep time-based reverb and delay either in a continuous runtime bus or render the intended body path at least three times and extract the middle traversal. The middle traversal then begins and ends with the same established tail conditions.
3. Cut on the exact decoded sample boundary. At 60 BPM and 48 kHz, one beat is 48,000 samples and one 4/4 bar is 192,000 samples.
4. Encode the approved master to OGG, decode it through Electron, and verify the decoded boundary rather than trusting the source WAV alone.
5. Use `AudioBufferSourceNode.start(when)` against a shared `AudioContext` clock. Schedule the next section ahead of its boundary.
6. Start or stop optional layers on the next bar with short equal-power gain curves. Keep reverb continuous across those gain changes.

## Acceptance tests

- Listen to the seam at normal gain and at +18 dB headphones-safe diagnostic gain; there must be no click, gap, doubled attack, chopped tail, or sudden room change.
- Record actual Electron output across at least 30 consecutive boundaries and inspect it for discontinuities.
- Run the launcher for 30 minutes. No section may immediately repeat, and no complete traversal should repeat before every body section has played.
- A/B-test the current 32-second proof against the adaptive version for 15 minutes each. The new version must preserve the same musical identity without making the motif, bells, choir, or timpani feel predictable.
- Change focus, open settings, and launch a mode near every beat of a bar. Normal state changes must wait for the defined bar/phrase boundary and must not drift.
- Suspend and resume the audio context and change output devices. Playback must recover at a musical boundary without starting duplicate layers.

## Scope recommendation

Implement the launcher first as the proving ground. Do not build all mode scores until this system survives the 30-minute listening test. Reuse the scheduling engine for Battle, Classic, Crown, and Idle, but give each mode its own section graph, density curve, and instrument budgets rather than applying the launcher rules blindly.
