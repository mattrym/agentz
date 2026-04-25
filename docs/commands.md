# Commands

This document describes the CLI surface implemented today.

## Global Option

### `--home <path>`

Overrides `AGENTZ_HOME`.

In this implementation:

- canonical content is read from `<path>/config`
- install state is written under `<path>/state`
- tool homes are resolved relative to the parent directory of `<path>`

Example:

```bash
agentz --home /tmp/demo/.agentz init
```

This uses:

- canonical home: `/tmp/demo/.agentz`
- Codex home: `/tmp/demo/.codex`
- Claude home: `/tmp/demo/.claude`
- Cursor home: `/tmp/demo/.cursor`

## `agentz init`

Initializes the canonical home if files are absent.

Output:

```text
initialized
```

## `agentz validate`

Validates the canonical home.

Success output:

```text
valid
```

Failure behavior:

- exits non-zero
- prints one or more validation errors to stderr

## `agentz diff <target>`

Supported targets:

- `codex`
- `claude`
- `cursor`
- `all`

Output is a list of planned operations, for example:

```text
[codex]
mkdir /Users/example/.codex
symlink /Users/example/.codex/skills
write /Users/example/.codex/config.toml
write /Users/example/.codex/AGENTS.md
write /Users/example/.codex/rules/agentz.rules
```

## `agentz install <target>`

Supported targets:

- `codex`
- `claude`
- `cursor`
- `all`

Success output:

```text
installed all
```

Warnings, if any, are printed after the success line.

## `agentz explain <target>`

Supported targets:

- `codex`
- `claude`
- `cursor`
- `manifest`
- `profiles`

This command prints concise adapter or canonical-object explanations rather than raw config dumps.

## `agentz doctor`

Success output:

```text
ok
```

Warnings may be printed below `ok`.

Failure behavior:

- exits non-zero
- prints one or more problems to stderr

## `agentz uninstall <target>`

Supported targets:

- `codex`
- `claude`
- `cursor`
- `all`

Success output:

```text
uninstalled all
```
