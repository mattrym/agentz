# Adapters

This document describes the current adapter behavior implemented in this repository.

## Common Principles

All adapters share the same basic model:

- read canonical config from `~/.agentz/config`
- compute a target-specific filesystem plan
- apply atomic writes and managed projections
- record every written or projected artifact in `~/.agentz/state/install.json`

The adapters do not assume all tools have the same capabilities.

## Codex Adapter

### Files Written

- `~/.codex/skills`
- `~/.codex/config.toml`
- `~/.codex/AGENTS.md`
- `~/.codex/rules/agentz.rules`

### Behavior

- `~/.codex/skills` is projected from `~/.agentz/config/skills`
- projection prefers a symlink and falls back to a copied directory if symlink creation fails
- `~/.codex/config.toml` is merged rather than replaced wholesale
- `~/.codex/AGENTS.md` receives a managed markdown block
- `~/.codex/rules/agentz.rules` is rendered from `extensions/codex.yaml`

### Managed TOML Keys

Current managed keys in `~/.codex/config.toml`:

- `approval_policy`
- `sandbox_mode`
- `sandbox_workspace_write`
- `mcp_servers`
- `hooks`

### Uninstall

The Codex uninstall plan:

- removes managed TOML keys
- removes the managed block from `~/.codex/AGENTS.md`
- removes `~/.codex/rules/agentz.rules`
- removes the managed `~/.codex/skills` projection if owned by `agentz`

## Claude Adapter

### Files Written

- `~/.claude/skills/<skill-name>`
- `~/.claude/settings.json`
- `~/.claude/CLAUDE.md`

### Behavior

- each canonical skill directory is projected into `~/.claude/skills/<skill-name>`
- projection prefers a symlink and falls back to a copied directory if symlink creation fails
- `~/.claude/settings.json` is JSON-merged rather than replaced wholesale
- `~/.claude/CLAUDE.md` receives a managed markdown block
- if a profile requests `bypassPermissions`, the adapter normalizes that to `acceptEdits`

### Managed JSON Keys

Current managed keys in `~/.claude/settings.json`:

- `mcpServers`
- `hooks`
- `permissionMode`
- `enableAutoMode`

### Notes

This implementation does not currently generate wrapper `SKILL.md` shims for Claude. It projects the canonical skill directories directly.

## Cursor Adapter

### Files Written

- `~/.cursor/cli-config.json`
- `~/.cursor/mcp.json`
- optionally a projected skills path if supported

### Capability Probe

Cursor support is probed from:

```text
~/.cursor/capabilities.json
```

Current probe fields:

- `cliVersion`
- `supportsSkillProjection`
- `skillsPath`

If `supportsSkillProjection` is not `true` or `skillsPath` is absent, the adapter reports:

```text
Cursor skills: advisory-only
```

### Behavior

- CLI permissions are merged into `~/.cursor/cli-config.json`
- MCP servers are merged into `~/.cursor/mcp.json`
- editor autonomy preferences are stored as advisory state in `install.json`
- skills are only projected when the capability file explicitly enables support

### Managed JSON Keys

Current managed keys:

- `permissions` in `~/.cursor/cli-config.json`
- `servers` in `~/.cursor/mcp.json`

### Notes

This adapter is intentionally conservative. It does not write undocumented editor-internal settings.

## Managed Markdown Blocks

Codex and Claude markdown guidance files use exact markers:

```markdown
<!-- BEGIN MANAGED BY agentz -->
...
<!-- END MANAGED BY agentz -->
```

Only the managed block is owned by the CLI. Surrounding user-authored content is preserved.
