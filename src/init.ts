import fs from "node:fs/promises";
import path from "node:path";
import { builtInProfiles } from "./profiles.js";
import { resolvePaths } from "./paths.js";

async function writeIfAbsent(filePath: string, content: string): Promise<void> {
  try {
    await fs.access(filePath);
  } catch {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, content, "utf8");
  }
}

function renderYamlList(prefix: string, itemIndent: string, values: string[]): string[] {
  if (values.length === 0) {
    return [`${prefix} []`];
  }
  return [prefix, ...values.map((value) => `${itemIndent}- ${value}`)];
}

export async function initHome(homeOverride?: string): Promise<void> {
  const paths = resolvePaths({ homeOverride });
  await fs.mkdir(paths.configHome, { recursive: true });
  await fs.mkdir(paths.stateHome, { recursive: true });

  await writeIfAbsent(
    path.join(paths.configHome, "manifest.yaml"),
    [
      "version: 1",
      "skillsDir: skills",
      "policies:",
      "  alwaysOn: policies/always-on.md",
      "profiles:",
      "  default: review_after",
      "  dir: profiles",
      "mcp:",
      "  servers: mcp/servers.yaml",
      "hooks:",
      "  dir: hooks",
      "extensions:",
      "  codex: extensions/codex.yaml",
      "  claude: extensions/claude.yaml",
      "  cursor: extensions/cursor.yaml",
      ""
    ].join("\n")
  );
  await writeIfAbsent(
    path.join(paths.configHome, "policies", "always-on.md"),
    [
      "Be explicit about changes. Prefer validation before completion.",
      "",
      "When creating or modifying skills, hooks, MCP servers, profiles, or tool configuration for this machine, treat `~/.agentz/config` as the canonical source of truth.",
      "Do not author those assets directly in `~/.codex`, `~/.claude`, or `~/.cursor` unless explicitly asked to edit a projected artifact.",
      "",
      "After changing canonical configuration, run `agentz validate`, review `agentz diff all`, then apply with `agentz install all`."
    ].join("\n") + "\n"
  );
  await writeIfAbsent(
    path.join(paths.configHome, "mcp", "servers.yaml"),
    ["version: 1", "servers: {}", ""].join("\n")
  );
  await writeIfAbsent(
    path.join(paths.configHome, "hooks", "index.yaml"),
    ["version: 1", "hooks: {}", ""].join("\n")
  );
  await writeIfAbsent(
    path.join(paths.configHome, "extensions", "codex.yaml"),
    ["version: 1", "mcp: {}", "hooks: {}", "rules: []", ""].join("\n")
  );
  await writeIfAbsent(
    path.join(paths.configHome, "extensions", "claude.yaml"),
    ["version: 1", "settings: {}", "mcp: {}", "hooks: {}", ""].join("\n")
  );
  await writeIfAbsent(
    path.join(paths.configHome, "extensions", "cursor.yaml"),
    ["version: 1", "mcp: {}", "hooks: {}", ""].join("\n")
  );

  for (const [name, profile] of Object.entries(builtInProfiles)) {
    await writeIfAbsent(
      path.join(paths.configHome, "profiles", `${name}.yaml`),
      [
        "version: 1",
        `name: ${profile.name}`,
        "intent:",
        `  supervision: ${profile.intent.supervision}`,
        profile.intent.review_style ? `  review_style: ${profile.intent.review_style}` : "",
        profile.intent.sandbox ? `  sandbox: ${profile.intent.sandbox}` : "",
        profile.intent.network ? `  network: ${profile.intent.network}` : "",
        "adapters:",
        `  codex:`,
        `    approval_policy: ${profile.adapters.codex?.approval_policy ?? "on-request"}`,
        `    sandbox_mode: ${profile.adapters.codex?.sandbox_mode ?? "workspace-write"}`,
        profile.adapters.codex?.sandbox_workspace_write
          ? `    sandbox_workspace_write:\n      network_access: ${String(profile.adapters.codex.sandbox_workspace_write.network_access)}`
          : "",
        "  claude:",
        `    permissionMode: ${profile.adapters.claude?.permissionMode ?? "default"}`,
        `    enableAutoMode: ${String(profile.adapters.claude?.enableAutoMode ?? false)}`,
        "  cursor:",
        "    permissions:",
        ...renderYamlList("      allow:", "        ", profile.adapters.cursor?.permissions.allow ?? []),
        ...renderYamlList("      ask:", "        ", profile.adapters.cursor?.permissions.ask ?? []),
        ...renderYamlList("      deny:", "        ", profile.adapters.cursor?.permissions.deny ?? []),
        "    advisoryEditor:",
        `      mode: ${profile.adapters.cursor?.advisoryEditor?.mode ?? "agent"}`,
        `      auto_run: ${String(profile.adapters.cursor?.advisoryEditor?.auto_run ?? false)}`,
        `      auto_fix_errors: ${String(profile.adapters.cursor?.advisoryEditor?.auto_fix_errors ?? false)}`,
        ""
      ]
        .filter(Boolean)
        .join("\n")
    );
  }

  const sampleSkillDir = path.join(paths.configHome, "skills", "review-check");
  await fs.mkdir(sampleSkillDir, { recursive: true });
  await writeIfAbsent(
    path.join(sampleSkillDir, "SKILL.md"),
    ["---", "name: review-check", "description: Sample skill", "---", "", "Always review changes before release.", ""].join("\n")
  );
}
