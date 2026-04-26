#!/usr/bin/env node

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { runDoctor } from "./doctor.js";
import { renderDiff } from "./diff.js";
import { explainTarget } from "./explain.js";
import { initHome } from "./init.js";
import { installTargets, uninstallTargets } from "./install.js";
import { validateSharedConfig } from "./validate.js";

export interface CliContext {
  homeOverride?: string;
}

export function shouldRunCli(importMetaUrl: string, argv1?: string): boolean {
  if (!argv1) {
    return false;
  }

  try {
    return fs.realpathSync(fileURLToPath(importMetaUrl)) === fs.realpathSync(argv1);
  } catch {
    return fileURLToPath(importMetaUrl) === argv1;
  }
}

export function createCli(): Command {
  const program = new Command();

  program
    .name("agentz")
    .description("Project global agent workflow manager")
    .option("--home <path>", "Override AGENTZ_HOME for tests and isolated runs")
    .hook("preAction", (thisCommand) => {
      const opts = thisCommand.opts<{ home?: string }>();
      if (opts.home) {
        process.env.AGENTZ_HOME = opts.home;
      }
    });

  program.command("init").allowUnknownOption(false).action(async () => {
    await initHome(process.env.AGENTZ_HOME);
    process.stdout.write("initialized\n");
  });

  program.command("validate").allowUnknownOption(false).action(async () => {
    const result = await validateSharedConfig(process.env.AGENTZ_HOME);
    if (!result.ok) {
      throw new Error(result.errors.join("\n"));
    }
    process.stdout.write("valid\n");
  });

  program.command("diff").argument("<target>").allowUnknownOption(false).action(async (target) => {
    process.stdout.write(await renderDiff(target, "install", process.env.AGENTZ_HOME));
  });

  program.command("install").argument("<target>").allowUnknownOption(false).action(async (target) => {
    const warnings = await installTargets(target, process.env.AGENTZ_HOME);
    process.stdout.write(`installed ${target}\n`);
    if (warnings.length) {
      process.stdout.write(`${warnings.join("\n")}\n`);
    }
  });

  program.command("explain").argument("<target>").allowUnknownOption(false).action(async (target) => {
    process.stdout.write(await explainTarget(target, process.env.AGENTZ_HOME));
  });

  program.command("doctor").allowUnknownOption(false).action(async () => {
    const result = await runDoctor(process.env.AGENTZ_HOME);
    if (!result.ok) {
      throw new Error(result.problems.join("\n"));
    }
    process.stdout.write(["ok", ...result.warnings].join("\n").trimEnd() + "\n");
  });

  program.command("uninstall").argument("<target>").allowUnknownOption(false).action(async (target) => {
    const warnings = await uninstallTargets(target, process.env.AGENTZ_HOME);
    process.stdout.write(`uninstalled ${target}\n`);
    if (warnings.length) {
      process.stdout.write(`${warnings.join("\n")}\n`);
    }
  });

  return program;
}

if (shouldRunCli(import.meta.url, process.argv[1])) {
  createCli().parseAsync(process.argv).catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
