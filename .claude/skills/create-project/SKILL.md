---
name: create-project
description: Create new claude.ai Projects by name. Use when the user says "create project b", "create projects b, c, xyz", or asks to make or start new claude.ai Projects.
---

# Create claude.ai Projects

This skill makes new Projects in the user's claude.ai account by driving a real
browser window on their computer with `scripts/create-projects.mjs`. There is no
official API for claude.ai Projects, so the script clicks through the site the
same way a person would. Never ask for or handle the user's password, cookies or
session tokens: the user logs in themselves in the window the script opens.

## 1. Work out the names

- Split the request on commas and the word "and".
- If the first name starts with "project" and the later ones don't, put "project"
  in front of each later one too. So "create project b,c,e,xyz" means
  `project b`, `project c`, `project e`, `project xyz`.
- Keep the user's spelling and capitalization. Drop empty and repeated names.
- Say the list back in one line before running, for example:
  "Creating: project b, project c, project e, project xyz".

## 2. Pick where to run it

- **Cloud (default when there is no browser window you can open, e.g. a cloud
  or phone session):** start the GitHub Actions workflow and wait for it:

  ```bash
  R=zackv23/skill-1-know-the-rules-then-build-around-them-go-back-and-rewrite-them-to-suit-my-need-
  gh api repos/$R/actions/workflows/create-projects.yml/dispatches \
    -f ref=main -f 'inputs[names]=project b, project c'
  ```

  Then find the newest run with
  `gh api "repos/$R/actions/workflows/create-projects.yml/runs?per_page=1"`,
  wait for `status` to be `completed`, and read its log for the
  `SKILL1_RESULT` line (`gh api repos/$R/actions/runs/<id>/logs`). If it says
  `LOGIN_EXPIRED` or the secret is missing, tell the user to redo the README's
  "One-time setup". Never ask the user to paste their login into the chat.
- **Local (on the user's own computer):** continue with steps 3 and 4 below.

## 3. Make sure it can run locally (first time only)

From the repository root:

1. If `node_modules/playwright` is missing, run `npm install`.
2. If the run in step 4 fails with "Executable doesn't exist", run
   `npx playwright install chromium`, then run step 3 again.

## 4. Run it locally

```bash
node scripts/create-projects.mjs "project b" "project c"
```

Use a Bash timeout of 600000 ms, because the first run waits up to 5 minutes for
the user to log in. If the output says "Please log in", tell the user to log in to
claude.ai in the browser window that just opened, and keep waiting.

## 5. Report

The last line of output is `SKILL1_RESULT [...]` with one entry per name:
`created`, `created-unverified`, `skipped` (already existed) or `failed`.

- Tell the user which projects were created and that they're now under Projects
  at https://claude.ai/projects.
- For `skipped`, say the name already exists. To make a duplicate anyway, rerun
  with `SKILL1_ALLOW_DUPLICATES=1`.
- For `failed`, give the error and the screenshot path from `runs/`, and open the
  screenshot to see what the page looked like. claude.ai may have changed its
  buttons; update the selectors in `scripts/create-projects.mjs` to match.
