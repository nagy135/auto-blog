---
project: Application Sound Control
order: 12
repo: https://github.com/nagy135/application-sound-control
media:
  - src: application-sound-control-1.webp
    alt: "The mixer with a live level meter and a mute checkbox for each app, here with Podcasts muted"
    width: 1440
    height: 1120
  - src: application-sound-control-2.webp
    alt: "Sound History, a graph of how loud each app was over the last five minutes"
    width: 1440
    height: 1120
---

A new macOS mixer that shows how loud each app is and mutes any of them separately. Mute All silences everything, including apps that start playing later, and unchecking an app lets it through.

It also answers “what just made that noise?”. A history graph keeps the last 24 hours of levels per app, stored only on the Mac and without recording any audio. I can scroll to zoom, or drag with the right mouse button to fill the graph with a chosen range, down to one second. History first had its own window, which was easy to lose, so it now opens inside the mixer and remembers the last view.
