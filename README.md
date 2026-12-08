# dsh-session-archive-delete

[![CI](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20.11-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Permanently deletes **archived** Sessions in DeepSeek Harness, behind a confirmation
dialog that matches DSH's own dialogs.

- A trash button appears at the end of the Session row's hover strip, after **Unarchive**.
  The same action stays in the `…` menu and the right-click menu for keyboards and touch
  screens.
- Only archived Sessions get these entries: an unarchived Session has no entry at all, and
  the route refuses one. An archived Session that still has running work keeps its entry,
  but the Host refuses the deletion and says why.
- Confirming removes the Session's log directory and clears its archive bit; the row leaves
  the list without a page reload and without restarting DSH.
- Deletion is final. Nothing is kept for recovery — archive first if you may want it back.
- A Session whose log another handle still holds open deletes cleanly: the Node runtime DSH
  ships opens logs with delete sharing, so the file is unlinked under the open handle. If a
  runtime locks the file instead, the deletion is refused and nothing is half-deleted.
- One authenticated route on the Host. No configuration, no network egress, no build step.

English | [中文文档](README.zh.md) · [full manual](docs/DETAIL.md)

## How it works

```mermaid
flowchart LR
  ROW["row trash button"] --> DIALOG{"confirmation dialog"}
  MENU["… menu item"] --> DIALOG
  DIALOG -->|confirm| ROUTE["POST api/dsh-session-archive-delete/delete"]
  ROUTE --> GATE{"archived · idle · own directory"}
  GATE -->|pass| DEL["remove the log directory<br/>clear archive + workspace entry"]
  GATE -->|refuse| NOTE["reason shown in the dialog"]
  DEL --> GONE["the row leaves the list"]
```

Both entries resolve to one action only while the archived Session set contains that
Session, so the strip and the menu never disagree. The dialog is the only surface that
posts; cancelling, Escape, the close button, or a click on the mask sends nothing.

## Quick start

```powershell
# 1. Install into the current DSH profile (either)
#    A. Sidebar Plugins -> Add plugin -> paste this repository's Git URL or the absolute path of a clone
#    B. plugin_manager install_bundle with the same URL or path

# 2. Make archived rows visible
#    Session list -> View options -> All conversations (show archived), or Archived only

# 3. Delete one
#    Hover the row and press the trash button at the end of its action strip — or … -> Delete session
```

If the menu entry or the row button does not appear, reload the page once: the browser
half is fetched when the page loads, so a plugin installed while the page is open is
picked up on the next load.

Already installed? Do not add it a second time: the manager compares the profile's
dependencies before and after `pnpm add`, and re-adding a bundle that is already there can
report *cannot determine which package was installed*. A directory install is linked, so
edits take effect on reload; to force a fresh install, remove the bundle first.

Nothing else to configure. The plugin has no settings, no agent tool, and no egress.

## Usage

1. Open **View options** and choose **All conversations (show archived)** or
   **Archived only**. Archived rows are hidden by default, so this step is required.
2. Hover an archived row and press the trash button at the end of its action strip (after
   **Unarchive**), or open the `…` menu and choose **Delete session**.
3. Confirm in the dialog. The log is deleted, a success notice reports the outcome, and the
   row disappears. A refused deletion is shown inside the dialog, which stays open with its
   reason and a retry path.

To keep a Session recoverable, archive it instead of deleting it. An archived Session keeps
its log until you delete it, and can be restored from the archived filter.

## Security notes

- The action posts to an **exact fetch route** on the shared `/api` channel
  (`POST /api/dsh-session-archive-delete/delete`). Beyond the normal `/api` admission,
  exact routes answer a non-owner peer with 403 before the handler runs: a shared link
  cannot call it. An API connection authenticated with the owner token is an owner peer,
  so it can.
- The request is one field, `sessionId`, and it is validated against a single safe path
  segment before it reaches the filesystem.
- The resolved directory must be exactly this Session's own directory and must hold one
  Session log and no subdirectory. Anything else is refused rather than deleted.
- The Host re-checks the archive bit and running work immediately before deleting, so an
  unarchive or a newly started turn that lands in between wins over the deletion.
- Only the target Session is touched. Subagent logs, attachments, projection caches and
  other Sessions' legacy trash copies are left alone.

## Compatibility

- DeepSeek Harness with the Web UI, developed and tested against **0.2.2-rc.5**. The bundle
  uses the workspace and context-menu client plugins (`dsh.bundle` + `dsh.client` in
  `package.json`).
- Node.js >= 20.11 is only needed to run the tests; the plugin itself runs inside DSH.
- No runtime dependencies, and no build step: both halves are plain ES modules.

## Layout

```text
dsh-session-archive-delete/
├── package.json            # dsh.bundle.patch + dsh.client
├── cordis.patch.yml        # inserts the plugin row
├── host.js                 # Host entry: the delete route and the deletion core
├── client.js               # Browser entry: row button, menu item, dialog, styles
├── locale/                 # en / zh display metadata
├── icon.svg                # in-app plugin icon
├── assets/icon-180.png     # marketplace tile
├── docs/
│   ├── DETAIL.md           # full manual: gates, route contract, error codes, internals
│   └── dialog/             # confirmation dialog spec, light and dark, plus a pending state
├── test/                   # node:test suites for both halves
└── .github/workflows/      # CI: syntax, tests, and the published tarball contents
```

## Development

```powershell
node --version          # >= 20.11 (DSH Desktop bundles Node 24)
npm run check           # syntax check of both halves
npm test                # 30 tests, no dependencies to install
```

The suite never touches a real session store: Host cases build a temporary `$DSH_HOME`,
run the deletion core against a fake context, and remove the directory afterwards. Client
cases drive the two entries and the confirmation through a React stand-in, asserting what
is offered, what is registered, and that nothing is posted before the user confirms.

CI runs the same commands on Node 20, 22 and 24 under Linux and Windows, plus a packaging
job that fails if the npm tarball would be missing a runtime file.

## Limitations

- The action lives in the Web UI only; there is no agent tool for deleting Sessions.
- **Deletion is final.** There is no undo beyond archiving first, and no recovery folder.
- Only the target Session's directory is deleted: its log, its lock file, and any other file
  inside that one directory. Descendant subagent logs become orphaned, and attachments in
  the shared content-addressed store are not reclaimed.
- A Session that is still resident in the running Host (for example, open in another
  browser tab) may keep writing to a handle whose file has been unlinked. Close it, or
  restart DSH, before deleting.
- A deleted Session's projection-cache row can remain until it is overwritten; it is
  read-only derived data and cannot bring the Session back.
- The deletion core supports the current flat JSONL layout
  (`<project>/<id>/session[.vN].jsonl[.zstd]`). A Session directory that gains a
  subdirectory is reported as unreadable rather than deleted.

The manual covers the gates, the exact route contract, every error code, and the
bookkeeping steps: [docs/DETAIL.md](docs/DETAIL.md).

## License

MIT — see [LICENSE](LICENSE). Changes are tracked in [CHANGELOG.md](CHANGELOG.md);
security reports follow [SECURITY.md](SECURITY.md); contributions follow
[CONTRIBUTING.md](CONTRIBUTING.md).
