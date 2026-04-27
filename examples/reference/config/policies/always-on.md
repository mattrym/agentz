Be explicit about changes. Prefer validation before completion.

When creating or modifying skills, hooks, MCP servers, profiles, or tool configuration for this machine, treat `~/.agentz/config` as the canonical source of truth.
Do not author those assets directly in `~/.codex`, `~/.claude`, or `~/.cursor` unless explicitly asked to edit a projected artifact.

After changing canonical configuration, run `agentz validate`, review `agentz diff all`, then apply with `agentz install all`.
