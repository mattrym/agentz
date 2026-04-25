import fs from "node:fs/promises";
import path from "node:path";
import { resolvePaths, type ResolvedPaths } from "./paths.js";
import {
  extensionClaudeSchema,
  extensionCodexSchema,
  extensionCursorSchema,
  hooksSchema,
  manifestSchema,
  mcpServersSchema,
  parseYamlDocument,
  profileSchema,
  type HooksConfig,
  type Manifest,
  type McpServers,
  type Profile
} from "./schema.js";

export interface CanonicalSkill {
  name: string;
  path: string;
  skillFile: string;
}

export interface LoadedConfig {
  paths: ResolvedPaths;
  manifest: Manifest;
  profiles: Record<string, Profile>;
  defaultProfile: Profile;
  mcp: McpServers;
  hooks: HooksConfig;
  extensions: {
    codex: ReturnType<typeof extensionCodexSchema.parse>;
    claude: ReturnType<typeof extensionClaudeSchema.parse>;
    cursor: ReturnType<typeof extensionCursorSchema.parse>;
  };
  skills: CanonicalSkill[];
}

async function readYamlFile<T>(filePath: string, schema: { parse: (value: unknown) => T }): Promise<T> {
  const source = await fs.readFile(filePath, "utf8");
  return schema.parse(parseYamlDocument(source, schema as never));
}

async function readOptionalYamlFile<T>(
  filePath: string,
  parser: (source: string) => T,
  fallback: T
): Promise<T> {
  try {
    const source = await fs.readFile(filePath, "utf8");
    return parser(source);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return fallback;
    }
    throw error;
  }
}

export async function loadConfig(homeOverride?: string): Promise<LoadedConfig> {
  const paths = resolvePaths({ homeOverride });
  const manifestPath = path.join(paths.configHome, "manifest.yaml");
  const manifestSource = await fs.readFile(manifestPath, "utf8");
  const manifest = parseYamlDocument(manifestSource, manifestSchema);

  const profilesDir = path.join(paths.configHome, manifest.profiles.dir);
  const profileEntries = await fs.readdir(profilesDir, { withFileTypes: true });
  const profiles: Record<string, Profile> = {};

  for (const entry of profileEntries) {
    if (!entry.isFile() || !entry.name.endsWith(".yaml")) {
      continue;
    }
    const source = await fs.readFile(path.join(profilesDir, entry.name), "utf8");
    const profile = parseYamlDocument(source, profileSchema);
    profiles[profile.name] = profile;
  }

  const defaultProfile = profiles[manifest.profiles.default];
  if (!defaultProfile) {
    throw new Error(`Default profile "${manifest.profiles.default}" was not found in ${profilesDir}`);
  }

  const mcp = parseYamlDocument(
    await fs.readFile(path.join(paths.configHome, manifest.mcp.servers), "utf8"),
    mcpServersSchema
  );
  const hooks = parseYamlDocument(
    await fs.readFile(path.join(paths.configHome, manifest.hooks.dir, "index.yaml"), "utf8"),
    hooksSchema
  );

  const codexExtension = await readOptionalYamlFile(
    path.join(paths.configHome, manifest.extensions.codex),
    (source) => parseYamlDocument(source, extensionCodexSchema),
    extensionCodexSchema.parse({ version: 1 })
  );
  const claudeExtension = await readOptionalYamlFile(
    path.join(paths.configHome, manifest.extensions.claude),
    (source) => parseYamlDocument(source, extensionClaudeSchema),
    extensionClaudeSchema.parse({ version: 1 })
  );
  const cursorExtension = await readOptionalYamlFile(
    path.join(paths.configHome, manifest.extensions.cursor),
    (source) => parseYamlDocument(source, extensionCursorSchema),
    extensionCursorSchema.parse({ version: 1 })
  );

  const skillsRoot = path.join(paths.configHome, manifest.skillsDir);
  let skills: CanonicalSkill[] = [];
  try {
    const entries = await fs.readdir(skillsRoot, { withFileTypes: true });
    skills = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => ({
        name: entry.name,
        path: path.join(skillsRoot, entry.name),
        skillFile: path.join(skillsRoot, entry.name, "SKILL.md")
      }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw error;
    }
  }

  return {
    paths,
    manifest,
    profiles,
    defaultProfile,
    mcp,
    hooks,
    extensions: {
      codex: codexExtension,
      claude: claudeExtension,
      cursor: cursorExtension
    },
    skills
  };
}
