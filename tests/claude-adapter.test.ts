import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { initHome } from "../src/init.js";
import { planClaudeInstall } from "../src/adapters/claude.js";
import { loadConfig } from "../src/config.js";
import { createEmptyInstallState } from "../src/state.js";
import { applyPlan } from "../src/fs-plan.js";

const roots: string[] = [];
async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-claude-"));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("claude adapter", () => {
  test("projects skills and merges settings", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    const config = await loadConfig(path.join(root, ".agentz"));
    const state = createEmptyInstallState(root);
    await applyPlan((await planClaudeInstall(config)).operations, { state });

    expect(await fs.readFile(path.join(root, ".claude", "settings.json"), "utf8")).toContain('"permissionMode": "acceptEdits"');
    await fs.access(path.join(root, ".claude", "skills", "review-check", "SKILL.md"));
  });

  test("fails on existing unmanaged personal skill conflict", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    await fs.mkdir(path.join(root, ".claude", "skills", "review-check"), { recursive: true });
    await fs.writeFile(path.join(root, ".claude", "skills", "review-check", "SKILL.md"), "user", "utf8");
    const config = await loadConfig(path.join(root, ".agentz"));

    await expect(applyPlan((await planClaudeInstall(config)).operations, { state: createEmptyInstallState(root) })).rejects.toThrow(
      /Refusing to overwrite unmanaged path/
    );
  });

  test("projects canonical authoring guidance into Claude CLAUDE.md", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    const config = await loadConfig(path.join(root, ".agentz"));
    const state = createEmptyInstallState(root);

    await applyPlan((await planClaudeInstall(config)).operations, { state });

    const claudeMd = await fs.readFile(path.join(root, ".claude", "CLAUDE.md"), "utf8");
    expect(claudeMd).toContain("treat `~/.agentz/config` as the canonical source of truth");
    expect(claudeMd).toContain("Do not author those assets directly in `~/.codex`, `~/.claude`, or `~/.cursor`");
  });
});
