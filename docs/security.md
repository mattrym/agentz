# Security

This document describes the safety properties and current limits of the implementation in this repository.

## Ownership Model

`agentz` distinguishes between:

- canonical authored input under `~/.agentz/config`
- managed generated artifacts projected into tool homes
- unrelated user-authored files that happen to live next to those artifacts

The CLI only removes artifacts it has recorded as managed in `~/.agentz/state/install.json`.

## Atomic Writes

Managed file writes are atomic:

1. write a temporary file in the destination directory
2. rename it into place

This reduces the risk of partially written config files.

## Backups

When a managed write overwrites an existing file, `agentz` stores a backup under:

```text
~/.agentz/state/backups/<timestamp>/...
```

Current behavior:

- backups are created before managed overwrites
- backups are tracked per artifact through `backupPath`
- backups are not currently garbage-collected automatically

## Unmanaged Overwrite Rules

The implementation is intentionally asymmetric:

- unmanaged files that are merged by an adapter may be overwritten with a merged result, and are backed up first
- unmanaged directories targeted for skill projection are not replaced unless already owned by `agentz`

That means:

- `~/.codex/config.toml`, `~/.claude/settings.json`, and `~/.cursor/cli-config.json` may be updated through a merge
- a pre-existing unmanaged `~/.claude/skills/<name>` directory blocks projection and causes install to fail

## Secret Handling

The MCP schema forbids literal secret values in `env`.

Allowed examples:

- `${API_TOKEN}`
- `$API_TOKEN`

Disallowed example:

- `super-secret-token`

This does not scrub secrets from arbitrary user-authored extension files; it only validates the canonical MCP document loaded by `agentz`.

## Markdown Guidance vs Enforcement

The managed blocks written into `~/.codex/AGENTS.md` and `~/.claude/CLAUDE.md` are guidance only.

Security-relevant settings are enforced through structured config projection:

- TOML for Codex
- JSON settings for Claude and Cursor

## Profile Safety

The built-in profiles deliberately avoid the most permissive modes.

Current guarantees:

- `review_after` does not map to Codex `danger-full-access`
- `review_after` does not map to Claude `bypassPermissions`
- a profile value of Claude `bypassPermissions` is normalized to `acceptEdits` by the adapter

## Doctor Coverage

`agentz doctor` currently checks:

- missing managed artifacts
- broken symlinks
- drift in managed file content hashes
- Cursor advisory-only warning state

It does not yet provide every diagnostic described in the original design plan, such as comprehensive duplicate scans outside canonical skills or stale backup reporting.

## Practical Sharing Guidance

If you share this project with other people, be explicit about the current trust boundaries:

- `agentz` is a projection and ownership tool, not a secret manager
- `agentz` preserves adjacent user config where implemented, but it is not a full semantic config merger for every target
- Cursor support is intentionally capability-gated and conservative
- markdown guidance files should not be treated as permission enforcement
