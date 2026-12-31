---
project: Caffeinate
order: 15
repo: https://github.com/nagy135/caffeinate-gui
media:
  - src: caffeinate-gui-1.webp
    alt: "The full card with its countdown, next to the folded circle with hours left, minutes left and no timer"
    width: 1296
    height: 288
---

A small macOS app that keeps the Mac awake while it is open. It can now stop by itself after one, three or six hours, with a countdown on the card.

The card was too big to leave open while working, so an arrow folds it into a small circle at the edge of the screen. An orange ring and a number show the time left. There is also a command line for the same timer, so an agent can extend it over SSH when I'm away: `caffeinate-gui extend 1h`.
