---
project: Browser Physics Simulation
order: 4
site: https://html.infiniter.tech/physics-simulations
media:
  - src: browser-physics-simulation-1.mp4
    alt: "A tornado tears a farmhouse apart, moves onto a lake and pulls up water"
    width: 1280
    height: 720
  - src: browser-physics-simulation-2.mp4
    alt: "Streaks of smoke flow over a truck in a wind tunnel and swirl behind its flat rear doors"
    width: 1280
    height: 720
---

A gallery of 32 water and smoke simulations that run in the browser with WebGPU. It began this week with water running down a flight of stairs. Now it has whirlpools, mill wheels, a tsunami in a harbour town, and a wing and a truck in a wind tunnel.

The tornado was the hardest. My first version looked like a toy, so I rebuilt it at real-world scale. Air, dust and water now share one solver, while the storm's path and overall rotation are still set by hand. Each clip is simulated once, and after that wait I can play, scrub and turn the camera without buffering. It needs a strong graphics card, and I have tested it only in Chrome.
