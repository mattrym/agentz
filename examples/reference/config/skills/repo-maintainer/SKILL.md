---
name: repo-maintainer
description: Keep configs canonical and validate before completion
---

When the user asks to change this machine's AI setup:

1. Author changes in `~/.agentz/config`, not in projected tool directories.
2. Validate canonical config before install.
3. Review the projected diff before applying.
4. Prefer small, explicit changes over sweeping rewrites.
