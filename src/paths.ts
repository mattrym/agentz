import os from "node:os";
import path from "node:path";

export interface ResolvedPaths {
  home: string;
  agentzHome: string;
  configHome: string;
  configSkillsDir: string;
  stateHome: string;
  backupsHome: string;
  codexHome: string;
  claudeHome: string;
  cursorHome: string;
}

export interface ResolveHomeOptions {
  homeOverride?: string;
  cwd?: string;
  env?: NodeJS.ProcessEnv;
}

export function expandHome(value: string, env: NodeJS.ProcessEnv = process.env): string {
  if (value === "~") {
    return env.HOME ?? os.homedir();
  }

  if (value.startsWith("~/")) {
    return path.join(env.HOME ?? os.homedir(), value.slice(2));
  }

  return value;
}

export function resolveUserHome(options: ResolveHomeOptions = {}): string {
  const env = options.env ?? process.env;
  const envHome = env.AGENTZ_USER_HOME;
  if (envHome) {
    return path.resolve(options.cwd ?? process.cwd(), expandHome(envHome, env));
  }

  return env.HOME ?? os.homedir();
}

export function resolveAgentsHome(options: ResolveHomeOptions = {}): string {
  const env = options.env ?? process.env;
  const configured = options.homeOverride ?? env.AGENTZ_HOME;

  if (configured) {
    return path.resolve(options.cwd ?? process.cwd(), expandHome(configured, env));
  }

  const baseHome = resolveUserHome(options);
  return path.join(baseHome, ".agentz");
}

export function resolvePaths(options: ResolveHomeOptions = {}): ResolvedPaths {
  const agentzHome = resolveAgentsHome(options);
  const home =
    options.homeOverride || (options.env ?? process.env).AGENTZ_HOME
      ? path.dirname(agentzHome)
      : resolveUserHome(options);

  return {
    home,
    agentzHome,
    configHome: path.join(agentzHome, "config"),
    configSkillsDir: path.join(agentzHome, "config", "skills"),
    stateHome: path.join(agentzHome, "state"),
    backupsHome: path.join(agentzHome, "state", "backups"),
    codexHome: path.join(home, ".codex"),
    claudeHome: path.join(home, ".claude"),
    cursorHome: path.join(home, ".cursor")
  };
}

export function tempWritePath(filePath: string): string {
  const dir = path.dirname(filePath);
  const base = path.basename(filePath);
  return path.join(dir, `.${base}.agentz-tmp`);
}
