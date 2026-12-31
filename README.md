# auto-blog

Viktor's technology blog. An agent skill writes each update from the coding threads since the last one, shows the diff, and publishes it after approval.

**Live:** https://autoblog.infiniter.tech

## Writing an update

Open a new T3 Code thread and run the `auto-blog` skill. It lives in [`skills/auto-blog`](skills/auto-blog/SKILL.md) and is linked into the shared skills folder:

```sh
ln -s ~/Code/auto-blog/skills/auto-blog ~/.agents/skills/auto-blog
```

The skill reads threads without changing them. Which threads it may read is set in `~/.config/auto-blog/scope.json`, which stays out of this repo:

```json
{
  "owners": ["github-account"],
  "allowedPaths": ["~/folder-without-a-remote"],
  "blockedPaths": ["~/Code/client"],
  "blockedTerms": ["client name"],
  "allowedThreads": []
}
```

## Content

- `content/state.json`: when the blog was last updated. The next update starts there.
- `content/updates/<date>/update.md`: title, period and summary.
- `content/updates/<date>/<project>.md`: one project's description, links and pictures.
- `public/media/<date>/`: screenshots and videos.

## Development

Requires Node.js 24 or later. The skill's scripts need Python 3, FFmpeg and cwebp.

```sh
npm ci
npm run dev      # http://localhost:3140
npm run check    # types, tests and build
```

TanStack Start prerenders every page into `dist/client`. The published pages are static HTML and need no server. The only client-side JavaScript is `src/endless.js`, which loads older updates into the home page while scrolling. Without it, as on the dev server, the home page links to them. Use `npm run build && npm run preview` to try it.

## Deployment

`scripts/preview.sh` builds the draft and prints an approval code. `scripts/publish.sh <code>` commits and pushes that draft, uploads the build to nixpi as a new release and switches to it. The Nginx host, certificate and DNS record are in [nix-hosts](https://github.com/nagy135/nix-hosts).
