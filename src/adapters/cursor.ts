import fs from "node:fs/promises";
import path from "node:path";
import { applyPlan, type FileOperation } from "../fs-plan.js";
import { mergeManagedJson, removeManagedJson } from "../merge/json.js";
import type { InstallState } from "../schema.js";
import type { LoadedConfig } from "../config.js";

async function readJson(filePath: string): Promise<Record<string, unknown>> {
  try {
    const source = await fs.readFile(filePath, "utf8");
    return source.trim() ? (JSON.parse(source) as Record<string, unknown>) : {};
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return {};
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

export interface CursorCapability {
  cliVersion: string | null;
  cliConfigPath: string;
  mcpPath: string;
  skills: "supported" | "advisory-only";
  skillsPath?: string;
}

export async function probeCursorCapability(config: LoadedConfig): Promise<CursorCapability> {
  const capabilityPath = path.join(config.paths.cursorHome, "capabilities.json");
  const capabilityFile = await readJson(capabilityPath);
  const version = typeof capabilityFile.cliVersion === "string" ? capabilityFile.cliVersion : null;
  const supportsSkills = capabilityFile.supportsSkillProjection === true;
  const skillsPath = typeof capabilityFile.skillsPath === "string" ? capabilityFile.skillsPath : undefined;

  return {
    cliVersion: version,
    cliConfigPath: path.join(config.paths.cursorHome, "cli-config.json"),
    mcpPath: path.join(config.paths.cursorHome, "mcp.json"),
    skills: supportsSkills && skillsPath ? "supported" : "advisory-only",
    skillsPath
  };
}

export async function planCursorInstall(config: LoadedConfig) {
  const capability = await probeCursorCapability(config);
  const cliConfig = await readJson(capability.cliConfigPath);
  const mcpConfig = await readJson(capability.mcpPath);
  const profile = config.defaultProfile.adapters.cursor;
  const operations: FileOperation[] = [{ type: "mkdir", path: config.paths.cursorHome }];

  const mergedCli = mergeManagedJson(
    cliConfig as never,
    {
      permissions: profile?.permissions ?? { allow: ["Read(**)"], ask: ["Shell(git)"], deny: ["Read(.env*)"] }
    } as never,
    [["permissions"]]
  );
  const mergedMcp = mergeManagedJson(mcpConfig as never, { servers: config.mcp.servers } as never, [["servers"]]);

  operations.push(
    {
      type: "write",
      path: capability.cliConfigPath,
      content: `${JSON.stringify(mergedCli, null, 2)}\n`,
      kind: "cursor-cli-config",
      target: "cursor",
      projectionMode: "write",
      conflictMode: "overwrite"
    },
    {
      type: "write",
      path: capability.mcpPath,
      content: `${JSON.stringify(mergedMcp, null, 2)}\n`,
      kind: "cursor-mcp",
      target: "cursor",
      projectionMode: "write",
      conflictMode: "overwrite"
    }
  );

  const warnings = capability.skills === "advisory-only" ? ["Cursor skills: advisory-only"] : [];
  if (capability.skills === "supported" && capability.skillsPath) {
    operations.push({ type: "mkdir", path: capability.skillsPath });
    for (const skill of config.skills) {
      const targetPath = path.join(capability.skillsPath, skill.name);
      if (await pathExists(targetPath)) {
        warnings.push(`Cursor skill conflict: keeping existing unmanaged skill at ${targetPath}`);
        continue;
      }
      operations.push({
        type: "symlink",
        path: targetPath,
        targetPath: skill.path,
        kind: "cursor-skill",
        target: "cursor",
        sourceContent: skill.path,
        fallback: "copyDir"
      });
    }
  }

  return {
    operations,
    warnings,
    explain: [
      `Cursor CLI permissions are merged into ${capability.cliConfigPath}`,
      capability.skills === "advisory-only"
        ? "Cursor skills remain advisory-only because no supported projection path was detected."
        : `Cursor skills are projected into ${capability.skillsPath}`
    ],
    advisory: {
      capability,
      editor: profile?.advisoryEditor ?? null
    }
  };
}

export async function planCursorUninstall(config: LoadedConfig) {
  const capability = await probeCursorCapability(config);
  const cliConfig = await readJson(capability.cliConfigPath);
  const mcpConfig = await readJson(capability.mcpPath);
  const operations: FileOperation[] = [
    {
      type: "write",
      path: capability.cliConfigPath,
      content: `${JSON.stringify(removeManagedJson(cliConfig as never, [["permissions"]]), null, 2)}\n`,
      kind: "cursor-cli-config",
      target: "cursor",
      projectionMode: "write",
      conflictMode: "overwrite"
    },
    {
      type: "write",
      path: capability.mcpPath,
      content: `${JSON.stringify(removeManagedJson(mcpConfig as never, [["servers"]]), null, 2)}\n`,
      kind: "cursor-mcp",
      target: "cursor",
      projectionMode: "write",
      conflictMode: "overwrite"
    }
  ];
  if (capability.skillsPath) {
    for (const skill of config.skills) {
      operations.push({
        type: "removeManaged",
        path: path.join(capability.skillsPath, skill.name),
        target: "cursor"
      });
    }
  }

  return {
    operations,
    warnings: [],
    explain: [`Cursor-managed configuration is removed from ${config.paths.cursorHome}`]
  };
}

export async function installCursor(config: LoadedConfig, state: InstallState): Promise<InstallState> {
  const plan = await planCursorInstall(config);
  state.targets.cursor.advisory = plan.advisory;
  return applyPlan(plan.operations, { state });
}
