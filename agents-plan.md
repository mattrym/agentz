# Agents v1 Global Design Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `agents` as a user-global CLI that owns one canonical workflow library under `~/.agents/shared`, projects it safely into Codex, Claude Code, and Cursor, and can validate, diff, install, doctor, and uninstall every generated artifact.

**Architecture:** Keep authored content in `~/.agents/shared`; keep generated tool-specific artifacts in each tool's native configuration directories; track every generated artifact and managed block in `~/.agents/state/install.json`. Adapters are explicit, conservative, and capability-checked because Codex, Claude Code, and Cursor do not expose identical skill, policy, permission, MCP, hook, or profile surfaces.

**Tech Stack:** TypeScript Node.js CLI, `commander` for command routing, `zod` for schema validation, `yaml` for YAML, `@iarna/toml` or equivalent TOML parser with stable formatting tests, built-in `fs/promises`, and Vitest for unit/integration tests. If implementing in an existing repo with another stack, preserve that stack but keep the same modules, schemas, tests, and acceptance criteria.

---

## Review: Weak Points Fixed

- The original plan was a product outline, not an implementation plan: it lacked exact modules, data contracts, idempotency rules, rollback behavior, and command-level acceptance criteria.
- It over-assumed tool parity. Codex reads user skills from `$HOME/.agents/skills`, Claude Code reads personal skills from `~/.claude/skills`, and Cursor's current skill/plugin behavior must be capability-probed rather than assumed as a direct `~/.agents/skills` read.
- Claude command projection was too lossy. Claude Code now treats skills as first-class and commands as legacy-compatible, so v1 should generate `~/.claude/skills/<name>/SKILL.md` wrappers by default, not only slash commands.
- Cursor editor autonomy settings were too vague. v1 must install only documented CLI config and MCP/rules surfaces, while recording editor-mode preferences as advisory state that `doctor` reports separately.
- Global config writes were underspecified. v1 needs backups, atomic writes, managed markers, ownership hashes, conflict detection, and uninstall that removes only owned content.
- Hooks and MCP were under-modeled from a security perspective. v1 must not store secrets, must preserve env-var references, must disable hook projection by default unless explicitly enabled, and must validate executable hook paths.
- Profiles mixed portable intent with tool-specific command allowlists. v1 must keep portable intent small and make every unsafe or asymmetric behavior adapter-owned.
- Duplicate skill detection was not executable. v1 must normalize names, report all discovery paths, distinguish managed from unmanaged duplicates, and fail only where duplicates create ambiguous invocation.

## Source Checks

- Codex Agent Skills: Codex reads user skills from `$HOME/.agents/skills`, supports symlinked skill folders, and treats plugins as the distribution unit for reusable skills.
- Codex config/rules: user config is `~/.codex/config.toml`; `sandbox_mode`, `approval_policy`, and `sandbox_workspace_write.*` are first-class config keys; `.rules` files live under `rules/` next to active config layers and can be checked with `codex execpolicy check`.
- Claude Code skills/memory: personal skills live at `~/.claude/skills/<skill-name>/SKILL.md`; `CLAUDE.md` is context, not enforcement; skill files are preferred over large always-on memory for procedural workflows.
- Claude Code permission modes: `auto` has account/model/provider constraints; `bypassPermissions` is unsafe outside isolated environments and must not be the `review_after` default.
- Cursor CLI: documented config includes `~/.cursor/cli-config.json`, MCP uses Cursor's `mcp.json` discovery, and CLI permissions use `Shell(...)` and `Read(...)` tokens.

## Core Decisions

- Canonical authored home is `~/.agents/shared`.
- Active portable skill path is `~/.agents/skills`, normally a symlink to `~/.agents/shared/skills`.
- Generated artifacts are never edited in place without a managed marker, an ownership record, and a backup of the previous file state.
- Managed always-on policy stays minimal and non-security-critical because `AGENTS.md` and `CLAUDE.md` guide behavior but do not enforce permissions.
- Claude default projection is generated personal skills in `~/.claude/skills`, not command files; optional command aliases can be added later but are out of v1 scope.
- Cursor default projection is capability-based: install documented CLI config, MCP, and rules; only project or symlink skills if a local capability probe confirms the installed Cursor version supports the target path.
- Hooks are opt-in per tool adapter in v1.
- `review_after` must never map to Claude `bypassPermissions` or Codex `danger-full-access`.

