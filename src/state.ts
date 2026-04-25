import fs from "node:fs/promises";
import path from "node:path";
import { tempWritePath } from "./paths.js";
import { artifactRecordSchema, installStateSchema, type ArtifactRecord, type InstallState } from "./schema.js";

export function createEmptyInstallState(home: string): InstallState {
  return {
    version: 1,
    installedAt: new Date(0).toISOString(),
    home,
    targets: {
      codex: { artifacts: [] },
      claude: { artifacts: [] },
      cursor: { artifacts: [] }
    }
  };
}

export async function loadInstallState(filePath: string, home: string): Promise<InstallState> {
  try {
    const source = await fs.readFile(filePath, "utf8");
    return installStateSchema.parse(JSON.parse(source));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return createEmptyInstallState(home);
    }

    throw error;
  }
}

export async function saveInstallState(filePath: string, state: InstallState): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = tempWritePath(filePath);
  const serialized = `${JSON.stringify(installStateSchema.parse(state), null, 2)}\n`;
  await fs.writeFile(tmpPath, serialized, "utf8");
  await fs.rename(tmpPath, filePath);
}

export function upsertArtifact(state: InstallState, target: keyof InstallState["targets"], artifact: ArtifactRecord): InstallState {
  const parsedArtifact = artifactRecordSchema.parse(artifact);
  const artifacts = state.targets[target].artifacts.filter((entry) => entry.path !== parsedArtifact.path);
  artifacts.push(parsedArtifact);
  state.targets[target].artifacts = artifacts;
  state.installedAt = new Date().toISOString();
  return state;
}

export function removeArtifact(state: InstallState, target: keyof InstallState["targets"], artifactPath: string): InstallState {
  state.targets[target].artifacts = state.targets[target].artifacts.filter((artifact) => artifact.path !== artifactPath);
  state.installedAt = new Date().toISOString();
  return state;
}

export function findArtifact(state: InstallState, artifactPath: string): ArtifactRecord | undefined {
  for (const target of Object.values(state.targets)) {
    const artifact = target.artifacts.find((entry) => entry.path === artifactPath);
    if (artifact) {
      return artifact;
    }
  }

  return undefined;
}
