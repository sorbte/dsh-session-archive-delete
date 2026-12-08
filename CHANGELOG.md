# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
