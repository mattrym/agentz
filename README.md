# agentz

`agentz` is a user-global CLI for managing one canonical workflow library under `~/.agentz/config` and projecting managed artifacts into Codex, Claude Code, and Cursor.

The project is opinionated about two things:

1. Authored content lives in one canonical location.
2. Generated tool-specific artifacts are tracked so they can be diffed, audited, and removed without deleting unrelated user content.

## Status

This repository currently implements a working v1 slice:

- canonical config home under `~/.agentz/config`
- built-in profile scaffolding via `agentz init`
- validation of canonical config and core invariants
- install, diff, explain, doctor, and uninstall flows
- Codex, Claude, and Cursor adapters
- install state tracking under `~/.agentz/state/install.json`
- backup creation before managed rewrites

The documentation below describes the implemented behavior in this repository, not the larger aspirational product outline from `agents-plan.md`.

## Installation

This repository currently exposes the CLI through the local package scripts or the compiled binary entrypoint.

Supported Node versions:

- `22.x`
- `24.x` or newer

`23.x` is intentionally not listed because the current test runner (`vitest`) does not declare support for it.

```bash
npm install
npm run build
node dist/src/cli.js init
```

To expose `agentz` as a shell command on `PATH`:

```bash
npm link
agentz --help
```

If `npm link` succeeds but `agentz` is still not found, add your global npm bin directory to `PATH`:

```bash
export PATH="$(npm prefix -g)/bin:$PATH"
```

Then restart the shell or reload your shell profile.

During tests and isolated runs, `agentz` accepts `--home <path>` and also respects `AGENTZ_HOME`.

## Conceptual Model

`agentz` separates configuration into two layers:

- Canonical layer: authored files under `~/.agentz/config`
- Projection layer: generated artifacts in each tool's native home such as `~/.codex`, `~/.claude`, and `~/.cursor`

The canonical layer is the source of truth. The projection layer is derived state. Generated artifacts are recorded in `~/.agentz/state/install.json` with metadata needed for drift detection and uninstall.

## Directory Layout

After `agentz init`, the canonical home looks like this:

```text
~/.agentz/
  config/
    manifest.yaml
    policies/
      always-on.md
    profiles/
      review_after.yaml
      supervised.yaml
      locked_down.yaml
    mcp/
      servers.yaml
    hooks/
      index.yaml
    extensions/
      codex.yaml
      claude.yaml
      cursor.yaml
    skills/
      review-check/
        SKILL.md
  state/
    install.json
    backups/
```

See [docs/configuration.md](/Users/mateusz/Projects/agentz/docs/configuration.md) for the file-by-file schema and examples.

A ready-to-copy reference tree lives under [examples](/Users/mateusz/Projects/agentz/examples/README.md).

## Commands

### `agentz init`

Creates the canonical directory tree and seed files only when they do not already exist.

Current behavior:

- does not overwrite existing canonical files
- creates built-in profiles
- creates a sample `review-check` skill
- creates empty extension and MCP/hook files

### `agentz validate`

Loads the canonical configuration and reports schema or cross-file validation failures.

Current validation checks:

- skill names must be lowercase kebab-case
- canonical skill directories must contain `SKILL.md`
- the manifest default profile must exist
- enabled non-external hooks must point to existing files
- MCP servers must define either `command` or `url`
- MCP env values must be environment-variable references

### `agentz diff <codex|claude|cursor|all>`

Prints the planned file operations for an install projection without writing any files.

Current output is intentionally simple:

- one block per target
- one line per planned operation
- warning lines for adapter warnings

### `agentz install <codex|claude|cursor|all>`

Validates canonical config, computes the target adapter plan, applies filesystem operations, and writes `~/.agentz/state/install.json`.

### `agentz explain <codex|claude|cursor|manifest|profiles>`

Prints a concise explanation of what a target will render or what canonical object is currently selected.

### `agentz doctor`

Checks installed artifacts for drift and broken projections.

Current checks:

- missing managed artifacts
- broken symlinks
- content drift for managed files
- Cursor advisory warning when skill projection is unsupported

### `agentz uninstall <codex|claude|cursor|all>`

Removes managed artifacts for the requested target and updates install state.

Uninstall only removes content tracked as managed by `agentz`.

## Adapter Summary

### Codex

- projects `~/.codex/skills` from `~/.agentz/config/skills`
- merges managed keys into `~/.codex/config.toml`
- manages an `agentz` block in `~/.codex/AGENTS.md`
- writes `~/.codex/rules/agentz.rules`

### Claude Code

- projects canonical skills into `~/.claude/skills/<skill-name>`
- merges managed keys into `~/.claude/settings.json`
- manages an `agentz` block in `~/.claude/CLAUDE.md`
- normalizes `bypassPermissions` to `acceptEdits`

### Cursor

- merges managed permissions into `~/.cursor/cli-config.json`
- merges managed MCP servers into `~/.cursor/mcp.json`
- records editor autonomy as advisory install state
- only projects skills when `~/.cursor/capabilities.json` explicitly advertises support

See [docs/adapters.md](/Users/mateusz/Projects/agentz/docs/adapters.md) for exact per-target behavior.

## Safety Model

`agentz` is conservative about ownership.

- Managed writes are atomic.
- Existing files merged by adapters are backed up before overwrite.
- Existing unmanaged directories are not replaced by symlink or copy projections.
- Managed markdown content is isolated to explicit markers.
- Uninstall removes only tracked managed artifacts.
- MCP credentials must be env-var references, not literal secrets.

See [docs/security.md](/Users/mateusz/Projects/agentz/docs/security.md) for the precise guarantees and current caveats.

## Built-In Profiles

The built-in profiles are:

- `review_after`
- `supervised`
- `locked_down`

Their current adapter mappings are documented in [docs/configuration.md](/Users/mateusz/Projects/agentz/docs/configuration.md).

## Verification

Current repository verification:

```bash
npm run typecheck
npm test
npm run build
```

`package.json` also includes `npm run release:check`, which runs the same sequence.

## Current Limitations

This repository is intentionally narrower than the full plan. A few examples:

- `diff` renders install plans only through the CLI, even though the lower-level function supports uninstall plans too.
- `doctor` currently checks tracked artifacts and Cursor advisory status, but it does not yet report every diagnostic described in the original plan.
- Claude skill projection currently symlinks or copies canonical skill directories directly rather than generating wrapper `SKILL.md` shims.
- Cursor capability probing is based on `~/.cursor/capabilities.json` in this implementation.

Those limitations should be documented when sharing the project externally, because they are product-shaping rather than incidental.
