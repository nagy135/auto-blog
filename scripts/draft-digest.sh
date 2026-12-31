#!/usr/bin/env bash
# Fingerprint of everything a reader will see from the draft. Publishing needs the one that was approved.
set -euo pipefail
cd "$(dirname "$0")/.."
find content public/media -type f ! -name .DS_Store -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256 | shasum -a 256 | cut -c1-12
