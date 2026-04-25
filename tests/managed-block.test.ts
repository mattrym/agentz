import { describe, expect, test } from "vitest";
import { removeManagedBlock, upsertManagedBlock } from "../src/managed-block.js";

describe("managed block", () => {
  test("inserts a managed block into empty markdown", () => {
    expect(upsertManagedBlock("", "managed content")).toContain("managed content");
  });

  test("updates an existing managed block", () => {
    const source = "User content\n\n<!-- BEGIN MANAGED BY agentz -->\nold\n<!-- END MANAGED BY agentz -->\n";
    const next = upsertManagedBlock(source, "new");
    expect(next).toContain("\nnew\n");
    expect(next).not.toContain("\nold\n");
  });

  test("detects duplicate markers", () => {
    const source = [
      "<!-- BEGIN MANAGED BY agentz -->",
      "one",
      "<!-- END MANAGED BY agentz -->",
      "<!-- BEGIN MANAGED BY agentz -->",
      "two",
      "<!-- END MANAGED BY agentz -->"
    ].join("\n");

    expect(() => upsertManagedBlock(source, "new")).toThrow(/Duplicate managed block markers/);
  });

  test("removes block while preserving user content", () => {
    const source = "before\n\n<!-- BEGIN MANAGED BY agentz -->\nmanaged\n<!-- END MANAGED BY agentz -->\n\nafter\n";
    expect(removeManagedBlock(source)).toBe("before\n\nafter\n");
  });
});
