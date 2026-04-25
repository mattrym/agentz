import { loadConfig } from "./config.js";
import { planClaudeInstall } from "./adapters/claude.js";
import { planCodexInstall } from "./adapters/codex.js";
import { planCursorInstall } from "./adapters/cursor.js";

type ExplainTarget = "codex" | "claude" | "cursor" | "manifest" | "profiles";

export async function explainTarget(target: ExplainTarget, homeOverride?: string): Promise<string> {
  const config = await loadConfig(homeOverride);
  if (target === "manifest") {
    return `manifest: ${config.manifest.skillsDir}\ndefault-profile: ${config.manifest.profiles.default}\n`;
  }
  if (target === "profiles") {
    return `${Object.keys(config.profiles).sort().join("\n")}\n`;
  }

  const plan =
    target === "codex"
      ? await planCodexInstall(config)
      : target === "claude"
        ? await planClaudeInstall(config)
        : await planCursorInstall(config);
  return `${plan.explain.join("\n")}\n`;
}
