import { createHash } from "node:crypto";
import path from "node:path";
import YAML from "yaml";
import { z } from "zod";
import { parse as parseToml } from "smol-toml";

export const managedBySchema = z.literal("agentz");
export const portableSandboxSchema = z.enum(["read-only", "workspace_write", "workspace-write"]);
export const portableSupervisionSchema = z.enum(["review_after", "supervised", "locked_down"]);
export const portableReviewStyleSchema = z.enum(["diff_after_changes"]);
export const skillNameSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Skill names must be lowercase kebab-case");
export const profileNameSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/, "Profile names must be lowercase snake_case or kebab-case");

export const envReferenceSchema = z
  .string()
  .regex(/^\$\{?[A-Z0-9_]+\}?$/, "Credentials must be environment variable references");

export const mcpTransportSchema = z.enum(["stdio", "http", "sse"]);
export const toolTargetSchema = z.enum(["codex", "claude", "cursor", "all"]);

export const manifestSchema = z.object({
  version: z.literal(1),
  skillsDir: z.string().min(1),
  policies: z.object({
    alwaysOn: z.string().min(1)
  }),
  profiles: z.object({
    default: z.string().min(1),
    dir: z.string().min(1)
  }),
  mcp: z.object({
    servers: z.string().min(1)
  }),
  hooks: z.object({
    dir: z.string().min(1)
  }),
  extensions: z.object({
    codex: z.string().min(1),
    claude: z.string().min(1),
    cursor: z.string().min(1)
  })
});

const codexAdapterProfileSchema = z.object({
  approval_policy: z.enum(["on-request", "on-failure", "never", "untrusted"]),
  sandbox_mode: z.enum(["read-only", "workspace-write", "danger-full-access"]),
  sandbox_workspace_write: z
    .object({
      network_access: z.boolean().optional()
    })
    .passthrough()
    .optional()
});

const claudeAdapterProfileSchema = z.object({
  permissionMode: z.enum(["default", "acceptEdits", "auto", "bypassPermissions", "dontAsk"]),
  enableAutoMode: z.boolean().default(false)
});

const cursorPermissionTokenSchema = z
  .string()
  .regex(/^(Read|Write|Shell)\([^)]*\)$/, "Cursor permission tokens must use documented token syntax");

const cursorAdapterProfileSchema = z.object({
  permissions: z.object({
    allow: z.array(cursorPermissionTokenSchema).default([]),
    ask: z.array(cursorPermissionTokenSchema).default([]),
    deny: z.array(cursorPermissionTokenSchema).default([])
  }),
  advisoryEditor: z
    .object({
      mode: z.string().min(1),
      auto_run: z.boolean(),
      auto_fix_errors: z.boolean()
    })
    .optional()
});

export const profileSchema = z.object({
  version: z.literal(1),
  name: profileNameSchema,
  intent: z
    .object({
      supervision: portableSupervisionSchema,
      review_style: portableReviewStyleSchema.optional(),
      sandbox: portableSandboxSchema.optional(),
      network: z.enum(["restricted", "enabled"]).optional()
    })
    .strict(),
  adapters: z.object({
    codex: codexAdapterProfileSchema.optional(),
    claude: claudeAdapterProfileSchema.optional(),
    cursor: cursorAdapterProfileSchema.optional()
  })
});

const mcpServerSchema = z
  .object({
    command: z.string().min(1).optional(),
    url: z.string().url().optional(),
    transport: mcpTransportSchema.default("stdio"),
    args: z.array(z.string()).default([]),
    env: z.record(z.string(), envReferenceSchema).default({})
  })
  .superRefine((value, ctx) => {
    if (!value.command && !value.url) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "MCP server requires either command or url",
        path: ["command"]
      });
    }
  });

export const mcpServersSchema = z.object({
  version: z.literal(1),
  servers: z.record(skillNameSchema, mcpServerSchema)
});

export const hookDefinitionSchema = z
  .object({
    command: z.string().min(1),
    enabled: z.boolean().default(false),
    external: z.boolean().default(false),
    events: z.array(z.string().min(1)).default([])
  })
  .strict();

export const hooksSchema = z.object({
  version: z.literal(1),
  hooks: z.record(skillNameSchema, hookDefinitionSchema)
});

export const extensionCodexSchema = z.object({
  version: z.literal(1),
  mcp: z.record(z.string(), z.unknown()).default({}),
  hooks: z.record(z.string(), z.unknown()).default({}),
  rules: z.array(z.string()).default([])
});

export const extensionClaudeSchema = z.object({
  version: z.literal(1),
  settings: z.record(z.string(), z.unknown()).default({}),
  mcp: z.record(z.string(), z.unknown()).default({}),
  hooks: z.record(z.string(), z.unknown()).default({})
});

export const extensionCursorSchema = z.object({
  version: z.literal(1),
  permissions: z
    .object({
      allow: z.array(cursorPermissionTokenSchema).default([]),
      ask: z.array(cursorPermissionTokenSchema).default([]),
      deny: z.array(cursorPermissionTokenSchema).default([])
    })
    .optional(),
  mcp: z.record(z.string(), z.unknown()).default({}),
  hooks: z.record(z.string(), z.unknown()).default({})
});

export const artifactRecordSchema = z.object({
  path: z.string().min(1),
  kind: z.string().min(1),
  managedBy: managedBySchema,
  sourceHash: z.string().min(1),
  lastWrittenHash: z.string().min(1),
  backupPath: z.string().nullable(),
  projectionMode: z.enum(["symlink", "copy", "write", "managed-block", "advisory"])
});

export const targetStateSchema = z.object({
  artifacts: z.array(artifactRecordSchema),
  advisory: z.record(z.string(), z.unknown()).optional()
});

export const installStateSchema = z.object({
  version: z.literal(1),
  installedAt: z.string().datetime(),
  home: z.string().min(1),
  targets: z.object({
    codex: targetStateSchema.default({ artifacts: [] }),
    claude: targetStateSchema.default({ artifacts: [] }),
    cursor: targetStateSchema.default({ artifacts: [] })
  })
});

export type Manifest = z.infer<typeof manifestSchema>;
export type Profile = z.infer<typeof profileSchema>;
export type McpServers = z.infer<typeof mcpServersSchema>;
export type HooksConfig = z.infer<typeof hooksSchema>;
export type InstallState = z.infer<typeof installStateSchema>;
export type ArtifactRecord = z.infer<typeof artifactRecordSchema>;

export function parseYamlDocument<T>(source: string, schema: z.ZodType<T>): T {
  const parsed = YAML.parse(source);
  return schema.parse(parsed);
}

export function parseTomlDocument<T>(source: string, schema: z.ZodType<T>): T {
  const parsed = parseToml(source);
  return schema.parse(parsed);
}

export function safeParseYamlDocument<T>(source: string, schema: z.ZodType<T>) {
  const parsed = YAML.parse(source);
  return schema.safeParse(parsed);
}

export function hashContent(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function relativePath(baseDir: string, targetPath: string): string {
  return path.relative(baseDir, targetPath) || ".";
}
