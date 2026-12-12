# `.agents/` — workspace customizations

Antigravity reads this folder when the repo is opened as a workspace.
Codex, OpenCode and Claude Code do **not** read `.agents/` automatically; they
use their own home folders (see `skills/MANIFEST.md` for the install paths).

```
.agents/
└── skills/<name>/SKILL.md    # 32 skills, one level deep
```

Rules for this folder:

- One skill = one folder inside `skills/`. No nesting.
- `SKILL.md` needs YAML frontmatter with a `description`; `name` defaults to the
  folder name.
- Commit this folder so every worktree and every teammate gets the same kit.
- Keep it lean. Each skill's name + description is loaded into every agent turn;
  add a skill only when it changes behavior.
