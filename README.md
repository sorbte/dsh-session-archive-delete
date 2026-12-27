# dsh-session-archive-delete

[![CI](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20.11-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Permanently deletes **archived** Sessions in DeepSeek Harness. Clean up several from an
archived-only picker grouped by workspace, or keep using the single-session entry; both
confirm through a dialog that matches DSH's own dialogs.

- A trash button appears at the end of the Session row's hover strip, after **Unarchive**.
  The same action stays in the `…` menu and the right-click menu for keyboards and touch
  screens.
- **Archived-only batch cleanup:** press the checklist icon at the right of the workspace
  header. A dedicated picker replaces the browsing list only while selecting, showing just
  archived top-level Sessions grouped in native workspace order. Workspaces without archived
  Sessions disappear; unarchived, subagent and side logs are not listed. Archived Sessions
  with running work stay visible as disabled rows with their localized running state.
- Workspace rows keep their **drawer gesture**: a folder glyph at rest, a triangle on
  hover/keyboard focus, and clicking the title or icon expands/collapses that group's
  archived children. Only the native ellipsis and new-session icons are replaced, by a
  separate **tri-state checkbox**. Only clicking that checkbox changes selection: it selects
  all eligible archived Sessions in the workspace; a mixed checkbox fills the missing ones,
  and a fully checked checkbox clears only that group's rows. Collapsing never selects or
  clears anything.
- Each archived Session row also has its own checkbox. Only that checkbox toggles the row;
  clicking the title or running label does nothing. Long titles ellipsize before the
  controls, and the header `Select all / Clear selection` controls the same eligible set.
  DSH's own top **New Session** button is outside this scope and stays rendered and usable.
  Keyboard focus starts on the first usable checkbox and returns to the header checklist
  entry on exit.
- The selection header uses the native 36 px rhythm (`back · Select archived sessions ·
  Select all / Clear selection`). At the foot of the sidebar a flat 36 px action row — same
  sidebar surface, no floating card, shadow or radius — shows the live `N selected` count on
  the left and a ghost error-coloured `Delete selected` button on the right. The dock is
  pinned above the account row and the native bottom fade is lifted above it, so scrollable
  picker content fades into the sidebar near the boundary. Select-all and the count cover
  every deletable archived Session across visible workspace groups.
- Only archived Sessions get these entries: an unarchived Session has no entry at all, and
  the route refuses one. An archived Session that still has running work keeps its entry,
  but the Host refuses the deletion and says why.
- The batch confirmation lists every target title and workspace. Each deletion then streams
  its own result, so the progress bar shows the real completed count (`done / total`). A
  refusal never rolls back successful items: the report keeps only the failed rows with
  their reasons, leaves them selected in place, and **Retry failed sessions** resubmits only
  those ids. Closing the report or cancelling confirmation keeps the current selection.
- Confirming hands the Session to DSH's own deletion path: it stops live holders, takes the
  write lock, removes the Session together with its subagent and side-conversation
  descendants, and clears the Workspace account, archive bit and pin. The row leaves the
  list without a page reload and without restarting DSH.
- Deletion is final. Nothing is kept for recovery — archive first if you may want it back.
- A Session still owned by another process, or whose running work cannot be released in
  time, is refused before anything is deleted; there is no half-deleted Session.
- Two authenticated exact routes on the Host: single delete, plus batch delete answering
  with either a JSON aggregate or an NDJSON per-item result stream. No configuration, no
  network egress, no build step.

English | [中文文档](README.zh.md) · [full manual](docs/DETAIL.md)

## How it works

```mermaid
flowchart LR
  ROW["row trash button"] --> SINGLE{"single confirmation"}
  MENU["… menu item"] --> SINGLE
  SINGLE -->|confirm| ONE["POST …/delete"]
  HEAD["workspace checklist icon"] --> PICK["archived-only picker by workspace<br/>workspace + session checkboxes · select all · cancel"]
  PICK --> BATCH{"batch confirmation<br/>title + workspace list"}
  BATCH -->|confirm| ROUTE["POST …/delete-batch<br/>NDJSON per-item results"]
  ONE --> GATE{"archived · idle"}
  ROUTE --> GATE
  GATE -->|pass| DEL["DSH registry deletion<br/>stop holders · write locks · descendants<br/>clear Workspace / archive / pin"]
  GATE -->|refuse| NOTE["reason shown in dialog or failure report"]
  DEL --> GONE["row disappears; progress +1"]
  NOTE --> RETRY["failed rows stay selected;<br/>retry only undeleted ids"]
```

Both entries resolve to one action only while the archived Session set contains that
Session, so the strip and the menu never disagree. The dialog is the only surface that
posts; cancelling, Escape, the close button, or a click on the mask sends nothing.

## Quick start

```powershell
# 1. Install into the current DSH profile (either)
#    A. Recommended npmjs package: plugin_manager install_bundle target dsh-session-archive-delete@latest
#    B. From source: Sidebar Plugins -> Add plugin -> this repo's Git URL or a clone path

# 2. For the single-row trash/menu entries, make archived rows visible
#    Session list -> View options -> All conversations (show archived), or Archived only.
#    The batch checklist works without changing this filter; its picker always lists archived
#    Sessions only.

# 3. Delete one
#    Hover the row and press the trash button at the end of its action strip — or … -> Delete session

# 4. Clean up several (optional)
#    Press the checklist icon in the workspace header -> toggle a workspace checkbox,
#    individual archived rows, or Select all
#    -> Delete selected at the sidebar foot -> review titles/workspaces -> Delete permanently
#    -> watch real progress / the failure report -> Retry failed sessions when needed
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

1. For single-row actions, open **View options** and choose **All conversations (show
   archived)** or **Archived only**. Archived rows are hidden by default, so this step is
   required for the row trash button and menu item. The batch checklist below does not
   depend on this filter.
2. Hover an archived row and press the trash button at the end of its action strip (after
   **Unarchive**), or open the `…` menu and choose **Delete session**.
3. Confirm in the dialog. DSH deletes the Session and its descendant logs, a success notice
   reports the outcome, and the row disappears. A refused deletion is shown inside the
   dialog, which stays open with its reason and a retry path.
4. **Batch delete:** press the checklist button at the right of the workspace header. It
   opens a dedicated archived-only picker in place of the normal browsing list; closing it
   restores the untouched native tree/flat list.
   - Only archived normal top-level Sessions are shown. Workspaces with none are omitted;
     unarchived rows, subagent/side logs and native hover actions do not appear. An archived
     Session that is still running is shown disabled with a blue `Running` marker. Missing
     workspace membership falls back to the localized `Ungrouped` group.
   - Workspace rows keep their drawer. At rest the leading slot shows a folder; hovering
     the row or focusing its title shows a triangle. Click the title/icon (or press
     Enter/Space on it) to collapse or expand the group's archived children. The drawer
     state is independent per workspace; collapsing or expanding never changes selection.
     The native `…` and new-session icons inside the row are replaced by a separate
     tri-state checkbox on the right (unchecked, checked or mixed/dash). Only clicking that
     checkbox selects every eligible archived Session in the workspace; a mixed checkbox
     adds the missing rows, and a fully checked checkbox clears only its own group. Other
     groups stay unchanged.
   - Each archived Session row has its own checkbox button. Only clicking that checkbox (or
     pressing Enter/Space while it is focused) toggles the row; clicking the title or the
     blue `Running` label does not select or open anything. Running rows keep their checkbox
     disabled. Long titles ellipsize before the fixed-size checkbox.
   - **Select all** selects every eligible archived Session across all groups and flips to
     **Clear selection**. The back arrow or Escape leaves selection without deleting
     anything. The dock count is live and **Delete selected** is disabled at zero.
   - The confirmation lists targets and workspaces (long lists scroll internally). Cancel,
     Escape, mask click and close preserve the selection. After confirming, the real
     `done / total` stream count advances and each deleted row disappears immediately.
   - On partial failure successful items stay deleted. Failed rows remain in the workspace,
     stay selected and show their reasons. **Retry failed sessions** sends only those ids;
     **Done** closes the report while keeping those failed rows selected for a later attempt.
   - The picker is its own internally scrolling surface; changes to the workspace archive
     set or Session titles refresh it live. Normal browsing stays native, so its grouping
     mode, collapsed state, scroll position and menus are never rewritten by this plugin.

To keep a Session recoverable, archive it instead of deleting it. An archived Session keeps
its log until you delete it, and can be restored from the archived filter.

## Security notes

- The action posts to an **exact fetch route** on the shared `/api` channel
  (`POST /api/dsh-session-archive-delete/delete` and `…/delete-batch`). Beyond the normal `/api` admission,
  exact routes answer a non-owner peer with 403 before the handler runs: a shared link
  cannot call it. An API connection authenticated with the owner token is an owner peer,
  so it can.
- The single body is one field, `sessionId`; a batch body is `{ sessionIds: string[] }`.
  The Host validates the whole envelope before the registry is asked to delete anything and
  rejects empty arrays, non-strings or unsafe ids. Duplicate ids are collapsed in first-seen
  order. Both routes accept POST only.
- Batch items run one at a time, and each independently passes the exact same archive and
  running-work gates as a single delete. A refusal or unexpected throw belongs to that item
  only and never stops the rest. JSON callers receive aggregate `results/deleted/failed`;
  the UI sends `Accept: application/x-ndjson` to update real progress from each result
  line. The batch stream has a five-minute overall deadline.
- The Host re-checks the archive bit and running work immediately before deleting, so an
  unarchive or a newly started turn that lands in between wins over the deletion.
- The actual removal is delegated to DSH 0.4.0's `workspaceRegistry.deleteSession`. The
  registry stops the Session's live holders, takes the deletion write locks, and removes the
  stored history descendants-first. It refuses an unknown root, a subagent root whose
  creator still exists, a persistence backend without delete capability, a Session held by
  another process, or a failed release before changing anything.
- DSH 0.4.0-rc.1 keeps an idle live Agent's write handle until the Host unloads, so deleting
  an archived idle Session that is still resident in this Host can be refused by the
  registry reservation. Only for that in-process idle writer does the Host re-check the
  archive and idle gates, validate the Session's own JSONL directory (same id, no link, no
  subdirectory, at least one Session log), remove that directory directly, and clear the
  Workspace membership, archive bit, row and legacy trash copy. A lock held by another
  process and any Session whose work starts again are still refused before any write.
- The target Session is removed together with the subagent and side-conversation descendants
  it created. Ordinary forks keep their own copied history; shared attachments and other
  Sessions' legacy trash copies are left alone.

## Compatibility

- DeepSeek Harness with the Web UI, **0.4.0-rc.1 and later 0.4.x**. The deletion path uses
  that release's stop-on-deletion, write-lock reservation and
  `workspaceRegistry.deleteSession` contract. The embedded batch controls rely on the
  workspace header (`data-sidebar-workspace-header`), native sidebar scroller
  (`data-sidebar-scrollport`), workspace/session snapshots and sidebar HOC slot. Normal
  browsing rows are not modified. The bundle uses the workspace and context-menu client
  plugins (`dsh.bundle` + `dsh.client` in `package.json`). The 3.x line remains the last
  release that supports DSH 0.3.
- Node.js >= 20.11 is only needed for development; the plugin itself runs inside DSH.
- No runtime dependencies, and no build step: both halves are plain ES modules.

## Layout

```text
dsh-session-archive-delete/
├── package.json            # dsh.bundle.patch + dsh.client
├── cordis.patch.yml        # inserts the plugin row
├── host.js                 # Host: single/batch routes, NDJSON stream and deletion core
├── client.js               # Browser: row/menu entries, archived-only workspace picker, progress/report dialogs, styles
├── locale/                 # en / zh display metadata
├── icon.svg                # in-app plugin icon
├── assets/icon-180.png     # marketplace tile
├── docs/
│   ├── DETAIL.md           # full manual: gates, route contract, error codes, internals
│   └── dialog/             # confirmation dialog spec, light and dark, plus a pending state
├── AGENTS.md               # public repository boundary and release checklist
└── .github/workflows/      # CI: syntax, public-tree hygiene and tarball contents
```

## Development

```powershell
node --version          # >= 20.11 (DSH Desktop bundles Node 24)
npm run check           # syntax check of both halves
```

Local test suites, fixtures and design working files are intentionally not part of the public
repository or npm tarball. Maintainers can keep them in the ignored `test/` and `design/`
directories and run them from their own checkout; public scripts do not depend on them. See
[AGENTS.md](AGENTS.md) for the exact public allowlist and the commit and release checklist.

CI runs the syntax check on Node 20.11, 22 and 24, rejects tracked local-only paths, and has
a packaging job that fails if the npm tarball would be missing a runtime file or carry local
material.

## Limitations

- The action lives in the Web UI only; there is no agent tool for deleting Sessions.
- **Deletion is final.** There is no undo beyond archiving first, and no recovery folder.
- The Session and its subagent and side-conversation descendants are deleted together.
  Ordinary forks keep their own copied history. Attachments in the shared
  content-addressed store are not reclaimed.
- The Session persistence backend must support deletion (`capabilities().delete`). The
  bundled JSONL backend does; the optional SQLite backend reports `delete: false`, so the
  deletion is refused with a localized explanation and nothing is changed.
- A Session held by another process, or one whose work does not release within DSH's
  `deleteReleaseTimeoutMs`, is refused before any files are removed; close the other
  process or wait for the work to settle and retry.
- When the idle-live fallback runs, only the target Session's own JSONL directory is removed
  (descendant logs are not part of that fallback), and the idle live Agent stays in memory
  until DSH restarts holding an unlinked handle. It cannot bring the stored Session back;
  shared attachments and other Sessions are untouched.
- Shared attachments and other Sessions' legacy 1.x trash copies are not touched. The
  backend notifies derived indexes through `session-persistence/flush` after a deletion.

The manual covers the gates, the exact route contract, every error code, and the
bookkeeping steps: [docs/DETAIL.md](docs/DETAIL.md).

## License

MIT — see [LICENSE](LICENSE). Changes are tracked in [CHANGELOG.md](CHANGELOG.md);
security reports follow [SECURITY.md](SECURITY.md); contributions follow
[CONTRIBUTING.md](CONTRIBUTING.md).