## Target File Structure

- Create `package.json`: CLI scripts, dependencies, test scripts.
- Create `tsconfig.json`: strict TypeScript config.
- Create `src/cli.ts`: command registration for `init`, `validate`, `explain`, `install`, `diff`, `doctor`, and `uninstall`.
- Create `src/paths.ts`: platform-aware expansion of `~`, tool homes, temp paths, and atomic write paths.
- Create `src/schema.ts`: `zod` schemas for manifest, skills index, policy, profiles, MCP, hooks, extensions, and install state.
- Create `src/state.ts`: load/save `~/.agents/state/install.json`, ownership records, content hashes, backup references.
- Create `src/fs-plan.ts`: dry-run filesystem operation model, atomic writes, symlink-first with copy fallback, backups.
- Create `src/merge/json.ts`: idempotent JSON merge preserving unmanaged keys.
- Create `src/merge/toml.ts`: idempotent TOML merge preserving unmanaged keys where parser support allows.
- Create `src/managed-block.ts`: insert/update/remove managed markdown blocks for `AGENTS.md` and `CLAUDE.md`.
- Create `src/adapters/codex.ts`: Codex skill, policy, profile, MCP, hook, rules, diff, doctor, uninstall behavior.
- Create `src/adapters/claude.ts`: Claude skill wrapper, policy, settings, MCP, hook, permission-mode, diff, doctor, uninstall behavior.
- Create `src/adapters/cursor.ts`: Cursor CLI permissions, MCP, hooks/rules where documented, advisory editor state, capability probe.
- Create `src/profiles.ts`: portable profile schema and adapter renderers.
- Create `src/doctor.ts`: duplicate discovery, broken symlinks, drift, stale backups, unsupported Cursor capability reporting.
- Create `src/validate.ts`: schema and cross-object validation.
- Create `tests/fixtures/home-empty/`: fake home with no prior tool config.
- Create `tests/fixtures/home-existing/`: fake home with user-authored Codex, Claude, and Cursor config.
- Create `tests/fixtures/shared-valid/`: canonical `~/.agents/shared` example.
- Create `tests/fixtures/shared-invalid/`: invalid examples for validation failures.
- Create `tests/*.test.ts`: focused unit and integration tests per module and adapter.

## Canonical Data Model

`~/.agents/shared/manifest.yaml`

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

`~/.agents/shared/profiles/review_after.yaml`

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
        - Shell(npm)
      deny:
        - Read(.env*)
        - Shell(rm)
    advisoryEditor:
      mode: agent
      auto_run: true
      auto_fix_errors: true
