import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { initHome } from "../src/init.js";
import { installTargets, uninstallTargets } from "../src/install.js";
import { runDoctor } from "../src/doctor.js";

const roots: string[] = [];
async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-e2e-existing-"));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("e2e existing home", () => {
  test("install preserves unmanaged content and doctor reports manual drift", async () => {
    const root = await makeRoot();
    const agentzHome = path.join(root, ".agentz");
    await initHome(agentzHome);
    await fs.mkdir(path.join(root, ".codex"), { recursive: true });
    await fs.writeFile(path.join(root, ".codex", "config.toml"), 'user_setting = "keep"\n', "utf8");
    await fs.mkdir(path.join(root, ".claude"), { recursive: true });
    await fs.writeFile(path.join(root, ".claude", "settings.json"), '{"user":true}\n', "utf8");
    await fs.mkdir(path.join(root, ".cursor"), { recursive: true });
    await fs.writeFile(path.join(root, ".cursor", "cli-config.json"), '{"user":true}\n', "utf8");

    await installTargets("all", agentzHome);
    expect(await fs.readFile(path.join(root, ".codex", "config.toml"), "utf8")).toContain('user_setting = "keep"');

    await fs.writeFile(path.join(root, ".codex", "config.toml"), 'approval_policy = "tampered"\n', "utf8");
    const doctor = await runDoctor(agentzHome);
    await uninstallTargets("all", agentzHome);

    expect(doctor.ok).toBe(false);
    expect(doctor.problems.join("\n")).toContain("Drift detected");
  });
});
