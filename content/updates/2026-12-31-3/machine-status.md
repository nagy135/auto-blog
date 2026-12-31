---
project: Machine Status
order: 4
repo: https://github.com/nagy135/machine-status
media:
  - src: machine-status-1.webp
    alt: "The Machine Status panel with pie charts for the load, memory, storage and temperature of five made-up machines"
    width: 932
    height: 886
---

A small Mac panel that shows how all my computers are doing. A shortcut opens it in the bottom right corner, with one row per machine and pie charts for load, memory, storage and temperature. Orange means that something needs attention.

It grew out of a page in Thread Deck, which needed an agent and about 14 seconds for each refresh. The panel reads the machines itself over SSH and updates every few seconds while it is open. It installs nothing on them, and once closed it does nothing at all. The machines in the picture are made up.
