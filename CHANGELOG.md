# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project
adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
