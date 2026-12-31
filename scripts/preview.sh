#!/usr/bin/env bash
# Check and build the draft, then print what changed and its approval code. Changes nothing online.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .draft
npm run --silent check >.draft/check.log 2>&1 || { tail -40 .draft/check.log >&2; exit 1; }
git add --intent-to-add -- content public/media
git --no-pager diff --stat -- content public/media
git --no-pager diff -- content >.draft/content.diff
node scripts/review.ts
echo
echo "Raw text diff: $PWD/.draft/content.diff"
echo "Visual diff: $PWD/.draft/review.html"
echo "Approval code: $(bash scripts/draft-digest.sh)"
