import fs from "node:fs/promises";
import fsSync from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { createCli, shouldRunCli } from "../src/cli.js";
import packageJson from "../package.json" with { type: "json" };

const roots: string[] = [];
async function makeRoot() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "agentz-cli-"));
  roots.push(root);
  return root;
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

async function runCli(args: string[], agentzHome: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const stdout: string[] = [];
  const stderr: string[] = [];
  const originalStdout = process.stdout.write.bind(process.stdout);
  const originalStderr = process.stderr.write.bind(process.stderr);
  const originalHome = process.env.AGENTZ_HOME;
  process.env.AGENTZ_HOME = agentzHome;
  process.stdout.write = ((chunk: string | Uint8Array) => {
    stdout.push(String(chunk));
    return true;
  }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => {
    stderr.push(String(chunk));
    return true;
  }) as typeof process.stderr.write;

  let exitCode = 0;
  try {
    await createCli().exitOverride().parseAsync(["node", "agentz", ...args], { from: "node" });
  } catch (error) {
    exitCode = 1;
    stderr.push(error instanceof Error ? `${error.message}\n` : `${String(error)}\n`);
  } finally {
    process.stdout.write = originalStdout;
    process.stderr.write = originalStderr;
    if (originalHome === undefined) {
      delete process.env.AGENTZ_HOME;
    } else {
      process.env.AGENTZ_HOME = originalHome;
    }
  }

  return { stdout: stdout.join(""), stderr: stderr.join(""), exitCode };
}

describe("cli", () => {
  test("cli source has a node shebang for linked execution", async () => {
    const source = await fs.readFile(path.resolve("src/cli.ts"), "utf8");
    expect(source.startsWith("#!/usr/bin/env node")).toBe(true);
  });

  test("package bin points at the built cli entrypoint", () => {
    expect(packageJson.bin.agentz).toBe("./dist/src/cli.js");
  });

  test("main detection works through a symlinked executable path", async () => {
    const root = await makeRoot();
    const target = path.join(root, "cli.js");
    const link = path.join(root, "agentz");
    await fs.writeFile(target, "", "utf8");
    fsSync.symlinkSync(target, link);

    expect(shouldRunCli(new URL(`file://${target}`).toString(), link)).toBe(true);
  });

  test("init, validate, diff, install, doctor, explain, uninstall work against fake home", async () => {
    const root = await makeRoot();
    const agentzHome = path.join(root, ".agentz");

    expect((await runCli(["init"], agentzHome)).stdout).toContain("initialized");
    expect((await runCli(["validate"], agentzHome)).stdout).toContain("valid");
    expect((await runCli(["diff", "all"], agentzHome)).stdout).toContain("[codex]");
    expect((await runCli(["install", "all"], agentzHome)).stdout).toContain("installed all");
    expect((await runCli(["doctor"], agentzHome)).stdout).toContain("ok");
    expect((await runCli(["explain", "cursor"], agentzHome)).stdout).toContain("Cursor CLI permissions");
    expect((await runCli(["uninstall", "all"], agentzHome)).stdout).toContain("uninstalled all");
  });
});
