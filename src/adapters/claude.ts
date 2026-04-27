import fs from "node:fs/promises";
import path from "node:path";
import { applyPlan, type FileOperation } from "../fs-plan.js";
import { upsertManagedBlock, removeManagedBlock } from "../managed-block.js";
import { mergeManagedJson, removeManagedJson } from "../merge/json.js";
import type { InstallState } from "../schema.js";
import type { LoadedConfig } from "../config.js";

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

async function readJson(filePath: string): Promise<Record<string, unknown>> {
  const source = await readText(filePath);
  return source.trim() ? (JSON.parse(source) as Record<string, unknown>) : {};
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

export async function planClaudeInstall(config: LoadedConfig) {
  const settingsPath = path.join(config.paths.claudeHome, "settings.json");
  const claudePath = path.join(config.paths.claudeHome, "CLAUDE.md");
  const settings = await readJson(settingsPath);
  const existingClaude = await readText(claudePath);
  const profile = config.defaultProfile.adapters.claude;
  const permissionMode =
    profile?.permissionMode === "bypassPermissions" ? "acceptEdits" : profile?.permissionMode ?? "acceptEdits";

  const mergedSettings = mergeManagedJson(
    settings as never,
    {
      mcpServers: config.mcp.servers,
      hooks: config.extensions.claude.hooks,
      permissionMode,
      enableAutoMode: permissionMode === "auto" && profile?.enableAutoMode === true
    } as never,
    [["mcpServers"], ["hooks"], ["permissionMode"], ["enableAutoMode"]]
  );

  const policy = [
    "This file contains guidance projected by agentz.",
    "It is guidance only and does not enforce permissions.",
    "",
    "Always-on policy:",
    await readText(path.join(config.paths.configHome, config.manifest.policies.alwaysOn))
  ].join("\n");

  const skillsPath = path.join(config.paths.claudeHome, "skills");
  const operations: FileOperation[] = [{ type: "mkdir", path: skillsPath }];
  const warnings: string[] = [];
  for (const skill of config.skills) {
    const targetPath = path.join(skillsPath, skill.name);
    if (await pathExists(targetPath)) {
      warnings.push(`Claude skill conflict: keeping existing unmanaged skill at ${targetPath}`);
      continue;
    }
    operations.push({
      type: "symlink",
      path: targetPath,
      targetPath: skill.path,
      kind: "claude-skill",
      target: "claude",
      sourceContent: skill.path,
      fallback: "copyDir"
    });
  }
  operations.push(
    {
      type: "write",
      path: settingsPath,
      content: `${JSON.stringify(mergedSettings, null, 2)}\n`,
      kind: "claude-settings",
      target: "claude",
      projectionMode: "write",
      conflictMode: "overwrite"
    },
    {
      type: "write",
      path: claudePath,
      content: upsertManagedBlock(existingClaude, policy),
      kind: "claude-policy",
      target: "claude",
      projectionMode: "managed-block",
      conflictMode: "overwrite"
    }
  );

  return {
    operations,
    warnings,
    explain: [`Claude skills are projected into ${skillsPath}`]
  };
}

export async function planClaudeUninstall(config: LoadedConfig) {
  const settingsPath = path.join(config.paths.claudeHome, "settings.json");
  const claudePath = path.join(config.paths.claudeHome, "CLAUDE.md");
  const settings = await readJson(settingsPath);
  const existingClaude = await readText(claudePath);
  const cleanedSettings = removeManagedJson(settings as never, [["mcpServers"], ["hooks"], ["permissionMode"], ["enableAutoMode"]]);

  const operations: FileOperation[] = config.skills.map((skill) => ({
    type: "removeManaged",
    path: path.join(config.paths.claudeHome, "skills", skill.name),
    target: "claude"
  }));
  operations.push(
    {
      type: "write",
      path: settingsPath,
      content: `${JSON.stringify(cleanedSettings, null, 2)}\n`,
      kind: "claude-settings",
      target: "claude",
      projectionMode: "write",
      conflictMode: "overwrite"
    },
    {
      type: "write",
      path: claudePath,
      content: removeManagedBlock(existingClaude),
      kind: "claude-policy",
      target: "claude",
      projectionMode: "managed-block",
      conflictMode: "overwrite"
    }
  );

  return {
    operations,
    warnings: [],
    explain: [`Claude-managed settings are removed from ${settingsPath}`]
  };
}

export async function installClaude(config: LoadedConfig, state: InstallState): Promise<InstallState> {
  const plan = await planClaudeInstall(config);
  return applyPlan(plan.operations, { state });
}
