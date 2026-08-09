"""Generate the five Chess Ultimate identity-theme review batches with ACE-Step 1.5."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
from datetime import datetime, timezone

from acestep.handler import AceStepHandler
from acestep.inference import GenerationConfig, GenerationParams, generate_music
from acestep.llm_inference import LLMHandler


SCRIPT_DIR = Path(__file__).resolve().parent
V2_ROOT = SCRIPT_DIR.parents[1]
PROMPTS_PATH = SCRIPT_DIR / "prompts.json"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def normalize(source: Path, destination: Path) -> None:
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        raise RuntimeError("FFmpeg is required and was not found on PATH")
    destination.parent.mkdir(parents=True, exist_ok=True)
    command = [
        ffmpeg, "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
        "-af", "loudnorm=I=-18:TP=-1:LRA=11", "-ar", "48000", "-ac", "2",
        "-c:a", "pcm_s24le", str(destination),
    ]
    subprocess.run(command, check=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=V2_ROOT / "review" / "audio")
    parser.add_argument("--theme", action="append", help="Generate only the named theme id")
    parser.add_argument("--diagnostic", action="store_true", help="Generate one 12-second menu clip")
    parser.add_argument("--offload", action="store_true", help="Offload models to CPU between stages")
    parser.add_argument("--lm-model", help="Override the prompt catalog's planning model")
    parser.add_argument("--model", help="Override the prompt catalog's DiT model")
    parser.add_argument("--steps", type=int, help="Override diffusion steps")
    parser.add_argument("--guidance", type=float, help="Override CFG guidance")
    parser.add_argument("--duration", type=int, help="Override diagnostic duration")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    catalog = json.loads(PROMPTS_PATH.read_text(encoding="utf-8"))
    checkpoints = Path(os.environ.get("ACESTEP_CHECKPOINTS_DIR", ""))
    ace_root = Path(os.environ.get("ACESTEP_ROOT", ""))
    if not checkpoints.is_dir() or not ace_root.is_dir():
        raise RuntimeError("Set ACESTEP_ROOT and ACESTEP_CHECKPOINTS_DIR to the local ACE-Step installation and model directory")

    selected = [theme for theme in catalog["themes"] if not args.theme or theme["id"] in args.theme]
    if args.diagnostic:
        selected = [next(theme for theme in catalog["themes"] if theme["id"] == "menu")]

    lm_model = args.lm_model or catalog["lmModel"]
    model = args.model or catalog["model"]
    steps = args.steps or (8 if "turbo" in model else 50)
    guidance = args.guidance if args.guidance is not None else (1.0 if "turbo" in model else 7.0)
    dit = AceStepHandler()
    status, ok = dit.initialize_service(
        project_root=str(ace_root), config_path=model, device="cuda",
        offload_to_cpu=args.offload, offload_dit_to_cpu=False,
    )
    if not ok:
        raise RuntimeError(status)
    llm = LLMHandler()
    status, ok = llm.initialize(
        checkpoint_dir=str(checkpoints), lm_model_path=lm_model, backend="pt",
        device="cuda", offload_to_cpu=args.offload,
    )
    if not ok:
        raise RuntimeError(status)

    args.output.mkdir(parents=True, exist_ok=True)
    records: list[dict[str, object]] = []
    for theme in selected:
        seeds = theme["seeds"][:1] if args.diagnostic else theme["seeds"]
        for number, seed in enumerate(seeds, start=1):
            duration = (args.duration or 12) if args.diagnostic else theme["duration"]
            params = GenerationParams(
                task_type="text2music", caption=theme["prompt"], lyrics="[Instrumental]",
                instrumental=True, bpm=theme["bpm"], keyscale=theme["key"], timesignature="4",
                duration=duration, inference_steps=steps, seed=seed, guidance_scale=guidance,
                shift=3.0, infer_method="ode", thinking=True, use_cot_metas=False,
                use_cot_caption=False, use_cot_lyrics=False, use_cot_language=False,
            )
            config = GenerationConfig(batch_size=1, use_random_seed=False, seeds=[seed], audio_format="wav")
            raw_dir = args.output / "raw" / theme["id"]
            result = generate_music(dit, llm, params, config, save_dir=str(raw_dir))
            if not result.success or not result.audios:
                raise RuntimeError(result.error or f"Generation failed for {theme['id']} candidate {number}")
            source = Path(result.audios[0]["path"])
            suffix = f"diagnostic-{model.removeprefix('acestep-v15-')}" if args.diagnostic else f"candidate-{number:02d}"
            destination = args.output / theme["id"] / f"{theme['id']}-{suffix}.wav"
            normalize(source, destination)
            records.append({
                "theme": theme["id"], "title": theme["title"], "candidate": number,
                "seed": seed, "bpm": theme["bpm"], "key": theme["key"], "duration": duration,
                "prompt": theme["prompt"], "path": destination.relative_to(args.output).as_posix(),
                "sha256": sha256(destination),
            })
            print(destination, flush=True)

    manifest = {
        "schemaVersion": 1,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "generator": "ACE-Step 1.5",
        "repositoryRevision": os.environ.get("ACESTEP_REVISION", "unknown"),
        "model": model, "lmModel": lm_model, "steps": steps, "guidance": guidance,
        "instrumental": True, "wordlessChoirAllowed": True,
        "records": records,
    }
    (args.output / "candidates.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:
        print(f"music generation failed: {error}", file=sys.stderr)
        raise
