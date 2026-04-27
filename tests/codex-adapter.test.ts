import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { initHome } from "../src/init.js";
import { planCodexInstall } from "../src/adapters/codex.js";
import { loadConfig } from "../src/config.js";
import { createEmptyInstallState } from "../src/state.js";
import { applyPlan } from "../src/fs-plan.js";

const roots: string[] = [];
async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-codex-"));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("codex adapter", () => {
  test("installs into clean home and renders profile values", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    const config = await loadConfig(path.join(root, ".agentz"));
    const plan = await planCodexInstall(config);
    const state = createEmptyInstallState(root);
    await applyPlan(plan.operations, { state });

    const toml = await fs.readFile(path.join(root, ".codex", "config.toml"), "utf8");
    expect(toml).toContain('approval_policy = "on-request"');
    expect(toml).toContain('sandbox_mode = "workspace-write"');
    expect(await fs.readlink(path.join(root, ".codex", "skills", "review-check"))).toContain(path.join(".agentz", "config", "skills", "review-check"));
  });

  test("updates existing config and managed block", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    await fs.mkdir(path.join(root, ".codex"), { recursive: true });
    await fs.writeFile(path.join(root, ".codex", "config.toml"), 'user_setting = "keep"\n', "utf8");
    await fs.writeFile(path.join(root, ".codex", "AGENTS.md"), "User notes\n", "utf8");

    const config = await loadConfig(path.join(root, ".agentz"));
    const state = createEmptyInstallState(root);
    await applyPlan((await planCodexInstall(config)).operations, { state });

    expect(await fs.readFile(path.join(root, ".codex", "config.toml"), "utf8")).toContain('user_setting = "keep"');
    expect(await fs.readFile(path.join(root, ".codex", "AGENTS.md"), "utf8")).toContain("BEGIN MANAGED BY agentz");
  });

  test("projects canonical authoring guidance into Codex AGENTS.md", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    const config = await loadConfig(path.join(root, ".agentz"));
    const state = createEmptyInstallState(root);

    await applyPlan((await planCodexInstall(config)).operations, { state });

    const agentsMd = await fs.readFile(path.join(root, ".codex", "AGENTS.md"), "utf8");
    expect(agentsMd).toContain("treat `~/.agentz/config` as the canonical source of truth");
    expect(agentsMd).toContain("Do not author those assets directly in `~/.codex`, `~/.claude`, or `~/.cursor`");
  });

  test("merges canonical skills into an existing Codex skills directory", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    await fs.mkdir(path.join(root, ".codex", "skills", ".system"), { recursive: true });
    await fs.writeFile(path.join(root, ".codex", "skills", ".system", ".codex-system-skills.marker"), "marker", "utf8");
    await fs.mkdir(path.join(root, ".codex", "skills", "user-skill"), { recursive: true });
    await fs.writeFile(path.join(root, ".codex", "skills", "user-skill", "SKILL.md"), "user", "utf8");

    const config = await loadConfig(path.join(root, ".agentz"));
    const plan = await planCodexInstall(config);
    const state = createEmptyInstallState(root);
    await applyPlan(plan.operations, { state });

    expect(await fs.readFile(path.join(root, ".codex", "skills", ".system", ".codex-system-skills.marker"), "utf8")).toBe("marker");
    expect(await fs.readFile(path.join(root, ".codex", "skills", "user-skill", "SKILL.md"), "utf8")).toBe("user");
    expect(await fs.readlink(path.join(root, ".codex", "skills", "review-check"))).toContain(path.join(".agentz", "config", "skills", "review-check"));
  });
});
