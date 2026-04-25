import fs from "node:fs/promises";
import path from "node:path";
import { tempWritePath } from "./paths.js";
import { findArtifact, removeArtifact, upsertArtifact } from "./state.js";
import { hashContent, type ArtifactRecord, type InstallState } from "./schema.js";

export type ProjectionMode = ArtifactRecord["projectionMode"];

export type FileOperation =
  | { type: "mkdir"; path: string }
  | { type: "backup"; path: string; backupRoot: string }
  | {
      type: "write";
      path: string;
      content: string;
      kind: string;
      target: keyof InstallState["targets"];
      sourceContent?: string;
      conflictMode?: "error" | "overwrite";
      projectionMode?: ProjectionMode;
    }
  | {
      type: "symlink";
      path: string;
      targetPath: string;
      kind: string;
      target: keyof InstallState["targets"];
      sourceContent?: string;
      fallback?: "copyDir";
    }
  | {
      type: "copyDir";
      path: string;
      sourcePath: string;
      kind: string;
      target: keyof InstallState["targets"];
      sourceContent?: string;
    }
  | {
      type: "removeManaged";
      path: string;
      target: keyof InstallState["targets"];
    };

export interface ApplyPlanOptions {
  state: InstallState;
  now?: Date;
  onSymlinkError?: (error: unknown) => void;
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

async function readCurrentHash(targetPath: string): Promise<string> {
  const stat = await fs.lstat(targetPath);
  if (stat.isDirectory() && !stat.isSymbolicLink()) {
    return hashContent(`dir:${targetPath}`);
  }
  if (stat.isSymbolicLink()) {
    return hashContent(`symlink:${await fs.readlink(targetPath)}`);
  }
  return hashContent(await fs.readFile(targetPath, "utf8"));
}

async function copyDirRecursive(sourcePath: string, targetPath: string): Promise<void> {
  await fs.mkdir(targetPath, { recursive: true });
  const entries = await fs.readdir(sourcePath, { withFileTypes: true });

  for (const entry of entries) {
    const from = path.join(sourcePath, entry.name);
    const to = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      await copyDirRecursive(from, to);
    } else if (entry.isSymbolicLink()) {
      const linkTarget = await fs.readlink(from);
      await fs.symlink(linkTarget, to);
    } else {
      await fs.copyFile(from, to);
    }
  }
}

async function backupIfNeeded(targetPath: string, backupRoot: string, timestamp: string): Promise<string | null> {
  if (!(await pathExists(targetPath))) {
    return null;
  }

  const relative = targetPath.replace(/^\/+/, "");
  const backupPath = path.join(backupRoot, timestamp, relative);
  await fs.mkdir(path.dirname(backupPath), { recursive: true });
  await fs.copyFile(targetPath, backupPath);
  return backupPath;
}

async function atomicWrite(filePath: string, content: string): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = tempWritePath(filePath);
  await fs.writeFile(tmpPath, content, "utf8");
  await fs.rename(tmpPath, filePath);
}

function buildArtifact(
  operation: Extract<FileOperation, { type: "write" | "copyDir" | "symlink" }>,
  writtenContentHash: string,
  backupPath: string | null,
  projectionMode: ProjectionMode
): ArtifactRecord {
  return {
    path: operation.path,
    kind: operation.kind,
    managedBy: "agentz",
    sourceHash: hashContent(operation.sourceContent ?? operation.path),
    lastWrittenHash: writtenContentHash,
    backupPath,
    projectionMode
  };
}

