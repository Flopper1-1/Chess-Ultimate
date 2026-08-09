# Local music production

Production music must be composed from authored MIDI and rendered through deterministic sampled instruments. Generative audio is not a production path: both the ACE-Step XL-SFT batch and the later Turbo control failed the listening gate because of audible warbling, smeared transients, and unstable timbre.

## Clean composition proof

`compose_clean_proof.mjs` writes an original six-section, 48-bar MIDI arrangement, renders three passes with MuseScore Studio's sampled instruments, and extracts a seamless 3:12 middle cycle as a 48 kHz, 24-bit WAV. A 100 ms boundary microfade survives Vorbis encoding and output-device resampling without changing the musical form. MuseScore is a development renderer only and is never packaged with the game.

```powershell
node tools/music/compose_clean_proof.mjs
```

Review files are written to `review/audio-clean`, which is ignored by Git. If the proof is musically too plain, improve the arrangement or sample library; do not reintroduce generative audio artifacts.

The repetition, section-density, transition, and playback decisions are documented in [`research/adaptive-music-loop-design.md`](../../research/adaptive-music-loop-design.md).

## Rejected ACE-Step experiment

The following configuration is retained only so the rejected experiment remains reproducible:

- ACE-Step checkout: `H:\chess-ultimate-tools\ACE-Step-1.5`
- Pinned project revision: `v0.1.8` / `dce621408bee8c31b4fcf4811682eb9359e1bc94`
- Renderer: `acestep-v15-turbo` with `acestep-v15-base` and `acestep-v15-sft` repaint support
- Rejected composition renderer: `acestep-v15-sft` (XL-SFT), BF16
- Language model for the first review batch: `acestep-5Hz-lm-1.7B`
- Intended production language model: `acestep-5Hz-lm-4B`, subject to the local download completing
- Model cache: `H:\chess-ultimate-tools\ace-models` (never packaged or committed)
- FFmpeg: 8.0 LGPL build

Generated tracks are not production assets and are excluded from releases.

Run the review batch from `v2`:

```powershell
$env:ACESTEP_ROOT='H:\chess-ultimate-tools\ACE-Step-1.5'
$env:ACESTEP_CHECKPOINTS_DIR='H:\chess-ultimate-tools\ace-models'
$env:ACESTEP_REVISION='dce621408bee8c31b4fcf4811682eb9359e1bc94'
uv run python tools/music/generate_candidates.py --offload --lm-model acestep-5Hz-lm-1.7B
```

Rejected WAVs and their manifest are written to `review/audio`, which is deliberately ignored and excluded from application packaging.

Decode, format, and peak checks alone are not an approval gate. No ACE-Step output may be promoted into production.

Run `python tools/music/check_candidates.py` after generation. It verifies decoding, sample rate, channel count, duration, peak headroom, and checksums, then creates `review/audio/index.html` as the local listening page.
