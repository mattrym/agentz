import { planClaudeInstall, planClaudeUninstall } from "./adapters/claude.js";
import { planCodexInstall, planCodexUninstall } from "./adapters/codex.js";
import { planCursorInstall, planCursorUninstall } from "./adapters/cursor.js";
import { loadConfig } from "./config.js";

type Target = "codex" | "claude" | "cursor" | "all";
type Mode = "install" | "uninstall";

export async function renderDiff(target: Target, mode: Mode, homeOverride?: string): Promise<string> {
  const config = await loadConfig(homeOverride);
  const targets = target === "all" ? (["codex", "claude", "cursor"] as const) : [target];
  const blocks: string[] = [];

  for (const currentTarget of targets) {
    const plan =
      mode === "install"
        ? currentTarget === "codex"
          ? await planCodexInstall(config)
          : currentTarget === "claude"
            ? await planClaudeInstall(config)
            : await planCursorInstall(config)
        : currentTarget === "codex"
          ? await planCodexUninstall(config)
          : currentTarget === "claude"
            ? await planClaudeUninstall(config)
            : await planCursorUninstall(config);

    blocks.push(
      [
        `[${currentTarget}]`,
        ...plan.operations.map((operation) => `${operation.type} ${operation.path}`),
        ...plan.warnings.map((warning) => `warning ${warning}`)
      ].join("\n")
    );
  }

  return `${blocks.join("\n\n")}\n`;
}
