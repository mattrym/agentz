import type { Profile } from "./schema.js";

export const builtInProfiles: Record<string, Profile> = {
  review_after: {
    version: 1,
    name: "review_after",
    intent: {
      supervision: "review_after",
      review_style: "diff_after_changes",
      sandbox: "workspace_write",
      network: "restricted"
    },
    adapters: {
      codex: {
        approval_policy: "on-request",
        sandbox_mode: "workspace-write",
        sandbox_workspace_write: {
          network_access: false
        }
      },
      claude: {
        permissionMode: "acceptEdits",
        enableAutoMode: false
      },
      cursor: {
        permissions: {
          allow: ["Read(**)"],
          ask: ["Shell(git)", "Shell(npm)", "Write(**)"],
          deny: ["Read(.env*)", "Shell(rm)"]
        },
        advisoryEditor: {
          mode: "agent",
          auto_run: true,
          auto_fix_errors: true
        }
      }
    }
  },
  supervised: {
    version: 1,
    name: "supervised",
    intent: {
      supervision: "supervised",
      sandbox: "workspace_write",
      network: "restricted"
    },
    adapters: {
      codex: {
        approval_policy: "untrusted",
        sandbox_mode: "workspace-write",
        sandbox_workspace_write: {
          network_access: false
        }
      },
      claude: {
        permissionMode: "default",
        enableAutoMode: false
      },
      cursor: {
        permissions: {
          allow: ["Read(**)"],
          ask: ["Shell(git)", "Shell(npm)", "Write(**)"],
          deny: ["Read(.env*)"]
        },
        advisoryEditor: {
          mode: "agent",
          auto_run: false,
          auto_fix_errors: false
        }
      }
    }
  },
  locked_down: {
    version: 1,
    name: "locked_down",
    intent: {
      supervision: "locked_down",
      sandbox: "read-only",
      network: "restricted"
    },
    adapters: {
      codex: {
        approval_policy: "untrusted",
        sandbox_mode: "read-only"
      },
      claude: {
        permissionMode: "default",
        enableAutoMode: false
      },
      cursor: {
        permissions: {
          allow: ["Read(**)"],
          ask: [],
          deny: ["Shell(*)", "Write(**)", "Read(.env*)"]
        },
        advisoryEditor: {
          mode: "chat",
          auto_run: false,
          auto_fix_errors: false
        }
      }
    }
  }
};

export function getBuiltInProfile(name: string): Profile | undefined {
  return builtInProfiles[name];
}
