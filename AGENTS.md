# AGENTS.md

This repository is a publicly distributed open-source DeepSeek Harness bundle. Treat every
file, commit, tag, release asset and package tarball as world-readable forever.

## Public repository boundary

Commit and publish **only** the files required by the open-source plugin and its public
documentation:

- runtime entry points and package metadata: `host.js`, `client.js`, `cordis.patch.yml`,
  `package.json`, `locale/*.json`, `icon.svg` and `assets/icon-180.png`;
- public documentation: `README.md`, `README.zh.md`, `docs/DETAIL.md`, the dialog specs under
  `docs/dialog/` that `docs/DETAIL.md` links to, `CHANGELOG.md`, `SECURITY.md`,
  `CONTRIBUTING.md` and `LICENSE`;
- repository policy and CI metadata: `AGENTS.md`, `.gitignore`, `.gitattributes`,
  `.editorconfig` and `.github/workflows/ci.yml`.

The following are local working material and must stay untracked, ignored and out of release
packages:

- `test/`, `tests/`, `__tests__/`, `*.test.*`, `*.spec.*`, fixtures, snapshots, mocks, test
  data, coverage reports and test output;
- `design/`, screenshots, annotated images, prototypes, previews, icon masters and archives;
- `.env` files, tokens, proxy endpoints, account names/IDs, passwords, cookies, user
  profiles, DSH session logs, workspace data, local databases and logs;
- local absolute paths, hostnames, usernames and personal information.

The local test suites live only in the maintainer's working copy under the ignored `test/`
directory. They must never be staged, committed, tagged, attached to a GitHub release or
pulled into an npm tarball. Do not delete the working copies just to clean git.

Never use `git add -A`, `git add .` or `git commit -a`. Stage an explicit path whitelist,
then inspect `git diff --cached --name-status` and the staged blob content before committing.
Prefer adding local-only directories to `.gitignore` over deleting the developer's copies.

## Privacy and security review before commit or release

1. Scan all staged files, not just unstaged files, for credentials, private endpoints, local
   paths, personal identifiers and accidentally staged PEM or key-like material. Report only
   file names/categories, never secret values.
2. Inspect `git ls-tree -r --name-only HEAD` and the npm tarball file list. Reject any
   unexpected test, fixture, design, screenshot, local config or scratch path, including
   files automatically pulled in by npm.
3. Verify `package.json` `files`, runtime `exports`, script targets and docs all point only
   to public runtime paths. Public scripts must not reference absent test directories.
4. If sensitive or local-only material was already committed or published, removing it in a
   later commit is insufficient: rewrite the public history into a fresh sanitized history,
   force-update the remote only as authorized, remove affected tags, releases and release
   assets, withdraw or deprecate affected registry versions, and state the residual risk
   plainly.

## Runtime correctness and compatibility

- Keep runtime dependencies at zero unless explicitly approved; use Node built-ins and the
  DSH/React interfaces already consumed by the client.
- The deletion path is the risky part. Keep the gates in `host.js` in the order the manual
  documents, keep every refusal ahead of the `workspaceRegistry.deleteSession` call and the
  guarded direct-removal fallback (including any later legacy `rm`), and never move a check
  after either destructive step.
- Every post-deletion step stays idempotent and separately wrapped: a failure there must not
  turn a completed deletion into an error response.
- The browser half owns no state beyond its documented selection/dialog state. Register
  styles, listeners and dictionaries inside `apply` with `ctx.effect`, and return cleanup.
- Use `--dsw-*` theme tokens for colour so light and dark themes keep working.
- Keep manual tests and regression tests as local development assets. Do not add them to the
  public tree or published tarball.

## Build and verification

- Node.js >= 20.11. No package installation is required for runtime use.
- Run `npm run check` before every commit.
- Maintainers may run local-only regression checks when available (for example
  `node --test test/host.test.mjs test/client.test.mjs` from their own checkout); public
  scripts must not reference absent test directories.
- Update `README*.md`, relevant `docs/` and `CHANGELOG.md` when user-visible behavior,
  configuration, package contents or version changes.

## Release checklist

- Work on a clean, reviewed commit; never release a dirty tree.
- Confirm version consistency across `package.json`, changelog and docs. Never reuse a version
  already known to npm.
- Run `npm pack --dry-run --json` and inspect every path; ideally inspect the downloaded
  registry tarball after publishing as well. No `test/`, `design/`, fixture, log, archive or
  local config may be in it.
- Tag and push the release commit, then create the GitHub Release with the reviewed tarball
  and checksum if a GitHub binary release is requested.
- Use short-lived environment/credential configuration outside the repository for
  publishing. Never print tokens or place them in command output, files, git remotes or
  release notes. Clean temporary credential files afterward.
- Report only facts verified from the actual repository, registry, release and local test
  results. Do not claim coverage that was not performed.
