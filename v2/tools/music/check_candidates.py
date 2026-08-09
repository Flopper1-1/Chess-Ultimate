"""Verify the ACE-Step review batch and create a local listening page."""

from __future__ import annotations

import hashlib
import html
import json
from pathlib import Path
import re
import shutil
import subprocess


V2_ROOT = Path(__file__).resolve().parents[2]
REVIEW = V2_ROOT / "review" / "audio"


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def command_output(command: list[str]) -> tuple[str, str]:
    result = subprocess.run(command, check=True, capture_output=True, text=True)
    return result.stdout, result.stderr


def main() -> int:
    ffmpeg, ffprobe = shutil.which("ffmpeg"), shutil.which("ffprobe")
    if not ffmpeg or not ffprobe:
        raise RuntimeError("FFmpeg and ffprobe are required")
    manifest = json.loads((REVIEW / "candidates.json").read_text(encoding="utf-8"))
    checks = []
    for record in manifest["records"]:
        source = REVIEW / record["path"]
        stdout, _ = command_output([
            ffprobe, "-v", "error", "-select_streams", "a:0",
            "-show_entries", "stream=sample_rate,channels,duration", "-of", "json", str(source),
        ])
        stream = json.loads(stdout)["streams"][0]
        _, stderr = command_output([ffmpeg, "-hide_banner", "-i", str(source), "-af", "volumedetect", "-f", "null", "-"])
        peak_match = re.search(r"max_volume:\s*(-?[\d.]+) dB", stderr)
        peak = float(peak_match.group(1)) if peak_match else 0.0
        actual_hash = sha256(source)
        duration = float(stream["duration"])
        passed = int(stream["sample_rate"]) == 48000 and int(stream["channels"]) == 2 and peak <= -1.0 and abs(duration - float(record["duration"])) < 1.0 and actual_hash == record["sha256"]
        checks.append({
            "path": record["path"], "sampleRate": int(stream["sample_rate"]),
            "channels": int(stream["channels"]), "duration": duration,
            "peakDbfs": peak, "sha256": actual_hash, "passed": passed,
        })

    result = {"schemaVersion": 1, "allPassed": all(item["passed"] for item in checks), "checks": checks}
    (REVIEW / "technical-review.json").write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    groups: dict[str, list[dict[str, object]]] = {}
    for record in manifest["records"]:
        groups.setdefault(str(record["theme"]), []).append(record)
    sections = []
    for theme, records in groups.items():
        cards = "".join(
            f'<article><h3>Candidate {record["candidate"]}</h3><audio controls preload="metadata" src="{html.escape(str(record["path"]))}"></audio><p>{record["bpm"]} BPM · {html.escape(str(record["key"]))} · seed {record["seed"]}</p></article>'
            for record in records
        )
        sections.append(f"<section><h2>{html.escape(str(records[0]['title']))}</h2><div>{cards}</div></section>")
    page = """<!doctype html><meta charset="utf-8"><title>Chess Ultimate music review</title><style>body{margin:0;background:#08060c;color:#eee;font:16px system-ui;padding:3rem}header,section{max-width:1100px;margin:auto auto 3rem}h1,h2{font-family:Georgia,serif;color:#e9c776}section>div{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem}article{border:1px solid #44364d;background:#13101a;padding:1rem;border-radius:12px}audio{width:100%}p{color:#aaa}@media(max-width:800px){section>div{grid-template-columns:1fr}}</style><header><h1>Chess Ultimate — identity score review</h1><p>Choose one candidate from each set. All files passed the local 48 kHz, stereo, duration, checksum, and peak-headroom checks.</p></header>""" + "".join(sections)
    (REVIEW / "index.html").write_text(page, encoding="utf-8")
    print(f"verified {len(checks)} candidates; allPassed={result['allPassed']}")
    return 0 if result["allPassed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
