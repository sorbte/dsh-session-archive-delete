# Contributing

Thanks for improving `dsh-session-archive-delete`.

## Requirements

- Node.js >= 20.11 (DSH Desktop bundles Node 24).
- No package installation is required: the project has no runtime dependencies and no
  build step. Both halves are plain ES modules loaded as they are.
- A DeepSeek Harness profile with the Web UI if you want to exercise the plugin by hand.

## Checks

```powershell
npm run check   # syntax check of both halves
```

Local test suites, fixtures and design working files are intentionally not part of the
public repository. Do not add them to a pull request. See [AGENTS.md](AGENTS.md) for the
public allowlist, the paths that must stay ignored, and the release checklist.

CI runs `npm run check` on Node 20.11, 22 and 24, rejects tracked local-only paths, and has a
packaging job: it fails if `npm pack` would leave a runtime file out, pull in local material,
or if `package.json` sets `"private": true`.

## Style

- ES modules, Node built-ins only; no runtime dependencies.
- **The deletion path is the risky part.** Keep the gates in `host.js` in the order the
  manual documents, keep every refusal ahead of the `workspaceRegistry.deleteSession` call
  and the guarded direct-removal fallback (including any later legacy `rm`), and do not move
  a check after either destructive step.
- Every post-deletion step stays idempotent and separately wrapped: a failure there must not
  turn a completed deletion into an error response.
- The browser half owns no state beyond one pending confirmation. Register styles,
  listeners and dictionaries inside `apply` with `ctx.effect`, and return the cleanup.
- Use the `--dsw-*` theme tokens for colour, so light and dark themes keep working.
- Update `docs/DETAIL.md` and `CHANGELOG.md` when behaviour, a gate, or an error code changes.

## Pull requests

- Keep changes focused and describe the user-visible effect.
- Confirm the diff contains only public runtime source, public documentation, policy and CI
  files: no test suites, fixtures, design files, secrets, logs or local paths.
- Do not touch `.github/workflows/ci.yml` matrix or the published `files` list casually: both
  are part of what users install.

## Security

See [SECURITY.md](SECURITY.md). Do not report vulnerabilities in public issues.
