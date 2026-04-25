import fs from "node:fs/promises";
import path from "node:path";
import { skillNameSchema } from "./schema.js";
import { loadConfig } from "./config.js";

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export async function validateSharedConfig(homeOverride?: string): Promise<ValidationResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  try {
    const config = await loadConfig(homeOverride);
    const seen = new Map<string, string>();

    for (const skill of config.skills) {
      const parsed = skillNameSchema.safeParse(skill.name);
      if (!parsed.success) {
        errors.push(`Invalid skill name "${skill.name}": ${parsed.error.issues[0]?.message}`);
      }
      const normalized = skill.name.toLowerCase();
      const previous = seen.get(normalized);
      if (previous) {
        errors.push(`Duplicate canonical skill names detected: ${previous} and ${skill.name}`);
      }
      seen.set(normalized, skill.path);
      try {
        await fs.access(skill.skillFile);
      } catch {
        errors.push(`Canonical skill directory is missing SKILL.md: ${skill.path}`);
      }
    }

    if (!config.profiles[config.manifest.profiles.default]) {
      errors.push(`Missing default profile reference: ${config.manifest.profiles.default}`);
    }

    for (const [name, hook] of Object.entries(config.hooks.hooks)) {
      if (!hook.enabled) {
        continue;
      }
      const hookPath = path.join(config.paths.configHome, hook.command);
      if (!hook.external) {
        try {
          await fs.access(hookPath);
        } catch {
          errors.push(`Invalid hook path for ${name}: ${hook.command}`);
        }
      }
    }

    for (const [name, server] of Object.entries(config.mcp.servers)) {
      if (!server.command && !server.url) {
        errors.push(`Malformed MCP entry for ${name}: command or url is required`);
      }
    }
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings
  };
}

export async function assertValidSharedConfig(homeOverride?: string): Promise<void> {
  const result = await validateSharedConfig(homeOverride);
  if (!result.ok) {
    throw new Error(result.errors.join("\n"));
  }
}
