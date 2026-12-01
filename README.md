# Skill 1: create claude.ai Projects by name

Type **"create project b, c, xyz"** in Claude Code and new Projects named
`project b`, `project c` and `project xyz` appear under **Projects** on claude.ai.

## How it works

There's no official API for claude.ai Projects, so this skill drives a real
browser window on your computer and clicks **New project → name → Create**, the
same as you would. You log in yourself the first time. The login stays in a local
browser profile (`~/.skill1-claude-profile`) and never leaves your computer.

- `.claude/skills/create-project/SKILL.md`: the skill Claude Code follows
- `scripts/create-projects.mjs`: the browser script it runs

## One-time setup (on your computer)

1. Install [Node.js](https://nodejs.org) 18 or newer and
   [Claude Code](https://claude.com/claude-code).
2. In a terminal:

   ```bash
   git clone https://github.com/zackv23/skill-1-know-the-rules-then-build-around-them-go-back-and-rewrite-them-to-suit-my-need- skill-1
   cd skill-1
   npm install
   npx playwright install chromium
   ```

## Use it

```bash
cd skill-1
claude
```

Then type: `create project b, c, xyz`

The first time, a browser window opens on claude.ai. Log in there, and the
script carries on by itself. After that it reuses your login.

You can also run it without Claude:

```bash
npm run create -- "project b" "project c"
```

## Notes

- A name that already exists is skipped. Set `SKILL1_ALLOW_DUPLICATES=1` to create
  it anyway.
- If something fails, a screenshot is saved in `runs/`.
- This needs a desktop computer (Mac, Windows or Linux). It can't run from a phone.
