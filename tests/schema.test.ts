import fs from "node:fs/promises";
import path from "node:path";
import { describe, expect, test } from "vitest";
import {
  hooksSchema,
  manifestSchema,
  mcpServersSchema,
  parseYamlDocument,
  profileSchema,
  safeParseYamlDocument
} from "../src/schema.js";

const fixturesRoot = path.resolve("tests/fixtures");

describe("schema fixtures", () => {
  test("valid config fixtures parse", async () => {
    const manifest = await fs.readFile(path.join(fixturesRoot, "shared-valid/manifest.yaml"), "utf8");
    const profile = await fs.readFile(
      path.join(fixturesRoot, "shared-valid/profiles/review-after.yaml"),
      "utf8"
    );
    const mcp = await fs.readFile(path.join(fixturesRoot, "shared-valid/mcp/servers.yaml"), "utf8");
    const hooks = await fs.readFile(path.join(fixturesRoot, "shared-valid/hooks/index.yaml"), "utf8");

    expect(parseYamlDocument(manifest, manifestSchema)).toMatchObject({
      version: 1,
      skillsDir: "skills"
    });
    expect(parseYamlDocument(profile, profileSchema)).toMatchObject({
      name: "review-after"
    });
    expect(parseYamlDocument(mcp, mcpServersSchema).servers["local-tools"]?.env.API_TOKEN).toBe(
      "${API_TOKEN}"
    );
    expect(parseYamlDocument(hooks, hooksSchema).hooks.preflight.command).toBe("hooks/preflight.sh");
  });

  test("invalid profile fixture reports object path", async () => {
    const invalidProfile = await fs.readFile(
      path.join(fixturesRoot, "shared-invalid/profile-invalid-name.yaml"),
      "utf8"
    );
    const result = safeParseYamlDocument(invalidProfile, profileSchema);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path.join(".")).toBe("name");
    }
  });

  test("invalid mcp credentials fail with actionable path", async () => {
    const invalidMcp = await fs.readFile(
      path.join(fixturesRoot, "shared-invalid/mcp-invalid-secret.yaml"),
      "utf8"
    );
    const result = safeParseYamlDocument(invalidMcp, mcpServersSchema);

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path.join(".")).toBe("servers.local-tools.env.API_TOKEN");
    }
  });
});
