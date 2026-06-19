#!/usr/bin/env python3
"""Scan assets/vmd/dances/ and assets/mmd/motions/ and generate manifest JSONs.

Run this whenever you add/remove dance or motion files. The backend can also
run it on startup.

Usage:
    python scripts/scan-assets.py [--assets-dir /path/to/assets]

Output:
    assets/vmd/dances/manifest.json   — list of dances with motion + audio URLs
    assets/mmd/motions/manifest.json  — list of motions with VMD/FBX URLs
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path


def scan_dances(dances_dir: Path) -> list[dict]:
    """Scan subfolders of dances_dir. Each subfolder is a dance.
    Looks for motion.vmd (or any .vmd) + audio.mp3/.wav (or any .mp3/.wav)."""
    dances = []
    if not dances_dir.is_dir():
        return dances
    for sub in sorted(dances_dir.iterdir()):
        if not sub.is_dir():
            continue
        slug = sub.name
        # Find the VMD file (prefer motion.vmd, else first .vmd)
        vmd = next(sub.glob("motion.vmd"), None) or next(sub.glob("*.vmd"), None)
        if not vmd:
            continue
        # Find the audio file (prefer audio.mp3, audio.wav, else first .mp3/.wav)
        audio = (
            next(sub.glob("audio.mp3"), None)
            or next(sub.glob("audio.wav"), None)
            or next(sub.glob("*.mp3"), None)
            or next(sub.glob("*.wav"), None)
        )
        # Pretty-print the name from the slug
        name = slug.replace("-", " ").replace("_", " ").title()
        dances.append({
            "slug": slug,
            "name": name,
            "motionUrl": f"/assets/vmd/dances/{slug}/{vmd.name}",
            "audioUrl": f"/assets/vmd/dances/{slug}/{audio.name}" if audio else None,
        })
    return dances


def scan_motions(motions_dir: Path) -> list[dict]:
    """Scan for motion files directly in motions_dir (not subfolders).
    Each .vmd or .fbx file is a motion. The name is derived from the filename:
    capital case, underscores replaced with spaces."""
    motions = []
    if not motions_dir.is_dir():
        return motions
    for f in sorted(motions_dir.iterdir()):
        if not f.is_file():
            continue
        if f.suffix.lower() not in (".vmd", ".fbx"):
            continue
        slug = f.stem
        # Name: capital case, replace underscores with spaces
        name = slug.replace("_", " ").replace("-", " ").title()
        motions.append({
            "slug": slug,
            "name": name,
            "motionUrl": f"/assets/mmd/motions/{f.name}",
            "type": "vmd" if f.suffix.lower() == ".vmd" else "fbx",
        })
    return motions


def main() -> None:
    assets_dir = Path(os.environ.get("ASSETS_DIR", "assets"))
    if len(sys.argv) > 2 and sys.argv[1] == "--assets-dir":
        assets_dir = Path(sys.argv[2])

    dances_dir = assets_dir / "vmd" / "dances"
    motions_dir = assets_dir / "mmd" / "motions"

    dances = scan_dances(dances_dir)
    motions = scan_motions(motions_dir)

    # Write manifests
    dances_manifest = dances_dir / "manifest.json"
    dances_manifest.parent.mkdir(parents=True, exist_ok=True)
    dances_manifest.write_text(json.dumps(dances, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[scan] {len(dances)} dances -> {dances_manifest}")
    for d in dances:
        print(f"  - {d['name']} (slug={d['slug']}, audio={'yes' if d['audioUrl'] else 'no'})")

    motions_manifest = motions_dir / "manifest.json"
    motions_manifest.parent.mkdir(parents=True, exist_ok=True)
    motions_manifest.write_text(json.dumps(motions, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[scan] {len(motions)} motions -> {motions_manifest}")
    for m in motions:
        print(f"  - {m['name']} (slug={m['slug']}, type={m['type']})")


if __name__ == "__main__":
    main()
