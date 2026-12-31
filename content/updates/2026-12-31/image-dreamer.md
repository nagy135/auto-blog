---
project: Image-Dreamer
order: 11
repo: https://github.com/nagy135/Image-Dreamer
media:
  - src: image-dreamer-1.webp
    alt: "The prompt field above three styles, each previewed with the same fox in aviator goggles"
    width: 1252
    height: 692
  - src: image-dreamer-2.webp
    alt: "A fox moving along a progress bar with elapsed time, time left and the average of earlier runs"
    width: 1252
    height: 692
---

A new macOS app that turns a short description into an image. I type what I want, click Cartoon, Realistic or Hand-drawn, then click the finished picture to copy it, and the app quits. It generates images through the Codex command-line tool and my existing ChatGPT subscription, so it needs no API key.

Codex doesn't report how far along an image is, so the app estimates it. A fox moves along the progress bar based on the average time of earlier runs at the same reasoning level. Low reasoning is the default, and the app remembers if I pick a higher one.
