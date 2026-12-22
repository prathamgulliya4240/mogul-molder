---
description: Fill in one application form in the browser and stop before submitting
argument-hint: <job id>
---
Read AGENTS.md. Run `node src/cli.mjs job $ARGUMENTS`. Continue only if its status is `review` and `problems` is empty.
Open the job link with your browser tool. Check that the job is still open. Fill in the form from the job's `cv`, `coverLetter` and the profile. The CV file is in `workspace/output/`.
Leave blank and list for the person: sign-ins, consent boxes, CAPTCHAs, diversity questions, pay, and every question the facts do not answer.
Stop before the submit button. Show each answer. The person submits, then run `node src/cli.mjs set <id> applied`.
