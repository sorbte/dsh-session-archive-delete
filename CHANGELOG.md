# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [4.0.2] - 2026-12-27

### Changed

- **Re-release of the 4.0.1 fix under a fresh version.** npm does not allow republishing a
  version that was withdrawn, so the same runtime code and documentation are published as
  4.0.2. No behavior differs from the 4.0.1 entry below.

## [4.0.1] - 2026-12-27

### Fixed

- **Deleting an idle archived Session that is still live in the current Host no longer fails
  with "still has unfinished work".** DSH 0.4.0-rc.1 keeps an idle live Agent's write handle
  until the Host unloads, so `workspaceRegistry.deleteSession` refuses the deletion
  reservation with `SessionAlreadyOwnedError` even when the turn has ended, the inbox is
  empty and every job is settled. When the registry refuses only for that in-process idle
  writer, the Host now re-checks the archive and idle gates, validates the Session's own
  JSONL directory (same id, no link, no subdirectory, at least one Session log), removes that
  directory directly, and clears the Workspace account, archive bit, row and legacy trash
  copy with the same idempotent cleanup as a ghost deletion. A lock held by another process
  and any Session whose work starts again are still refused before any write.
- `session-busy` now has its own localized message ("still owned by another window or
  process") instead of sharing the `session-live` "unfinished work" text. External-process
  locks and busy descendants stay refusals; they never enter the direct fallback.
- Documentation now records the DSH 0.4.0-rc.1 live-writer workaround, its exact guards and
  its residual limitation: the direct fallback removes only the target Session's own
  directory and leaves that idle live Agent resident in the current Host until DSH restarts.

## [4.0.0] - 2026-12-27

### Changed

- **DeepSeek Harness 0.4.0 compatibility.** `engines.dsh` is now `^0.4.0-rc.1`. DSH 0.3 is no
  longer supported by this line; users on 0.3 should stay on 3.1.1.
- **Deletion uses the 0.4.0 Workspace registry lifecycle.** `deleteArchivedSession` keeps the
  payload, archived and idle gates (including the pre-deletion re-check), then delegates the
  permanent removal to `workspaceRegistry.deleteSession`. DSH now stops live holders, takes
  the deletion write locks, removes the Session together with the subagent and
  side-conversation descendants it created, clears Workspace membership, archive and pin
  records, and notifies derived indexes through the persistence backend.
- The Host still publishes `api-session/removed` for the deleted root and every descendant
  reported by the registry, and still sweeps only the requested Session's legacy 1.x trash
  copies. An archived ghost whose root is already gone is cleaned up idempotently and
  reports `deleted: false`.
- Route refusals now include `session-busy` (release timeout or another process holds the
  deletion lock), `delete-unsupported` (backend reports `delete: false`, such as SQLite) and
  `subagent-session` (a subagent root with a live creator). The old `unreadable` directory
  refusal is gone because directory ownership and artifact validation belong to DSH's
  deletion path. Both new codes and `session-live` are localized in the browser dialog and
  batch failure report.
- The confirmation and batch notes now state that subagent and side-conversation logs
  created by the Session are deleted with it, while shared attachments are not affected.
  Dialog specs, READMEs and the manual describe the 0.4.0 behavior and requirements.
- Context-menu resolution continues to accept DSH 0.4.0's unwrapped
  `{ sessionId, displayTitle }` target as well as the older `{ value: ... }` envelope.

### Removed

- The direct `rm` of Session directories and the plugin's own directory shape/link checks.
  Those safety checks are now owned by the Session persistence backend and the Workspace
  registry; the plugin keeps its gates and refusal ordering ahead of the registry call.

### Fixed

- Loading is accepted on the running 0.4.0-rc.1 runtime instead of being refused as
  `incompatible-version` by the stale 0.3 requirement.
- Batch selection, selection toolbar, bottom dock, row trash action, context-menu item,
  single confirmation and batch progress/report were exercised against DSH 0.4.0-rc.1 with
  real archived Sessions and stored workspace data.

## [3.1.1] - 2026-12-17

### Changed

- **Public repository hygiene.** The published repository, its tags and releases now contain
  only public runtime sources, public documentation, policy and CI metadata. Local-only test
  suites and design working files are kept out of the public tree and npm tarball.
- Added `AGENTS.md` with the explicit commit and publish allowlist, forbidden local material,
  pre-commit privacy review and release checklist. `.gitignore` now keeps `test/` and
  `design/` local; the public scripts no longer reference the local test suite.
- CI now rejects tracked local-only paths and checks that the npm tarball carries runtime
  files without local material. The READMEs, manual and contributing guide no longer
  describe tests as part of the public repository.
- Published a fresh sanitized single-commit history for 3.1.1; previous public tags, GitHub
  Releases and older npm versions were removed or deprecated because their source history
  carried the local test files. Runtime behaviour is unchanged from 3.1.0.

## [3.1.0] - 2026-12-16

### Added

- **Archived-only batch picker.** While selecting, the native workspace browser is replaced
  by a dedicated picker that lists only archived top-level Sessions. Groups follow native
  workspace order, and workspaces with no archived Sessions disappear. Archived running
  Sessions stay visible as disabled rows with their localized running state.
- **Drawer-preserving workspace checkboxes.** Workspace rows keep their native-style
  expand/collapse drawer: folder at rest, triangle on hover/focus, and clicking the title
  or icon toggles only that group's archived children. The ellipsis and new-session icons
  inside the row are replaced by a separate tri-state checkbox. Only clicking that checkbox
  selects all eligible archived Sessions in the workspace; a mixed checkbox fills missing
  rows and a fully checked one clears only its own group. Collapse state is independent of
  selection and resets to open on the next visit. Each archived Session row has a separate
  checkbox button as well; clicking its title/running label does nothing. DSH's own top New
  Session button stays rendered and usable; changes are confined to workspace content.

### Changed

- Normal browsing is still untouched and React-owned. Batch selection no longer retags or
  rewrites native rows; the bridge temporarily hides native browsing content and portals
  the picker into the workspace root, restoring everything on exit. The localized
  `默认工作区` / `Default workspace` label is used instead of the raw default-workspace id.
- Batch tests now 56 cases; added archived-only grouping/filtering, running-row gating,
  tri-state workspace checkboxes, separate drawer/checkbox markup and stateful
  collapse/expand coverage, default-workspace localization, preservation of the native top
  New Session button and unique group keys for unusual workspace memberships.

### Fixed

- Escape exits the archived picker without deleting when no confirmation dialog is open.
- Focus moves into the first enabled picker checkbox on entry and returns to the header
  checklist entry on exit, instead of being dropped with the hidden native header.
- Workspace title/icon clicks once again expand or collapse only their own archived drawer;
  they never alter selection, and only the separate checkbox selects/clears the group. The
  top New Session button is never hidden by the picker.
- Restored native item styling for picker rows: 14 px/20 px normal-weight text (previously
  13 px with a heavier workspace title), native sidebar padding/paint inset, `--dsw-radius-md`
  corners, native hover/selected neutral background in both themes, and native hover
  highlight on eligible Session rows. The picker no longer uses the heavier sidebar-nav
  active tint or custom compact typography.
- Restored native vertical item spacing: 2 px between the workspace row and first Session
  row and between adjacent Session rows, 4 px between workspace groups, with no flex gap on
  the column. Previously rows touched vertically and their selected backgrounds merged.

## [3.0.0] - 2026-12-16

### Added

- **In-place batch deletion for archived Sessions.** A checklist entry in the native
  workspace header turns the existing tree or flat/single list into a selection surface
  without replacing it: eligible archived idle rows toggle in place, running and unarchived
  rows stay visible with their state, groups still collapse and long lists keep scrolling.
- Selection bar (`Back · Select archived sessions · Select all/Clear selection`) and a flat
  36 px sidebar-foot action row showing the live selected count and ghost danger button.
  Selecting ignores native row opens, hover action strips, context menus and drags; Escape
  or Back leaves without deleting anything.
- Batch confirmation listing every target title and workspace, followed by a real
  `done / total` progress stream, an internally scrollable failure report with localized
  reasons, failed-only retry, and Done preserving failed rows' selection.
- Host route `POST /api/dsh-session-archive-delete/delete-batch` with all-or-nothing payload
  validation, first-seen deduplication, independent per-item gates and two response modes:
  JSON aggregate (`results/deleted/failed`) or `application/x-ndjson` per-item streaming.
  `deleteArchivedSessions(ctx, payload)` exposes the aggregate core for callers and tests.
- 21 new unit cases (51 total) covering the batch core and route, selection store, real
  streamed progress, partial failure, failed-only retry, transport recovery and the new
  presentational components, plus response cancellation during an in-flight item and
  incomplete/unknown stream outcomes.

### Changed

- DSH compatibility declaration is now `^0.3.0-rc.2`; the embedded controls target that
  release's workspace DOM/HOC contract. The single row/menu actions remain available.
- Session context-menu resolution accepts both the DSH 0.3 `{ value: { sessionId, … } }`
  envelope and the older flat target used by 2.1.0.
- Trash glyph in the row action is the native 16-viewBox `trash-outline` artwork.

### Fixed

- Session menu deletion works with DSH 0.3's enveloped context-menu target.
- Real DSH layout review: the batch action dock is anchored to the native bounded sidebar
  scroll region and stays pinned above the account/footer seats even when the list is short.
- Real DSH row review: running/unarchived labels and selected checkmarks are flexible layout
  items after the title instead of absolute overlays, so long titles and URLs ellipsize before
  them and never overlap status content.
- Real DSH scroll review: batch selection lifts the native bottom `.scrollFade` gradient above
  the pinned 36 px dock, restoring the fade into the sidebar fill when scrollable rows reach
  the bottom edge; the native fade returns to its original position on exit.

## [2.1.0] - 2026-12-08

### Added

- **A trash button on the archived row itself.** The action now also fills
  `sidebar.workspaces.session.row.action` — the row's own hover strip, directly after its
  Unarchive button and furthest from `…` — so deletion no longer needs the menu first. It
  reuses the harness row-button metrics (24 px target, −4 px compensating margins, 14 px
  glyph) and turns error red on hover; it renders only while the Session is archived and
  opens the same confirmation as the menu row.
- The menu row stays for keyboards, touch devices (which hide the strip's quick actions)
  and the right-click menu, and both entries share one confirmation path.
- Focus returns to the row it came from when a plain focus restore cannot — the strip that
  holds both entry points stops rendering while the dialog is open.
- `docs/DETAIL.md`: the manual for the gates, the route contract, every error code, the
  bookkeeping steps and the internals.
- `SECURITY.md` and `CONTRIBUTING.md`, and rewritten READMEs that follow the layout of this
  project's other DSH documentation.
- A CI packaging job: it fails when the npm tarball would miss a runtime file, or when
  `package.json` would refuse to publish.

### Fixed

- An activity provider that answers with no list is treated as running work instead of
  idle, so an unreadable answer can no longer allow a deletion.
- A Session directory left empty by an interrupted deletion is removed on retry instead of
  being refused as unreadable.
- A linked (symlink or junction) Session directory is refused instead of unlinking the link
  and leaving the log in place.
- A recursive delete that unlinks the log but cannot remove the directory (Windows, while
  another handle still holds the file) now counts as deleted instead of failing and leaving
  the Session listed with its log already gone.

### Changed

- The destructive action in the confirmation dialog is an outline button whose label reads
  the error colour, with the default border and hover wash, the way DSH draws its own
  destructive confirmations — instead of a filled red button. Cancel remains a plain
  outline button.
- `package.json` drops `"private"` and pins `publishConfig` to the public npm registry, so
  a publish does not target a registry mirror.

## [2.0.0] - 2026-12-07

### Changed

- **Deletion is permanent.** The action removes the Session's log directory instead of
  moving it into this plugin's own trash folder, so a deleted Session no longer waits
  for a manual cleanup before its disk space comes back. Archiving stays the reversible
  step: only archived Sessions are offered, and an archived Session can be restored
  before it is deleted.
- Choosing **Delete session** now opens a centred confirmation dialog styled and measured
  like the harness Modal — a 380 px panel, 28 px radius, 22/14/12/24 header padding, 24 px
  body and footer padding, and a filled primary action rebound to the error colour, the
  same treatment the plugin manager gives its uninstall confirmation. Cancel, Escape, the
  close button and a click on the mask back out while no deletion is in flight; the row
  itself no longer deletes anything, and a refused deletion is reported inside the dialog.
- The route result reports `deleted` instead of `trashed`.

### Added

- A 180 px PNG marketplace icon (`assets/icon-180.png`) for listings that require a
  GitHub-hosted raster image.
- A 1.x trash copy of the Session being deleted is removed with it — and only that copy:
  copies of other Sessions stay, and a batch (or `_trash` itself) is dropped only once it
  is empty. Clearing the old folder wholesale stays a manual, deliberate step.

### Removed

- This plugin's trash folder, its recovery instructions, the cross-volume copy path, and
  the file-by-file move fallback.

## [1.1.2] - 2026-11-30

### Fixed

- Deleting an archived Session no longer requires a DSH restart. When the resident
  Session still holds its log open, the Host moves the log files into the trash
  individually, so the open handle follows the file; only a Session that still has
  running work is refused.

## [1.1.1] - 2026-11-30

### Changed

- Internal route, error codes, icon key, menu contribution id, locale
  namespace, and effect/logger prefixes now use the `dsh-session-archive-delete`
  identity; the on-disk trash prefix is unchanged.

### Removed

- Unused menu `failureLabel`.

## [1.1.0] - 2026-11-30

### Changed

- Renamed the bundle and repository to `dsh-session-archive-delete`; the previous
  `@local/session-archive-delete` package identity is retired, so install the new
  directory and remove the old bundle if it is still listed.

## [1.0.0] - 2026-11-30

### Added

- **Delete session** action in the Session `…` menu, offered only while the
  Session is archived.
- Host deletion core that moves the Session's own log directory into
  `<DSH_HOME>/_trash/archive-session-delete-<timestamp>/`, detaches it from its
  workspace, clears the archive bit, and publishes `api-session/removed`.
- Authenticated exact route `POST /api/archive-session-delete/delete`, reachable
  only by an owner browser peer.
- Localized labels, failure reasons, and success toast in English and Chinese.
- Host test suite covering the archive gate, live-session refusal, directory
  shape guards, ghost entries, partial bookkeeping failures, and the route.

### Changed

- The archived-only rule is enforced on the Host as well as in the menu, not
  only in the browser.

### Fixed

- Deleting an archived Session whose log was already gone now clears the
  archive entry instead of failing.
- A failed bookkeeping step after the log was moved no longer reports the whole
  deletion as failed.
