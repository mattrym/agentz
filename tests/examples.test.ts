import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { validateSharedConfig } from "../src/validate.js";

const tempRoots: string[] = [];

async function makeTempDir() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-examples-"));
  tempRoots.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempRoots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe("example configs", () => {
  test("reference example validates as a ready-to-copy config tree", async () => {
    const root = await makeTempDir();
    const agentzHome = path.join(root, ".agentz");
    const configHome = path.join(agentzHome, "config");
    await fs.mkdir(agentzHome, { recursive: true });
    await fs.cp(path.resolve("examples", "reference", "config"), configHome, { recursive: true });

    const result = await validateSharedConfig(agentzHome);
    expect(result.ok, result.errors.join("\n")).toBe(true);
  });
});
