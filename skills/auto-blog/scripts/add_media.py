#!/usr/bin/env python3
"""Convert one screenshot or video for the blog, without its metadata, and print its front matter."""
import argparse
import json
import re
import subprocess
import tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
VIDEO = {".mp4", ".mov", ".webm", ".gif"}
MAX_VIDEO_BYTES = 8_000_000


def run(*command):
    subprocess.run([str(part) for part in command], check=True, stdout=subprocess.DEVNULL)


def size(path):
    probe = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                            "-of", "json", str(path)], check=True, capture_output=True, text=True)
    stream = json.loads(probe.stdout)["streams"][0]
    return stream["width"], stream["height"]


def webp(source, target):
    width = size(source)[0]
    resize = ["-resize", 1600, 0] if width > 1600 else []
    run("cwebp", "-quiet", "-q", 82, "-metadata", "none", *resize, source, "-o", target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("update", help="folder of the update, e.g. 2026-12-31")
    parser.add_argument("name", help="project slug and number, e.g. video-editor-1")
    parser.add_argument("--alt", required=True, help="what the picture or video shows")
    parser.add_argument("--start", type=float, default=0, help="video: first second to keep")
    parser.add_argument("--seconds", type=float, default=20, help="video: length to keep")
    args = parser.parse_args()
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}(-\d+)?", args.update) or not re.fullmatch(r"[a-z0-9-]+", args.name):
        parser.error("use a dated folder and a lowercase name with hyphens")

    folder = REPO / "public/media" / args.update
    folder.mkdir(parents=True, exist_ok=True)
    poster = folder / f"{args.name}.webp"
    with tempfile.TemporaryDirectory() as temp:
        still = Path(temp) / "still.png"
        if args.source.suffix.lower() in VIDEO:
            target = folder / f"{args.name}.mp4"
            run("ffmpeg", "-v", "error", "-y", "-ss", args.start, "-t", args.seconds, "-i", args.source, "-an",
                "-map_metadata", "-1", "-vf", "scale='min(1280,iw)':-2:flags=lanczos,format=yuv420p", "-c:v", "libx264",
                "-crf", 27, "-preset", "slow", "-movflags", "+faststart", target)
            if target.stat().st_size > MAX_VIDEO_BYTES:
                target.unlink()
                parser.error("the video is over 8 MB; use a shorter --seconds")
            run("ffmpeg", "-v", "error", "-y", "-i", target, "-frames:v", 1, still)
        else:
            target = poster
            run("ffmpeg", "-v", "error", "-y", "-i", args.source, "-frames:v", 1, still)
        webp(still, poster)
    width, height = size(target)
    print(f"  - src: {target.name}\n    alt: {json.dumps(args.alt, ensure_ascii=False)}\n"
          f"    width: {width}\n    height: {height}")


if __name__ == "__main__":
    main()
