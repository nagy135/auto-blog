---
project: Skills for coding agents
order: 19
repo: https://github.com/nagy135/dots
media:
  - src: agent-skills-1.webp
    alt: "Timeline of coding agent threads with made-up example tasks, showing past runs, current runs and the subagents under one thread"
    width: 1600
    height: 807
---

Skills are short instruction files that teach a coding agent a repeatable job. I keep mine in one public repository, so Claude, Codex and OpenCode all use the same set.

New this time: one skill writes other skills, one sets up a new project with its folder and GitHub repository, and one keeps an agent improving its work for a set time. The skill that splits a job across several agents now opens a separate thread for each task and shows a before and after comparison.

Another draws when each agent thread was running. It now includes the work of subagents, joins short pauses with a slider and zooms into any stretch I select. The picture uses example data.
