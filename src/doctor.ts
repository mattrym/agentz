import fs from "node:fs/promises";
import { loadInstallState } from "./state.js";
import { hashContent } from "./schema.js";
import { loadConfig } from "./config.js";

export interface DoctorResult {
  ok: boolean;
  problems: string[];
  warnings: string[];
}

export async function runDoctor(homeOverride?: string): Promise<DoctorResult> {
  const config = await loadConfig(homeOverride);
  const state = await loadInstallState(`${config.paths.stateHome}/install.json`, config.paths.home);
  const problems: string[] = [];
  const warnings: string[] = [];

  for (const [targetName, target] of Object.entries(state.targets)) {
    for (const artifact of target.artifacts) {
      try {
        const stat = await fs.lstat(artifact.path);
        if (stat.isSymbolicLink()) {
          try {
            await fs.stat(artifact.path);
          } catch {
            problems.push(`Broken symlink: ${artifact.path}`);
          }
          continue;
        }
        if (stat.isFile()) {
          const currentHash = hashContent(await fs.readFile(artifact.path, "utf8"));
          if (currentHash !== artifact.lastWrittenHash) {
            problems.push(`Drift detected: ${artifact.path}`);
          }
        }
      } catch {
        problems.push(`Missing managed artifact: ${artifact.path}`);
      }
    }
    if (targetName === "cursor" && target.advisory?.capability) {
      const capability = target.advisory.capability as { skills?: string };
      if (capability.skills === "advisory-only") {
        warnings.push("Cursor skills: advisory-only");
      }
    }
  }

  return {
    ok: problems.length === 0,
    problems,
    warnings
  };
}
