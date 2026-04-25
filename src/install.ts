import path from "node:path";
import { installClaude, planClaudeInstall, planClaudeUninstall } from "./adapters/claude.js";
import { installCodex, planCodexInstall, planCodexUninstall } from "./adapters/codex.js";
import { installCursor, planCursorInstall, planCursorUninstall } from "./adapters/cursor.js";
import { applyPlan } from "./fs-plan.js";
import { loadInstallState, saveInstallState } from "./state.js";
import { assertValidSharedConfig } from "./validate.js";
import { loadConfig } from "./config.js";

type Target = "codex" | "claude" | "cursor" | "all";

export async function installTargets(target: Target, homeOverride?: string): Promise<string[]> {
  await assertValidSharedConfig(homeOverride);
  const config = await loadConfig(homeOverride);
  const statePath = path.join(config.paths.stateHome, "install.json");
  const state = await loadInstallState(statePath, config.paths.home);
  const warnings: string[] = [];

  if (target === "all" || target === "codex") {
    warnings.push(...(await planCodexInstall(config)).warnings);
    await installCodex(config, state);
  }
  if (target === "all" || target === "claude") {
    warnings.push(...(await planClaudeInstall(config)).warnings);
    await installClaude(config, state);
  }
  if (target === "all" || target === "cursor") {
    const cursorPlan = await planCursorInstall(config);
    warnings.push(...cursorPlan.warnings);
    state.targets.cursor.advisory = cursorPlan.advisory;
    await applyPlan(cursorPlan.operations, { state });
  }

  await saveInstallState(statePath, state);
  return warnings;
}

export async function uninstallTargets(target: Target, homeOverride?: string): Promise<string[]> {
  const config = await loadConfig(homeOverride);
  const statePath = path.join(config.paths.stateHome, "install.json");
  const state = await loadInstallState(statePath, config.paths.home);
  const warnings: string[] = [];

  if (target === "all" || target === "codex") {
    const plan = await planCodexUninstall(config);
    warnings.push(...plan.warnings);
    await applyPlan(plan.operations, { state });
  }
  if (target === "all" || target === "claude") {
    const plan = await planClaudeUninstall(config);
    warnings.push(...plan.warnings);
    await applyPlan(plan.operations, { state });
  }
  if (target === "all" || target === "cursor") {
    const plan = await planCursorUninstall(config);
    warnings.push(...plan.warnings);
    await applyPlan(plan.operations, { state });
  }

  await saveInstallState(statePath, state);
  return warnings;
}
