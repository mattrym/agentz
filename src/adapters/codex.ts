import fs from "node:fs/promises";
import path from "node:path";
import { applyPlan, type FileOperation } from "../fs-plan.js";
import { upsertManagedBlock, removeManagedBlock } from "../managed-block.js";
import { mergeManagedToml, removeManagedToml } from "../merge/toml.js";
import type { JsonValue } from "../merge/json.js";
import type { InstallState } from "../schema.js";
import type { LoadedConfig } from "../config.js";

export interface AdapterPlan {
  operations: FileOperation[];
  warnings: string[];
  explain: string[];
  advisory?: Record<string, unknown>;
}

async function readText(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }
    throw error;
  }
}

async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await fs.lstat(targetPath);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

export async function planCodexInstall(config: LoadedConfig): Promise<AdapterPlan> {
  const profile = config.defaultProfile.adapters.codex;
  const configPath = path.join(config.paths.codexHome, "config.toml");
  const agentsPath = path.join(config.paths.codexHome, "AGENTS.md");
  const rulesPath = path.join(config.paths.codexHome, "rules", "agentz.rules");
  const skillsPath = path.join(config.paths.codexHome, "skills");
  const existingConfig = await readText(configPath);
  const existingAgents = await readText(agentsPath);
  const warnings: string[] = [];

  const mergeResult = mergeManagedToml(
    existingConfig,
    {
      approval_policy: profile?.approval_policy ?? "on-request",
      sandbox_mode: profile?.sandbox_mode ?? "workspace-write",
      sandbox_workspace_write: (profile?.sandbox_workspace_write ?? { network_access: false }) as JsonValue,
      mcp_servers: config.mcp.servers as JsonValue,
      hooks: config.extensions.codex.hooks as JsonValue
    } satisfies Record<string, JsonValue>,
    [
      ["approval_policy"],
      ["sandbox_mode"],
      ["sandbox_workspace_write"],
      ["mcp_servers"],
      ["hooks"]
    ]
  );

  const codexPolicy = [
    "This file contains guidance projected by agentz.",
    "Keep security-critical permissions in config.toml; this markdown is guidance, not enforcement.",
    "",
    "Always-on policy:",
    await readText(path.join(config.paths.configHome, config.manifest.policies.alwaysOn))
  ].join("\n");

  const operations: FileOperation[] = [
      { type: "mkdir", path: config.paths.codexHome },
      { type: "mkdir", path: skillsPath },
      {
        type: "write",
        path: configPath,
        content: mergeResult.content,
        kind: "codex-config",
        target: "codex",
        projectionMode: "write",
        conflictMode: "overwrite"
      },
      {
        type: "write",
        path: agentsPath,
        content: upsertManagedBlock(existingAgents, codexPolicy),
        kind: "codex-policy",
        target: "codex",
        projectionMode: "managed-block",
        conflictMode: "overwrite"
      },
      {
        type: "write",
        path: rulesPath,
        content: `${config.extensions.codex.rules.join("\n")}\n`,
        kind: "codex-rules",
        target: "codex",
        projectionMode: "write"
      }
    ];

  for (const skill of config.skills) {
    const targetPath = path.join(skillsPath, skill.name);
    if (await pathExists(targetPath)) {
      warnings.push(`Codex skill conflict: keeping existing unmanaged skill at ${targetPath}`);
      continue;
    }
    operations.push({
      type: "symlink",
      path: targetPath,
      targetPath: skill.path,
      kind: "codex-skill",
      target: "codex",
      sourceContent: skill.path,
      fallback: "copyDir"
    });
  }

  return {
    operations,
    warnings: [...mergeResult.warnings, ...warnings],
    explain: [
      `Skills are projected through ${skillsPath}`,
      `Codex config is merged into ${configPath}`,
      `Codex rules are rendered into ${rulesPath}`
    ]
  };
}

export async function planCodexUninstall(config: LoadedConfig): Promise<AdapterPlan> {
  const configPath = path.join(config.paths.codexHome, "config.toml");
  const agentsPath = path.join(config.paths.codexHome, "AGENTS.md");
  const existingConfig = await readText(configPath);
  const existingAgents = await readText(agentsPath);
  const strippedToml = removeManagedToml(existingConfig, [
    ["approval_policy"],
    ["sandbox_mode"],
    ["sandbox_workspace_write"],
    ["mcp_servers"],
    ["hooks"]
  ]);

  const result: AdapterPlan = {
    operations: [
      {
        type: "write",
        path: configPath,
        content: strippedToml.content,
        kind: "codex-config",
        target: "codex",
        projectionMode: "write",
        conflictMode: "overwrite"
      },
      {
        type: "write",
        path: agentsPath,
        content: removeManagedBlock(existingAgents),
        kind: "codex-policy",
        target: "codex",
        projectionMode: "managed-block",
        conflictMode: "overwrite"
      },
      {
        type: "removeManaged",
        path: path.join(config.paths.codexHome, "rules", "agentz.rules"),
        target: "codex"
      },
    ],
    warnings: strippedToml.warnings,
    explain: [`Codex-managed config is removed from ${configPath}`]
  };

  for (const skill of config.skills) {
    result.operations.push({
      type: "removeManaged",
      path: path.join(config.paths.codexHome, "skills", skill.name),
      target: "codex"
    });
  }

  return result;
}

export async function installCodex(config: LoadedConfig, state: InstallState): Promise<InstallState> {
  const plan = await planCodexInstall(config);
  return applyPlan(plan.operations, { state });
}
