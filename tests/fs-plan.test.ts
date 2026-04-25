import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";
import { applyPlan, planSkillProjection } from "../src/fs-plan.js";
import { createEmptyInstallState } from "../src/state.js";

const tempRoots: string[] = [];

async function makeTempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-fs-plan-"));
  tempRoots.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("fs-plan", () => {
  test("supports idempotent managed writes", async () => {
    const root = await makeTempDir();
    const state = createEmptyInstallState(root);
    const filePath = path.join(root, ".codex", "AGENTS.md");

    await applyPlan(
      [{ type: "write", path: filePath, content: "hello\n", kind: "policy", target: "codex" }],
      { state, now: new Date("2026-04-25T00:00:00.000Z") }
    );
    const first = await fs.readFile(filePath, "utf8");

    await applyPlan(
      [{ type: "write", path: filePath, content: "hello\n", kind: "policy", target: "codex" }],
      { state, now: new Date("2026-04-25T00:01:00.000Z") }
    );
    const second = await fs.readFile(filePath, "utf8");

    expect(first).toBe("hello\n");
    expect(second).toBe("hello\n");
    expect(state.targets.codex.artifacts).toHaveLength(1);
  });

  test("falls back to copying skills when symlink creation fails", async () => {
    const root = await makeTempDir();
    const sourceDir = path.join(root, "shared", "skills");
    const targetDir = path.join(root, "skills");
    const state = createEmptyInstallState(root);
    await fs.mkdir(sourceDir, { recursive: true });
    await fs.writeFile(path.join(sourceDir, "SKILL.md"), "skill", "utf8");

    const symlinkSpy = vi.spyOn(fs, "symlink").mockRejectedValueOnce(new Error("symlink denied"));
    await applyPlan([planSkillProjection(targetDir, sourceDir, "codex")], { state });
    symlinkSpy.mockRestore();

    expect(await fs.readFile(path.join(targetDir, "SKILL.md"), "utf8")).toBe("skill");
    expect(state.targets.codex.artifacts[0]?.projectionMode).toBe("copy");
  });

  test("refuses unmanaged overwrite without explicit conflict mode", async () => {
    const root = await makeTempDir();
    const state = createEmptyInstallState(root);
    const filePath = path.join(root, "settings.json");
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, '{"user":true}\n', "utf8");

    await expect(
      applyPlan(
        [{ type: "write", path: filePath, content: '{"managed":true}\n', kind: "settings", target: "claude" }],
        { state }
      )
    ).rejects.toThrow(/Refusing to overwrite unmanaged file/);
  });

  test("creates backups when rewriting managed files", async () => {
    const root = await makeTempDir();
    const state = createEmptyInstallState(root);
    const filePath = path.join(root, ".codex", "config.toml");

    await applyPlan(
      [{ type: "write", path: filePath, content: 'approval_policy = "on-request"\n', kind: "config", target: "codex" }],
      { state, now: new Date("2026-04-25T00:00:00.000Z") }
    );
    await applyPlan(
      [{ type: "write", path: filePath, content: 'approval_policy = "never"\n', kind: "config", target: "codex" }],
      { state, now: new Date("2026-04-25T00:01:00.000Z") }
    );

    const artifact = state.targets.codex.artifacts[0];
    expect(artifact?.backupPath).toMatch(/state\/backups/);
    expect(artifact?.backupPath ? await fs.readFile(artifact.backupPath, "utf8") : "").toContain("on-request");
  });

  test("removes only owned artifacts during uninstall", async () => {
    const root = await makeTempDir();
    const state = createEmptyInstallState(root);
    const managedPath = path.join(root, ".codex", "rules", "agentz.rules");
    const unmanagedPath = path.join(root, ".codex", "rules", "user.rules");

    await applyPlan(
      [{ type: "write", path: managedPath, content: "allow", kind: "rules", target: "codex" }],
      { state }
    );
    await fs.mkdir(path.dirname(unmanagedPath), { recursive: true });
    await fs.writeFile(unmanagedPath, "keep", "utf8");

    await applyPlan(
      [
        { type: "removeManaged", path: managedPath, target: "codex" },
        { type: "removeManaged", path: unmanagedPath, target: "codex" }
      ],
      { state }
    );

    await expect(fs.stat(managedPath)).rejects.toThrow();
    expect(await fs.readFile(unmanagedPath, "utf8")).toBe("keep");
  });
});
