# Example Config Trees

This directory contains one full ready-to-copy `~/.agentz/config` tree.

Each example is intentionally complete:

- `manifest.yaml`
- `policies/always-on.md`
- `profiles/`
- `mcp/servers.yaml`
- `hooks/index.yaml`
- `extensions/`
- `skills/`

Use one like this:

```bash
mkdir -p ~/.agentz
cp -R examples/reference/config ~/.agentz/
agentz validate
agentz diff all
agentz install all
```

`reference/` is intentionally generic. It shows the expected layout and a sane default posture without trying to encode multiple maintained presets in the repository.
