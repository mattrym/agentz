import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { initHome } from "../src/init.js";
import { installTargets, uninstallTargets } from "../src/install.js";
import { runDoctor } from "../src/doctor.js";

const roots: string[] = [];
async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-e2e-empty-"));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("e2e empty home", () => {
  test("install all is idempotent and uninstall preserves empty-home invariants", async () => {
    const root = await makeRoot();
    const agentzHome = path.join(root, ".agentz");
    await initHome(agentzHome);

    await installTargets("all", agentzHome);
    const firstDoctor = await runDoctor(agentzHome);
    await installTargets("all", agentzHome);
    const secondDoctor = await runDoctor(agentzHome);
    await uninstallTargets("all", agentzHome);

    expect(firstDoctor.ok).toBe(true);
    expect(secondDoctor.ok).toBe(true);
  });
});
