import { describe, expect, test } from "vitest";
import { mergeManagedToml, removeManagedToml } from "../src/merge/toml.js";

describe("merge toml", () => {
  test("preserves unknown keys and renders stable output", () => {
    const source = 'user = "keep"\n[config]\nfoo = "bar"\n';
    const merged = mergeManagedToml(
      source,
      {
        approval_policy: "on-request",
        sandbox_mode: "workspace-write"
      },
      [["approval_policy"], ["sandbox_mode"]]
    );

    expect(merged.content).toContain('user = "keep"');
    expect(merged.content).toContain('approval_policy = "on-request"');
    expect(merged.warnings).toEqual([]);
  });

  test("reports comment loss and removes owned keys", () => {
    const source = '# keep comment\napproval_policy = "on-request"\nuser = "keep"\n';
    const merged = removeManagedToml(source, [["approval_policy"]]);

    expect(merged.content).toContain('user = "keep"');
    expect(merged.content).not.toContain("approval_policy");
    expect(merged.warnings[0]).toMatch(/comments are not preserved/);
  });
});