```

`~/.agents/state/install.json`

```json
{
  "version": 1,
  "installedAt": "2026-04-25T00:00:00.000Z",
  "home": "/Users/example",
  "targets": {
    "codex": {
      "artifacts": []
    },
    "claude": {
      "artifacts": []
    },
    "cursor": {
      "artifacts": []
    }
  }
}
```

Each artifact record must include `path`, `kind`, `managedBy: "agents"`, `sourceHash`, `lastWrittenHash`, `backupPath`, and `projectionMode`.

## Task 1: Scaffold CLI and Schemas

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `src/cli.ts`
- Create: `src/paths.ts`
- Create: `src/schema.ts`
- Create: `tests/schema.test.ts`

- [ ] Add dependencies and scripts: `agents`, `test`, `typecheck`, and `build`.
- [ ] Implement strict schemas for every canonical file listed in "Canonical Data Model".
- [ ] Implement `AGENTS_HOME` override for tests; default to `~/.agents`.
- [ ] Implement `--home <path>` hidden test flag or env override so integration tests never touch the real home directory.
- [ ] Add tests that valid fixtures parse and invalid fixtures fail with actionable object paths.
- [ ] Run `npm test -- tests/schema.test.ts`; expected: all schema tests pass.

## Task 2: Implement Safe Filesystem Planning

**Files:**
- Create: `src/fs-plan.ts`
- Create: `src/state.ts`
- Create: `tests/fs-plan.test.ts`
- Modify: `src/schema.ts`

- [ ] Model planned operations as `mkdir`, `write`, `symlink`, `copyDir`, `removeManaged`, and `backup`.
- [ ] Implement atomic writes through a temp file in the same directory followed by rename.
- [ ] Implement symlink-first for `~/.agents/skills -> ~/.agents/shared/skills`; if symlink fails, copy and record `projectionMode: "copy"`.
- [ ] Refuse to overwrite unmanaged files unless the caller passes an explicit conflict resolution mode.
- [ ] Save backups under `~/.agents/state/backups/<timestamp>/...`.
- [ ] Add tests for idempotent re-run, copy fallback, conflict refusal, backup creation, and uninstall of owned artifacts only.
- [ ] Run `npm test -- tests/fs-plan.test.ts`; expected: all filesystem planning tests pass.

## Task 3: Implement Config Merges and Managed Blocks

**Files:**
- Create: `src/merge/json.ts`
- Create: `src/merge/toml.ts`
- Create: `src/managed-block.ts`
- Create: `tests/merge-json.test.ts`
- Create: `tests/merge-toml.test.ts`
- Create: `tests/managed-block.test.ts`

- [ ] JSON merge must preserve unknown keys, replace only owned managed keys, and delete owned keys during uninstall.
- [ ] TOML merge must preserve unknown keys and render stable output; if comments cannot be preserved by the parser, document that limitation in `diff` output before write.
- [ ] Managed markdown blocks must use exact markers:

```markdown
<!-- BEGIN MANAGED BY agents -->
...
<!-- END MANAGED BY agents -->
```

- [ ] Managed block removal must leave surrounding user content intact.
- [ ] Add tests for insert, update, duplicate marker detection, removal, and user content preservation.
- [ ] Run `npm test -- tests/merge-json.test.ts tests/merge-toml.test.ts tests/managed-block.test.ts`; expected: all merge tests pass.

## Task 4: Implement Codex Adapter

**Files:**
- Create: `src/adapters/codex.ts`
- Create: `tests/codex-adapter.test.ts`
- Modify: `src/profiles.ts`
- Modify: `src/doctor.ts`

- [ ] Project skills by ensuring `~/.agents/skills` exists; do not duplicate into `~/.codex/skills`.
- [ ] Project always-on policy as a managed block in `~/.codex/AGENTS.md`.
- [ ] Merge MCP, hooks, `approval_policy`, `sandbox_mode`, and `sandbox_workspace_write.*` into `~/.codex/config.toml`.
- [ ] Render command rules into `~/.codex/rules/agents.rules` only from Codex adapter config, not from portable profile intent.
- [ ] Add optional validation hook that runs `codex execpolicy check` when `codex` is installed; skip with a warning when unavailable.
- [ ] Add tests for clean install, existing config merge, profile rendering, managed block update, duplicate skills report, and uninstall.
- [ ] Run `npm test -- tests/codex-adapter.test.ts`; expected: all Codex adapter tests pass.

## Task 5: Implement Claude Adapter

**Files:**
- Create: `src/adapters/claude.ts`
- Create: `tests/claude-adapter.test.ts`
- Modify: `src/profiles.ts`
- Modify: `src/doctor.ts`

- [ ] Generate one wrapper skill per canonical skill at `~/.claude/skills/<name>/SKILL.md`.
- [ ] Wrapper skills must preserve `name`, `description`, supporting-file references, and invocation semantics; if symlinking a whole skill directory is possible, prefer symlink and record it.
- [ ] Project always-on policy as a managed block in `~/.claude/CLAUDE.md`, explicitly noting that it is guidance, not enforcement.
- [ ] Merge MCP/hooks/settings into `~/.claude/settings.json` without overwriting unmanaged settings.
- [ ] Render `review_after` to `acceptEdits` by default; render `auto` only when the user explicitly selects a profile whose Claude adapter sets `enableAutoMode: true`.
- [ ] Never render `bypassPermissions` from built-in profiles.
- [ ] Add tests for skill projection, existing personal skills conflict, settings merge, permission-mode rendering, managed block update, and uninstall.
- [ ] Run `npm test -- tests/claude-adapter.test.ts`; expected: all Claude adapter tests pass.

## Task 6: Implement Cursor Adapter

**Files:**
- Create: `src/adapters/cursor.ts`
- Create: `tests/cursor-adapter.test.ts`
- Modify: `src/profiles.ts`
- Modify: `src/doctor.ts`

- [ ] Implement a Cursor capability probe that records installed CLI version, readable config locations, and whether local skill projection is supported.
- [ ] Merge CLI permissions into `~/.cursor/cli-config.json` using documented permission tokens only.
- [ ] Merge MCP into Cursor's documented `mcp.json` location while preserving user servers.
- [ ] Store editor autonomy preferences as advisory state in `~/.agents/state/install.json`; do not write undocumented editor-internal settings.
- [ ] If skill projection is unsupported or unknown, report `skills: advisory-only` in `agents doctor` instead of pretending install succeeded.
- [ ] If skill projection is supported, project skills through the documented path discovered by the probe and record the projection mode.
- [ ] Add tests for CLI config merge, MCP merge, unsupported skill capability warning, advisory editor state, and uninstall.
- [ ] Run `npm test -- tests/cursor-adapter.test.ts`; expected: all Cursor adapter tests pass.

## Task 7: Implement CLI Commands

**Files:**
- Modify: `src/cli.ts`
- Create: `src/validate.ts`
- Create: `src/diff.ts`
- Create: `src/install.ts`
- Create: `src/uninstall.ts`
- Create: `src/explain.ts`
- Create: `tests/cli.test.ts`

- [ ] `agents init` creates the canonical directory tree and sample files only when absent.
- [ ] `agents validate` validates schema and cross-object references; it must fail on missing profile references, invalid skill names, invalid hook paths, duplicate canonical skill names, and malformed MCP entries.
- [ ] `agents diff <codex|claude|cursor|all>` prints planned file operations and config changes without writing.
- [ ] `agents install <codex|claude|cursor|all>` writes only after validation passes and records state for every artifact.
- [ ] `agents explain <target|object>` explains source object, rendered artifact paths, adapter decisions, and unsupported/advisory fields.
- [ ] `agents doctor` checks broken symlinks, drift from recorded hashes, unmanaged duplicates, unsupported Cursor capability, missing tool CLIs, and stale backups.
- [ ] `agents uninstall <codex|claude|cursor|all>` removes only owned artifacts and managed blocks, then updates install state.
- [ ] Add CLI integration tests against fake home directories for every command.
- [ ] Run `npm test -- tests/cli.test.ts`; expected: all CLI tests pass.

## Task 8: Add End-to-End Fixtures

**Files:**
- Create: `tests/e2e-empty-home.test.ts`
- Create: `tests/e2e-existing-home.test.ts`
- Create: `tests/fixtures/home-empty/.keep`
- Create: `tests/fixtures/home-existing/.codex/config.toml`
- Create: `tests/fixtures/home-existing/.claude/settings.json`
- Create: `tests/fixtures/home-existing/.cursor/cli-config.json`

- [ ] Test install into an empty fake home for all targets.
- [ ] Test second install is a no-op except timestamp-independent state normalization.
- [ ] Test install into existing configs preserves unmanaged content.
- [ ] Test `doctor` passes after install.
- [ ] Test manual drift is reported by `doctor`.
- [ ] Test uninstall removes owned content and preserves original unmanaged files.
- [ ] Run `npm test -- tests/e2e-empty-home.test.ts tests/e2e-existing-home.test.ts`; expected: all e2e tests pass.

## Task 9: Documentation and Release Gate

**Files:**
- Create: `README.md`
- Create: `docs/configuration.md`
- Create: `docs/adapters.md`
- Create: `docs/security.md`
- Modify: `package.json`

- [ ] Document canonical directory layout and generated artifact locations.
- [ ] Document exact safety guarantees: no unmanaged overwrite by default, backups before writes, no secret storage, hooks opt-in, Cursor advisory-only behavior.
- [ ] Document profile mappings for `review_after`, `supervised`, and `locked_down`.
- [ ] Document troubleshooting commands: `agents diff all`, `agents doctor`, and `agents uninstall all`.
- [ ] Add release gate script that runs `npm run typecheck`, `npm test`, and `npm run build`.
- [ ] Run `npm run typecheck && npm test && npm run build`; expected: all pass.

## Built-In Profile Requirements

### `review_after`

- Codex: `approval_policy = "on-request"`, `sandbox_mode = "workspace-write"`, network disabled inside workspace-write sandbox unless explicitly overridden.
- Claude: `permissionMode = "acceptEdits"`, not `auto` by default.
- Cursor: allow reads, ask for shell/package/git commands, deny env reads and destructive deletion by default.

### `supervised`

- Codex: approval prompts for writes and non-read commands, workspace-write sandbox, network disabled.
- Claude: `permissionMode = "default"`.
- Cursor: read-only plus ask for shell and writes where supported.

### `locked_down`

- Codex: `sandbox_mode = "read-only"`, approval policy requiring prompts for changes.
- Claude: `permissionMode = "dontAsk"` only with narrow pre-approved rules; otherwise `default`.
- Cursor: read-only permissions and denied shell by default.

## Validation Rules

- Skill names must be lowercase kebab-case and unique within canonical storage.
- Canonical skill directories must contain `SKILL.md`.
- `~/.agents/skills` must be either an owned symlink to `~/.agents/shared/skills` or an owned copy projection.
- Generated files must have matching state records.
- Managed markdown files must contain at most one `agents` managed block.
- MCP server entries must not contain literal secret values; require env-var references for credentials.
- Hook entries must point to existing files under `~/.agents/shared/hooks` unless explicitly marked external and enabled by adapter config.
- Profiles must use only known portable intent keys and known adapter keys.
- Tool adapters must report unsupported fields as warnings, not silently drop them.

## Acceptance Criteria

- `agents init` followed by `agents validate` succeeds in an empty fake home.
- `agents diff all` shows deterministic planned operations before install.
- `agents install all` creates canonical active skills and generated tool artifacts without writing undocumented Cursor editor settings.
- Running `agents install all` twice is idempotent.
- `agents doctor` reports no drift immediately after install.
- Editing a managed file manually causes `agents doctor` to report drift with the affected path.
- `agents uninstall all` removes only owned artifacts and managed blocks, preserving unmanaged config content.
- Tests cover empty-home, existing-home, conflict, drift, duplicate skill, symlink failure, and unsupported Cursor skill projection scenarios.

## Sources

- Codex Agent Skills: https://developers.openai.com/codex/skills
- Codex Config Reference: https://developers.openai.com/codex/config-reference
- Codex Rules: https://developers.openai.com/codex/rules
- Codex Plugins: https://developers.openai.com/codex/plugins/build
- Claude Code Skills: https://code.claude.com/docs/en/skills
- Claude Code Memory: https://code.claude.com/docs/en/memory
- Claude Code Permission Modes: https://code.claude.com/docs/en/permission-modes
- Claude Code Settings: https://code.claude.com/docs/en/settings
- Cursor CLI Permissions: https://docs.cursor.com/cli/reference/permissions
- Cursor CLI MCP: https://docs.cursor.com/cli/mcp
- Cursor Skills Changelog: https://cursor.com/changelog/2-4
