---
name: find-skills
description: Discover, evaluate, and install external Agent Skills or DSH plugins from public registries (skills.sh, ClawHub, dshopen, npm) with safety and compatibility checks before adding.
---

# Find Skills & Plugins

Use this skill when the user wants to find a capability, plugin, or Skill from external ecosystems rather than reinventing it.

## Search Order
1. **Local & Official First**: Check `$DSH_HOME/skills/`, `/opt/dsh/node_modules/@deepseek-ai/`, and `dshopen.org/index.json`.
2. **Skill Registries**:
   - `skills.sh` (`https://www.skills.sh/`, `https://www.skills.sh/trending`)
   - `ClawHub` (`https://clawhub.ai/api/v1/skills`)
   - `anthropics/skills`, `vercel-labs/agent-skills`, `mattpocock/skills`
3. **DSH Plugin Registries**:
   - `https://dshopen.org/index.json`
   - `https://cdn.dsh.so/market/top-rank.json`
   - `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json`
   - `https://registry.npmjs.org/-/v1/search?text=dsh-plugin`

## Evaluation Gate (Mandatory Before Installing)
- Verify license, last publish date, and exact host version compatibility (`engines.dsh`).
- Run `skill-security-audit` on downloaded `SKILL.md` / scripts before enabling.
- Do not install placeholder packages (e.g. `0.0.1` stubs) or unverified postinstall scripts without inspection.
- For DSH plugins, prefer `dsh plugin --profile <name> add <pkg>` or `plugin_manager install_bundle`; for Skills, place under `$DSH_HOME/skills/<name>/SKILL.md`.
