#!/usr/bin/env bash
# Publish the draft Viktor approved: commit, push, deploy to nixpi and check the live page.
set -euo pipefail
cd "$(dirname "$0")/.."
stop() { echo "$1" >&2; exit 1; }

[[ $# == 1 ]] || stop 'Usage: scripts/publish.sh <approval code from scripts/preview.sh>'
[[ "$(bash scripts/draft-digest.sh)" == "$1" ]] || stop 'The draft changed after approval. Preview it and ask again.'
[[ "$(git branch --show-current)" == master ]] || stop 'Publish from master.'
[[ -z "$(git status --porcelain -- . ':!content' ':!public/media')" ]] || stop 'Commit or discard the changes outside content/ and public/media/ first.'
git fetch --quiet origin master
git merge-base --is-ancestor origin/master HEAD || stop 'origin/master has commits this checkout lacks. Pull them, then preview again.'

setting() { node -p "require('./site.config.json').$1"; }
url=$(setting url) host=$(setting deployHost) root=$(setting deployRoot)
updated=$(node -p "require('./content/state.json').lastUpdatedAt ?? ''")

npm run check
git add -- content public/media
git diff --cached --quiet || git commit --quiet -m "docs(updates): publish work up to ${updated%%T*}"
git push --quiet origin master

release="$root/releases/$(git rev-parse --short HEAD)-$(date -u +%Y%m%d%H%M%S)"
COPYFILE_DISABLE=1 tar --no-xattrs -C dist/client -cf - . | ssh -o BatchMode=yes "$host" "
  set -eu
  mkdir '$release'
  tar -C '$release' -xf -
  chmod -R a+rX '$release'
  ln -s '$release' '$root/current.next'
  mv -Tf '$root/current.next' '$root/current'"

live=$(curl --fail --silent --show-error --retry 3 "$url/")
if [[ -n "$updated" ]]; then
  grep -qiF "datetime=\"$updated\"" <<<"$live" || stop "Deployed $release, but $url does not show the new update time."
fi
echo "Live at $url from $(git rev-parse --short HEAD)"
