import { describe, expect, test } from "vitest";
import { mergeManagedJson, removeManagedJson } from "../src/merge/json.js";

describe("merge json", () => {
  test("preserves unknown keys while replacing owned keys", () => {
    const base = {
      untouched: true,
      config: { user: "keep", approval_policy: "never" }
    };
    const managed = {
      config: { approval_policy: "on-request", sandbox_mode: "workspace-write" }
    };

    const merged = mergeManagedJson(base, managed, [
      ["config", "approval_policy"],
      ["config", "sandbox_mode"]
    ]);

    expect(merged).toEqual({
      untouched: true,
      config: {
        user: "keep",
        approval_policy: "on-request",
        sandbox_mode: "workspace-write"
      }
    });
  });

  test("deletes only owned keys during uninstall", () => {
    const base = {
      untouched: true,
      config: { user: "keep", approval_policy: "on-request", sandbox_mode: "workspace-write" }
    };

    const merged = removeManagedJson(base, [
      ["config", "approval_policy"],
      ["config", "sandbox_mode"]
    ]);

    expect(merged).toEqual({
      untouched: true,
      config: { user: "keep" }
    });
  });
});
