# Configuration

This document describes the canonical configuration format implemented in this repository.

## Overview

Canonical authored content lives under `~/.agentz/config`. The manifest points to the other canonical objects:

- policies
- profiles
- MCP server definitions
- hook definitions
- adapter-specific extensions
- skills

The CLI treats this tree as the source of truth and derives tool-specific artifacts from it.

## `manifest.yaml`

Required file: `~/.agentz/config/manifest.yaml`

Current shape:

```yaml
version: 1
skillsDir: skills
policies:
  alwaysOn: policies/always-on.md
profiles:
  default: review_after
  dir: profiles
mcp:
  servers: mcp/servers.yaml
hooks:
  dir: hooks
extensions:
  codex: extensions/codex.yaml
  claude: extensions/claude.yaml
  cursor: extensions/cursor.yaml
```

Notes:

- `version` must be `1`
- `profiles.default` must name a profile that exists in `profiles.dir`
- all paths are interpreted relative to `~/.agentz/config`

## Profiles

Profiles live in `~/.agentz/config/profiles/*.yaml`.

Current schema:

```yaml
version: 1
name: review_after
intent:
  supervision: review_after
  review_style: diff_after_changes
  sandbox: workspace_write
  network: restricted
adapters:
  codex:
    approval_policy: on-request
    sandbox_mode: workspace-write
    sandbox_workspace_write:
      network_access: false
  claude:
    permissionMode: acceptEdits
    enableAutoMode: false
  cursor:
    permissions:
      allow:
        - Read(**)
      ask:
        - Shell(git)
      deny:
        - Read(.env*)
    advisoryEditor:
      mode: agent
      auto_run: true
      auto_fix_errors: true
```

### Name Rules

- profile names may use lowercase snake_case or kebab-case
- built-in profiles created by `agentz init` use snake_case

### Built-In Profiles

#### `review_after`

- Codex:
  - `approval_policy: on-request`
  - `sandbox_mode: workspace-write`
  - workspace-write network disabled
- Claude:
  - `permissionMode: acceptEdits`
  - `enableAutoMode: false`
- Cursor:
  - allow `Read(**)`
  - ask for `Shell(git)`, `Shell(npm)`, `Write(**)`
  - deny `Read(.env*)`, `Shell(rm)`

#### `supervised`

- Codex:
  - `approval_policy: untrusted`
  - `sandbox_mode: workspace-write`
  - workspace-write network disabled
- Claude:
  - `permissionMode: default`
- Cursor:
  - allow `Read(**)`
  - ask for `Shell(git)`, `Shell(npm)`, `Write(**)`
  - deny `Read(.env*)`

#### `locked_down`

- Codex:
  - `approval_policy: untrusted`
  - `sandbox_mode: read-only`
- Claude:
  - `permissionMode: default`
- Cursor:
  - allow `Read(**)`
  - deny `Shell(*)`, `Write(**)`, `Read(.env*)`

## Skills

Canonical skills live under:

```text
~/.agentz/config/skills/<skill-name>/SKILL.md
```

Validation rules:

- directory name must be lowercase kebab-case
- `SKILL.md` must exist
- duplicate names after lowercase normalization are rejected

`agentz init` currently creates one sample skill:

```text
~/.agentz/config/skills/review-check/SKILL.md
```

## MCP Servers

Canonical MCP servers live in `~/.agentz/config/mcp/servers.yaml`.

Current schema:

```yaml
version: 1
servers:
  local-tools:
    command: npx
    transport: stdio
    args:
      - -y
      - "@modelcontextprotocol/server-filesystem"
    env:
      API_TOKEN: ${API_TOKEN}
```

Rules:

- each server key must be lowercase kebab-case
- each server must define either `command` or `url`
- `transport` must be one of `stdio`, `http`, or `sse`
- `env` values must be env-var references such as `${API_TOKEN}` or `$API_TOKEN`

## Hooks

Canonical hooks live in `~/.agentz/config/hooks/index.yaml`.

Current schema:

```yaml
version: 1
hooks:
  preflight:
    command: hooks/preflight.sh
    enabled: false
    external: false
    events:
      - before-install
```

Rules:

- hook names must be lowercase kebab-case
- `enabled: true` hooks must point to an existing file unless `external: true`
- disabled hooks are allowed to point at files that do not exist yet

## Extensions

Extensions are adapter-specific knobs stored in:

- `~/.agentz/config/extensions/codex.yaml`
- `~/.agentz/config/extensions/claude.yaml`
- `~/.agentz/config/extensions/cursor.yaml`

Current shapes:

```yaml
# codex.yaml
version: 1
mcp: {}
hooks: {}
rules: []
```

```yaml
# claude.yaml
version: 1
settings: {}
mcp: {}
hooks: {}
```

```yaml
# cursor.yaml
version: 1
mcp: {}
hooks: {}
```

At the moment:

- Codex `rules` are rendered into `~/.codex/rules/agentz.rules`
- Claude and Cursor extension documents are loaded and validated, but only selected fields are currently projected

## Install State

Generated artifact state is recorded in:

```text
~/.agentz/state/install.json
```

Each artifact record includes:

- `path`
- `kind`
- `managedBy`
- `sourceHash`
- `lastWrittenHash`
- `backupPath`
- `projectionMode`

This state is used for drift detection and uninstall.
