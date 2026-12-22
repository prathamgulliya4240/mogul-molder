---
description: Find and prepare today's jobs, then list what needs the person
---
Read AGENTS.md. Run `node src/cli.mjs daily`. It can take a long time, so run it in the background.
If it says it started in the open dashboard, check `node src/cli.mjs status` until it is no longer running.
Then show: jobs ready for review (company, role, match), skill questions (ask them, and save each answer with `node src/cli.mjs skill`), jobs that need the person and why. Say plainly what failed. Remind them that approval happens in the dashboard.
