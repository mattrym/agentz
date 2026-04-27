import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { initHome } from "../src/init.js";
import { planCursorInstall } from "../src/adapters/cursor.js";
import { loadConfig } from "../src/config.js";
import { createEmptyInstallState } from "../src/state.js";
import { applyPlan } from "../src/fs-plan.js";

const roots: string[] = [];
async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-cursor-"));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("cursor adapter", () => {
  test("merges cli config and reports advisory-only skills when unsupported", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    const config = await loadConfig(path.join(root, ".agentz"));
    const plan = await planCursorInstall(config);
    const state = createEmptyInstallState(root);
    state.targets.cursor.advisory = plan.advisory;
    await applyPlan(plan.operations, { state });

    expect(await fs.readFile(path.join(root, ".cursor", "cli-config.json"), "utf8")).toContain('"permissions"');
    expect(plan.warnings).toContain("Cursor skills: advisory-only");
  });

  test("projects skills when capability file enables it", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    await fs.mkdir(path.join(root, ".cursor"), { recursive: true });
    await fs.writeFile(
      path.join(root, ".cursor", "capabilities.json"),
      JSON.stringify(
        {
          cliVersion: "1.0.0",
          supportsSkillProjection: true,
          skillsPath: path.join(root, ".cursor", "skills")
        },
        null,
        2
      ),
      "utf8"
    );

    const config = await loadConfig(path.join(root, ".agentz"));
    const plan = await planCursorInstall(config);
    const state = createEmptyInstallState(root);
    state.targets.cursor.advisory = plan.advisory;
    await applyPlan(plan.operations, { state });

    await fs.access(path.join(root, ".cursor", "skills"));
    expect(plan.warnings).toEqual([]);
  });

  test("merges canonical skills into an existing Cursor skills directory", async () => {
    const root = await makeRoot();
    await initHome(path.join(root, ".agentz"));
    await fs.mkdir(path.join(root, ".cursor"), { recursive: true });
    await fs.writeFile(
      path.join(root, ".cursor", "capabilities.json"),
      JSON.stringify(
        {
          cliVersion: "1.0.0",
          supportsSkillProjection: true,
          skillsPath: path.join(root, ".cursor", "skills")
        },
        null,
        2
      ),
      "utf8"
    );
    await fs.mkdir(path.join(root, ".cursor", "skills", "user-skill"), { recursive: true });
    await fs.writeFile(path.join(root, ".cursor", "skills", "user-skill", "SKILL.md"), "user", "utf8");

    const config = await loadConfig(path.join(root, ".agentz"));
    const plan = await planCursorInstall(config);
    const state = createEmptyInstallState(root);
    state.targets.cursor.advisory = plan.advisory;
    await applyPlan(plan.operations, { state });

    expect(await fs.readFile(path.join(root, ".cursor", "skills", "user-skill", "SKILL.md"), "utf8")).toBe("user");
    expect(await fs.readlink(path.join(root, ".cursor", "skills", "review-check"))).toContain(path.join(".agentz", "config", "skills", "review-check"));
  });
});