export async function applyPlan(operations: FileOperation[], options: ApplyPlanOptions): Promise<InstallState> {
  const state = options.state;
  const timestamp = (options.now ?? new Date()).toISOString().replace(/[:.]/g, "-");

  for (const operation of operations) {
    if (operation.type === "mkdir") {
      await fs.mkdir(operation.path, { recursive: true });
      continue;
    }

    if (operation.type === "backup") {
      await backupIfNeeded(operation.path, operation.backupRoot, timestamp);
      continue;
    }

    if (operation.type === "removeManaged") {
      const artifact = findArtifact(state, operation.path);
      if (artifact?.managedBy === "agentz" && (await pathExists(operation.path))) {
        const stat = await fs.lstat(operation.path);
        if (stat.isDirectory() && !stat.isSymbolicLink()) {
          await fs.rm(operation.path, { recursive: true, force: true });
        } else {
          await fs.unlink(operation.path);
        }
        removeArtifact(state, operation.target, operation.path);
      }
      continue;
    }

    if (operation.type === "write") {
      const exists = await pathExists(operation.path);
      const previousArtifact = findArtifact(state, operation.path);

      if (exists) {
        const currentContent = await fs.readFile(operation.path, "utf8");
        if (
          previousArtifact?.managedBy !== "agentz" &&
          currentContent !== operation.content &&
          (operation.conflictMode ?? "error") !== "overwrite"
        ) {
          throw new Error(`Refusing to overwrite unmanaged file: ${operation.path}`);
        }
      }

      const backupPath =
        exists && (previousArtifact?.managedBy === "agentz" || (operation.conflictMode ?? "error") === "overwrite")
          ? await backupIfNeeded(operation.path, path.join(state.home, ".agentz", "state", "backups"), timestamp)
          : null;

      await atomicWrite(operation.path, operation.content);
      upsertArtifact(
        state,
        operation.target,
        buildArtifact(
          operation,
          hashContent(operation.content),
          backupPath,
          operation.projectionMode ?? "write"
        )
      );
      continue;
    }

    if (operation.type === "copyDir") {
      const exists = await pathExists(operation.path);
      const previousArtifact = findArtifact(state, operation.path);
      if (exists && previousArtifact?.managedBy !== "agentz") {
        throw new Error(`Refusing to overwrite unmanaged path: ${operation.path}`);
      }
      const backupPath = await backupIfNeeded(
        operation.path,
        path.join(state.home, ".agentz", "state", "backups"),
        timestamp
      );
      if (exists) {
        await fs.rm(operation.path, { recursive: true, force: true });
      }
      await copyDirRecursive(operation.sourcePath, operation.path);
      upsertArtifact(
        state,
        operation.target,
        buildArtifact(operation, hashContent(`dir:${operation.sourcePath}`), backupPath, "copy")
      );
      continue;
    }

    if (operation.type === "symlink") {
      try {
        const exists = await pathExists(operation.path);
        const previousArtifact = findArtifact(state, operation.path);
        if (exists && previousArtifact?.managedBy !== "agentz") {
          throw new Error(`Refusing to overwrite unmanaged path: ${operation.path}`);
        }
        await fs.mkdir(path.dirname(operation.path), { recursive: true });
        if (exists) {
          await fs.rm(operation.path, { recursive: true, force: true });
        }
        await fs.symlink(operation.targetPath, operation.path, "dir");
        upsertArtifact(
          state,
          operation.target,
          buildArtifact(
            operation,
            exists ? await readCurrentHash(operation.path) : hashContent(`symlink:${operation.targetPath}`),
            null,
            "symlink"
          )
        );
      } catch (error) {
        options.onSymlinkError?.(error);
        if (operation.fallback !== "copyDir") {
          throw error;
        }

        await applyPlan(
          [
            {
              type: "copyDir",
              path: operation.path,
              sourcePath: operation.targetPath,
              kind: operation.kind,
              target: operation.target,
              sourceContent: operation.sourceContent
            }
          ],
          options
        );
      }
    }
  }

  return state;
}

export function planSkillProjection(
  pathToCreate: string,
  targetPath: string,
  target: keyof InstallState["targets"]
): FileOperation {
  return {
    type: "symlink",
    path: pathToCreate,
    targetPath,
    kind: "skills-projection",
    target,
    sourceContent: targetPath,
    fallback: "copyDir"
  };
}
