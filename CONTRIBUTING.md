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
npm test        # host + client suites, 30 cases
```

Run both before opening a pull request. CI runs the same commands on Node 20, 22 and 24
under Linux and Windows, plus a packaging job: it fails if `npm pack` would leave a runtime
file out, or if `package.json` sets `"private": true`.

## Style

- ES modules, Node built-ins only; no runtime dependencies.
- **The deletion path is the risky part.** Keep the gates in `host.js` in the order the
  manual documents, keep every refusal ahead of the first filesystem write, and do not move
  a check after `rm`.
- Every post-deletion step stays idempotent and separately wrapped: a failure there must not
  turn a completed deletion into an error response.
- The browser half owns no state beyond one pending confirmation. Register styles,
  listeners and dictionaries inside `apply` with `ctx.effect`, and return the cleanup.
- Use the `--dsw-*` theme tokens for colour, so light and dark themes keep working.
- Update `docs/DETAIL.md` and `CHANGELOG.md` when behaviour, a gate, or an error code
  changes.

## Pull requests

- Keep changes focused and describe the user-visible effect.
- Include a regression test for bug fixes. The highest-risk areas are: a refusal that runs
  too late, a path that is not the Session's own directory, a partially deleted Session, and
  a deletion that is offered for a Session that is not archived.
- Confirm the documented test count still matches `npm test`.
- Do not touch `.github/workflows/ci.yml` matrix or the published `files` list casually: both
  are part of what users install.

## Security

See [SECURITY.md](SECURITY.md). Do not report vulnerabilities in public issues.
