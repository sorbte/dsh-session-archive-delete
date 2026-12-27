# dsh-session-archive-delete — manual

Everything the README does not spell out: the two entries and when they appear, the gates a
deletion passes, what is and is not removed, the exact route contract and error codes, the
bookkeeping steps, and how the two halves are built.

- [Entries](#entries)
- [Confirmation dialog](#confirmation-dialog)
- [Deletion gates](#deletion-gates)
- [What is removed, and what is not](#what-is-removed-and-what-is-not)
- [Bookkeeping](#bookkeeping)
- [Route contract](#route-contract)
- [Legacy 1.x trash sweep](#legacy-1x-trash-sweep)
- [Internals](#internals)
- [Troubleshooting](#troubleshooting)
- [Known limitations](#known-limitations)
- [Development](#development)

## Entries

The browser half contributes the same action twice, from one gate: the archive set in
`ctx.workspaces.list`. Both entries disappear the moment a Session leaves that set, and
both open the same confirmation.

| Where | Registered as | Visible when |
|---|---|---|
| Session row hover strip, after **Unarchive** (the strip's last button) | `sidebar.workspaces.session.row.action`, order `300` | the row is hovered, focused from the keyboard, or has its `…` menu open — and the Session is archived |
| Session `…` menu and right-click menu | `contextMenus.register({ target: 'session' })`, order `700` | the Session is archived |
| Workspace header, between native search and native view/add actions | `BatchHeaderEntry` portaled by the bridge registered in the `sidebar.session.action` HOC, order `100` | the sidebar is wide; the button is disabled until at least one normal, idle archived Session exists |
| Archived-only picker and selection toolbar | portaled into the native workspace root by the same bridge; native browsing content is hidden, not changed | batch selection is active |
| Bottom action dock | appended to the sidebar `scrollRegion` above the account/footer area | batch selection is active |

The row slot is the harness's own list of row buttons, so the strip's hover behaviour,
hidden-on-touch behaviour, and 24 px targets are the harness's, not a redrawn copy. The
button uses the same box metrics as its neighbours:

```css
width: 24px; height: 24px; margin: -4px;
border-radius: var(--dsw-radius-xs, 6px);
color: var(--dsw-alias-label-tertiary, #81858c);
```

Hovering it reads `--dsw-alias-state-error-primary`, so the destructive intent is visible
before the click. On devices without hover the harness keeps the strip but hides the quick
actions; the menu row is the path there, and it is also the keyboard path.

### Archived-only batch picker

The bridge renders nothing inline beside the New Session button. In wide mode it inserts a
28 px header icon after the native search slot. Portal hosts provide the selection toolbar
and the bottom action dock: the toolbar and a dedicated picker host sit inside the native
workspace root before its header, while the dock host is appended inside the sidebar's
bounded `scrollRegion` — the flex column marked by an ancestor of the workspace scroller
`[data-sidebar-scrollport]`. The dock therefore sits at the true bottom of the scroll region,
directly above the account/settings/footer seats, instead of after content that grows with the
list. A body `MutationObserver` re-finds remounted headers/roots after sidebar
collapse/expand, view switches or HMR; the collapsed rail (`wide === false`) passes the
original New Session children through untouched. It keeps passing those children through
in wide mode while selection is active as well; the bridge only adds portals elsewhere.
DSH's top New Session button therefore stays visible and usable throughout selection, and
the batch feature never hides or disables it. The checkbox replacement is limited to the
actions inside each workspace row.

While selection is off, the toolbar, picker and dock hosts are `display:none` and the native
workspace is unchanged. While on, `[data-dsd-selecting="true"]` hides every direct native
child of the workspace root except our toolbar and picker hosts, and shows the dedicated
picker in place of the native browsing list. The native React tree stays mounted but hidden;
the bridge does not retag, rewrite or assign ARIA to any native Session/workspace row.
`[data-dsd-dock-open="true"]` shows the bottom host as the last flex child of the bounded
scroll region on the same sidebar background. It takes 36 px of that region rather than
overlaying rows, so it is pinned above the account/footer in every view.

The shell's own 24 px `.scrollFade` gradient (transparent to
`--dsw-specific-sidebar-fill`) normally sits at the bottom of that scroll region. Because the
dock now occupies the bottom 36 px there, the bridge marks that native fade sibling and,
only while the dock is open, shifts its bottom edge up by 36 px. The original gradient then
ends exactly at the dock's top boundary and again softens whichever scrollable rows reach
the bottom edge, without coloring or overlaying the dock itself. Exiting selection removes
the marker/offset and restores the native fade to `bottom: 0`.

**Data.** `archivedGroups()` derives the picker entirely from current stores: the archive-id
set, Session summaries and workspace items. It walks workspace items in native order and
keeps a group only when it contains at least one archived normal top-level Session
(`blank !== true`, `origin` not `subagent`/`side`). Workspaces with no archived Sessions,
unarchived rows and special logs never enter the picker. Archived Sessions whose summary
still reports `running === true` remain listed but are not eligible; `eligibleIds` excludes
them. Archived ids not associated with any workspace membership are retained in a trailing
localized **Ungrouped** group, and workspace titles apply the native localized default label
(`默认工作区` / `Default workspace`) instead of showing the raw `default-workspace` sentinel.
`batchCandidates()` flattens the eligible rows of these groups in display order and is the
single source for select-all, counts, dialogs, retry and the Host request.

**Rendering, drawers and checkbox-only gestures.** `ArchivedSelector` is a React portal
whose rows follow the native `Rows.module.css` metrics and tokens: 32 px height, 14 px/20 px
inherited font at normal weight, 6 px label gap, `var(--dsw-radius-md)` (12 px) corners,
3 px transparent inline border with `background-clip: padding-box`, native sidebar row
padding (`--dsh-sidebar-row-padding` / `--dsh-sidebar-paint-inset`) on the left, and 8 px
plus the paint inset on the right. Session titles start at the same 31 px content inset as
native rows (leading 16 px slot plus 6 px gap before the title), and use ellipsis with
`min-width:0`. Folder glyphs use the native tertiary tint, drawer triangles ride the native
caption color and rotate 90 degrees over 150 ms just like the native arrow. Both workspace
and Session hover/checked backgrounds use the native
`--dsw-alias-interactive-bg-hover` token, so light and dark themes show the same neutral
item surface as DSH's own browsed/selected rows. Checkboxes use the native Checkbox
primitive's 16 px box, background/border tokens, 12 px check mark and 8×2 px mixed dash.
Vertical rhythm follows the native `.flatList > * + *` / `.groupSection > * + *` rules:
the picker column has no flex gap, each row after the first inside one workspace (including
the workspace row → first Session row step) has `margin-top: 2px`, and adjacent workspace
groups are separated by `margin-top: 4px`. Selected/hover backgrounds therefore remain
distinct rounded pills instead of merging into one continuous block.
The picker is the only scrolling surface (`max-height: calc(100cqh - 72px)` for the 36 px
toolbar and 36 px dock); toolbar and dock remain fixed.

Each `.dsd-pick-group` has `data-dsd-collapsed="true|false"`, a workspace row and (while
open) its `.dsd-pick-list` of Session rows. The workspace row is not a button and has no
selection click handler. Its leading `.dsd-pick-toggle` is a real `<button
aria-expanded>` with three spans: folder glyph, drawer triangle and ellipsized title.
Mirroring native `Rows.module.css`, CSS shows the folder at rest and swaps it for the
filled right-pointing triangle while the row is hovered or the toggle has keyboard focus;
`aria-expanded="true"` rotates the same triangle down, closed leaves it right-pointing.
Clicking the title/icon button—or activating it with Enter/Space—only toggles that
workspace's drawer by adding/removing its unique key in local `collapsedGroups` state.
Collapsing unmounts only that group's child rows; the workspace row and its checkbox stay
in place. Other groups are independent, and neither collapsing nor expanding reads or
writes selection. Leaving the picker resets the drawers to open for the next visit.

A separate 16 px `<button role="checkbox">` sits to the right of the drawer toggle. This is
the only workspace control that changes selection. Native ellipsis, new-session and hover
action controls inside a workspace row are not rendered, while DSH's top New Session button
is outside this scope and remains unchanged. `data-dsd-check-state` uses `checked`,
`unchecked` or `mixed`; `aria-checked` uses `true` or `false` for both workspace and
Session checkboxes, with `mixed` possible on the workspace tri-state checkbox. Mixed
renders the dash mark, and a workspace with only running archived Sessions has its checkbox
disabled. Only this
checkbox's click/Enter/Space selects every id in `eligibleIds`, or clears just that group
when all its eligible rows were already selected. A mixed click adds only missing ids; other
groups and retained selected ids are unchanged. Selection may stay active while its drawer
is collapsed; the checkbox state and dock count remain accurate.

Each archived Session row is a plain `<div>` holding an ellipsized title span, optional blue
`● Running` label and its own separate `<button role="checkbox">` with a localized name.
The row/title/running label have no click handler and no checkbox role: clicking them
neither selects nor opens anything. Only the checkbox's activation toggles an idle row
through `toggleBatchSession`; running rows keep the checkbox `disabled`. Titles are the
flex child with `min-width:0` and ellipsis before the fixed-size checkbox and status, so
long titles never overlap controls. Every checkbox and drawer toggle has a visible
focus-visible ring and native Enter/Space behaviour. The focus effect moves focus to the
first enabled `button[role="checkbox"]` when the picker opens; its cleanup restores focus to
the header checklist entry (or the previously focused element when the entry is gone or
disabled). The capture keydown listener handles only `Escape` while no dialog/pending
confirmation is open; Back, Escape or the dialog flows leave without sending anything
unexpected. The modal overlay still owns Escape while open.

The batch store lives for the plugin lifetime and is subscribed to the workspace archive set,
Session summaries, locale and its own selection/dialog objects through one revision value.
Disposing the bundle clears selection, dialog state, listeners, the observer and every
attribute/host it added; the native workspace tree/list then becomes visible intact.

## Confirmation dialog

Selecting either entry stores `{ sessionId, title }` and mounts one dialog in
`shell.overlay` — a centred 380 px panel with the harness Modal's metrics (28 px radius,
22/14/12/24 header padding, 24 px body and footer padding, 20 px section gap) and its
`--dsw-*` theme tokens, so it follows light and dark themes. The destructive action is an
outline button whose label reads the error colour; its border, hover wash and geometry stay
the default ones, as in the harness's own destructive confirmations.

- **Nothing is sent while it is open.** Only the destructive button posts; cancel,
  Escape, the close button, and a click on the mask back out.
- **Focus is trapped.** Tab cycles inside the dialog, focus cannot reach the page behind it,
  and closing restores the trigger — or the Session row when the trigger is no longer
  rendered (the hover strip hides while the dialog holds focus).
- **In flight.** Both buttons, the close button and the mask are disabled, and the dialog
  keeps focus so it cannot leak into the page. A status line reports the deletion.
- **Refusals stay in the dialog.** A Host refusal is mapped to localized text, shown under
  the body, and the dialog stays open: the user can read it, cancel, or retry.
- **A request that times out is reported as unknown.** The POST has a 60 s abort; on a
  timeout the dialog says the outcome is unknown and asks the user to reload, because a
  recursive delete of a large log can outlive a short deadline and a timeout is not proof
  that nothing happened.

### Batch confirmation, progress and partial failure

The batch overlay is a second `shell.overlay` registration and shares the single dialog's
base surface/tokens. It is 460 px wide at most and capped to the viewport; the content scrolls
internally. Its phases are:

1. **Confirm** — title `Delete N sessions permanently?`, irreversible-log description, an
   internally scrollable target list of `{title, workspace}` rows, the descendant-log and
   attachment note, Cancel and outline-danger Delete permanently. No request exists until
   this button.
   Cancel, close, mask or Escape closes only the dialog and keeps selection unchanged.
2. **Deleting** — all buttons are disabled and focus stays in the dialog. The real
   `done / total` count and progress bar advance on each NDJSON result line received; no
   timer estimates completion. On full success the store clears selection, closes the
   dialog and reports `Deleted N sessions` through `contextMenus.notify`.
3. **Partial report** — successful deletions are already final and are never rolled back.
   Only failed rows are returned, each with local title/workspace and the localized Host
   refusal reason. They remain in the picker when still listed, remain selected, and the dock
   count reflects only them. **Retry failed sessions** sends exactly that subset again. **Done** (or close or
   Escape) closes the report but keeps those failed rows selected for another attempt.

A stream/transport failure returns `ok:false` with any already received result entries.
Those definite successes are removed from selection and counted in the success notice.
Every item without a confirmed success stays selected and is listed again in the confirmation
with a localized error — even if its summary became `running`, temporarily vanished or was
explicitly refused meanwhile. Store shape is not proof of deletion. Missing, malformed,
duplicate-but-contradictory, foreign or wrong-typed result lines never satisfy a requested
id: `finish()` returns `ok:false` with `error.incomplete` rather than claiming a refusal and
telling the user the row remains. Partial-failure wording ("still in your workspace") is
used only when every requested id has an explicit boolean result from the Host. The client
batch deadline is five minutes for the whole stream (each Host deletion still performs its
own immediate gate rechecks).

The dialog is described by [docs/dialog/confirm-light.html](dialog/confirm-light.html) and
[docs/dialog/confirm-dark.html](dialog/confirm-dark.html); both are the spec, not the code.

## Deletion gates

A deletion passes these in order. Every refusal raised by the plugin's own gates happens
before the registry is called; registry refusals before any write leave the Session
untouched, while a failure after history removal follows DSH's contract (already removed
members stay removed and remaining members keep their registry state).

1. **Payload shape** — `sessionId` must be a string matching
   `^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$`. Anything else never reaches the registry.
2. **Archived** — the id must be in `workspaceRegistry.archivedSessionIds`. This is the same
   set the browser gates on, so an unarchived Session has no entry, and the route refuses it.
3. **Idle** — the composed activity providers (`workspace/session-activity` waterfall) must
   report no running work: no turn in progress, no subagent, no background job, no scheduled
   task. A provider that throws, or that answers with no list, is treated as running work, so
   a broken provider refuses the deletion instead of allowing it.
4. **Re-check** — the archive bit and the activity providers are read again immediately
   before the deletion is handed to the registry, so an unarchive or a newly started turn
   that landed meanwhile wins.
5. **Registry deletion** — `workspaceRegistry.deleteSession(sessionId)` performs the
   permanent deletion under DSH 0.4.0's contract:
   - it refuses an unknown live-and-stored root (`WorkspaceUnknownSessionError`), a subagent
     root whose creator still exists (`WorkspaceSessionDeleteOriginError`), a persistence
     backend that reports `capabilities().delete === false`
     (`WorkspaceSessionDeleteUnsupportedError`), running work that does not release within
     `deleteReleaseTimeoutMs` (`WorkspaceSessionReleaseTimeoutError`), and a write lock held
     by another process (`SessionAlreadyOwnedError`);
   - it dispatches `workspace/session-stop` for the whole deletion set, takes each member's
     deletion reservation, removes stored history descendants-first (the root plus its
     `subagent` and `side` descendants), checks which members are gone, clears their header
     index, Workspace accounts, archive bits and pins, and announces
     `workspace/session-deleted`;
   - a filesystem or registry-update failure is reported as
     `WorkspaceSessionDeleteFailedError`; members that still exist keep their registry state.

   An archived id whose root is already gone is a **ghost** entry: the registry refuses it as
   unknown, and the route clears the derived records idempotently and reports
   `deleted: false` instead of failing.

6. **Idle-live fallback (DSH 0.4.0-rc.1).** DSH 0.4.0-rc.1 keeps an idle live Agent's write
   handle until the Host unloads, so `workspaceRegistry.deleteSession` can refuse an archived
   Session that is not running any work with `SessionAlreadyOwnedError` (capacity/stop timeout
   failures name `WorkspaceSessionReleaseTimeoutError`). The route enters the fallback only
   when the busy error names the requested root **and** this Host has a live Agent for that
   Session. It then re-reads the archived and idle gates, resolves the materialized JSONL
   directory through `sessionPersistence.stat`, validates that the directory is named after
   the Session, is not a link, contains no subdirectory and holds at least one
   `session[.vN].jsonl[.zstd]` file (or is the empty leftover of an interrupted removal),
   and re-reads both gates once more before `rm`. A lock held by another process has no
   in-process live Agent and stays `session-busy`; work that starts again wins and stays
   `session-live`. The fallback removes only the target Session's own directory and then
   runs the derived-record cleanup described under Bookkeeping.

## What is removed, and what is not

Removed with the Session by the registry's deletion:

- its stored history (for the JSONL backend, the Session directory with its
  `session*.jsonl[.zstd]`, write lease and any other file inside that directory);
- the subagent and side-conversation Sessions it created, together with their stored
  history and descendant logs;
- its entry in the durable archive set and pin set;
- its membership in every Workspace that lists it;
- its row (and the rows of deleted descendants) in the current page, through
  `api-session/removed`;
- a 1.x trash copy of *this* Session, if one exists (swept by this plugin after success).

When the idle-live fallback handles the removal instead, it removes only the target Session's
own directory; descendant logs are not part of that fallback, and the idle live Agent stays
in memory in the current Host until DSH restarts holding an unlinked handle.

Not removed:

- ordinary forks of the Session — each keeps its own copied history;
- shared attachments — they live in a content-addressed store other Sessions may cite;
- another Session's 1.x trash copy;
- files outside the Session persistence backend's own artifacts.

## Bookkeeping

The registry owns durable deletion and registry cleanup. After `deleteSession` resolves,
this plugin performs only two idempotent follow-ups, each wrapped separately. A failure is
logged as a warning rather than turned into an error response, because the deletion has
already happened:

1. publish `api-session/removed` for the root and every id the registry reported deleted, so
   the page drops their rows;
2. sweep the legacy 1.x trash copies of the requested Session.

A warning in the Host log names the affected Session and the step that failed. Repeating
the same delete from the UI is a safe way to retry the remaining legacy sweep when the log
is already gone.

The ghost path and the idle-live fallback use the same idempotent steps because no registry
deletion committed them: detach the id from every Workspace that still accounts it, publish
`api-session/removed`, clear the archive bit, and sweep legacy copies. Each step is
separately wrapped.

## Route contract

```
POST /api/dsh-session-archive-delete/delete
content-type: application/json

{ "sessionId": "<id>" }
```

Success:

```json
{ "ok": true, "value": { "sessionId": "<id>", "deleted": true } }
```

`deleted: false` means no directory was removed: the archived root was a ghost (neither live
nor stored), or the fallback found no materialized log, so only the derived bookkeeping was
cleaned up.

Failure:

```json
{ "ok": false, "error": { "code": "...", "message": "...", "details": {} } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `dsh-session-archive-delete/bad-request` | 400 | the body is not JSON |
| `dsh-session-archive-delete/invalid-session` | 200 | `sessionId` missing or not a single safe path segment |
| `dsh-session-archive-delete/not-archived` | 200 | the Session is not archived, or was unarchived mid-flight |
| `dsh-session-archive-delete/session-live` | 200 | the Session still has running work, or the activity providers could not be read |
| `dsh-session-archive-delete/session-busy` | 200 | release timed out, another process holds the deletion lock, or a descendant in the deletion set is busy |
| `dsh-session-archive-delete/delete-unsupported` | 200 | the persistence backend reports `delete: false` (for example SQLite) |
| `dsh-session-archive-delete/subagent-session` | 200 | a subagent root was requested; delete its creator instead |
| `dsh-session-archive-delete/delete-failed` | 200 | the registry refused at the filesystem, lock or registry-update step |

Refusals answer HTTP 200 with `ok: false` so the browser reads one shape; the code is the
contract, and the dialog maps it to the reader's language.

The route is registered with `requestBody: 'buffered'` and lives on the `/api` channel,
which means: normal browser cookie authentication, and exact routes answer a non-owner peer
with 403 before the handler runs. A shared-link peer cannot call it; an API connection
authenticated with the owner token is an owner peer and can. The URL in the browser half is
document-relative (`api/dsh-session-archive-delete/delete`), so a GUI mounted under a prefix
keeps working.

### Batch route

```
POST /api/dsh-session-archive-delete/delete-batch
content-type: application/json
accept: application/json | application/x-ndjson

{ "sessionIds": ["<id>", "..."] }
```

The whole envelope is validated before the first deletion: it must be a JSON object (not an
array or null) with a non-empty array of safe Session ids. One invalid member rejects the batch
with `invalid-session` and touches nothing. Duplicate valid ids are collapsed preserving
first-seen order. A malformed JSON body still gets HTTP 400 `bad-request`; an invalid batch
in streaming mode gets the JSON failure envelope.

**JSON aggregate** (`accept: application/json` or omitted):

```json
{
  "ok": true,
  "value": {
    "results": [
      { "sessionId": "a", "ok": true, "deleted": true },
      { "sessionId": "b", "ok": false, "error": { "code": "dsh-session-archive-delete/session-live", "message": "...", "details": {} } }
    ],
    "deleted": 1,
    "failed": 1
  }
}
```

**NDJSON stream** (`accept: application/x-ndjson`, used by the Workspace UI): status 200,
`content-type: application/x-ndjson; charset=utf-8`, `cache-control: no-store`, one JSON
object per line in requested order. A successful item is
`{ "sessionId": "a", "ok": true, "deleted": true }`; a refusal is the same
`{ "sessionId", "ok": false, "error": {...} }` entry as in `results`. The connection closes
after the final item. Cancelling the response does not roll back an item already in flight;
its own bookkeeping still settles. Cancellation is shared with the stream loop and request
abort signal: before starting each next queued item the loop checks it, so no further
Session is touched. Cancelling a response may release an in-flight item and let that item's
own outcome settle, but a queued item is never started after the cancellation.

Each item runs exactly the same `deleteArchivedSession` core and gates as a single delete.
An expected refusal or an unexpected per-item throw is recorded for that item and the loop
continues. `deleteArchivedSessions(ctx, payload)` is the JSON aggregate core; the route uses
the same validated ids and item loop for streaming. Both routes live on the exact owner-only
`/api` fetch channel described above and accept POST only.

## Legacy 1.x trash sweep

Releases before 2.0.0 moved a deleted Session into
`<DSH_HOME>/_trash/archive-session-delete-<timestamp>/<sessionId>` instead of removing it.
Deleting a Session today removes *that Session's* copies and nothing else:

- only batches whose name starts with `archive-session-delete-`;
- only entries named `<sessionId>` or `<sessionId>-<number>` (1.x suffixed collision twins
  with `-2`, `-3`, …);
- a batch is removed with `rmdir` only once it is empty, and `_trash` itself only once it is
  empty — a foreign entry keeps both.

Other Sessions' copies stay where they are. Clear them by hand when you no longer need them:
`rm -rf ~/.dsh/_trash` (`Remove-Item -Recurse -Force $env:USERPROFILE\.dsh\_trash` on
Windows).

## Internals

`host.js` (Host half):

| Piece | Role |
|---|---|
| `apply(ctx)` | registers the fetch route through `ctx.connection.fetch.register` and owns its lifetime with `ctx.effect` |
| `deleteArchivedSession(ctx, payload)` | the deletion core: gates, registry delegation, ghost cleanup, removal publication and legacy sweep |
| `deleteArchivedSessions(ctx, payload)` | validates/deduplicates a batch and aggregates per-item single-delete results |
| `streamArchivedSessions` | NDJSON `ReadableStream`: emits each item's result line as it settles |
| `sessionHasWork` | reads the activity waterfall; fail-closed |
| `deleteThroughRegistry` | calls `workspaceRegistry.deleteSession`, refusing a runtime without it |
| `isUnknownSessionError` / `deleteFailureCode` | maps native registry errors to route codes |
| `isBusyDeletionError` / `liveAgentOf` | selects the idle-live fallback only for the root and an in-process live Agent |
| `deleteIdleLiveSessionDirectly` | re-checks gates, validates the JSONL directory, removes it and runs derived cleanup |
| `sessionDirectoryOf` / `deleteSessionDirectory` / `holdsSessionLog` | guarded direct fallback directory validation and removal |
| `finalizeGhost` / `finalizeDerivedCleanup` | idempotent derived cleanup for ghost, fallback or registry removal |
| `publishRemoval` / `emitRemoved` | publishes `api-session/removed` for deleted ids |
| `removeLegacyCopies` | the 1.x sweep |
| `detachFromWorkspaces` | removes the id from every Workspace account (ghost/fallback paths) |

`client.js` (browser half) registers these contributions:

| Registration | Purpose |
|---|---|
| `sidebar.workspaces.session.row.action` | the hover trash button |
| `sidebar.session.action` | wide-mode HOC hosting the workspace bridge/portals |
| `contextMenus` contribution | the `…` and right-click menu item |
| `contextMenu.icon` | the trash glyph for the menu row |
| `shell.overlay` (`…confirm`) | the single-session confirmation dialog |
| `shell.overlay` (`…batch-overlay`) | batch confirm, real progress and partial report |

The browser half also binds a `style` element (row button and dialog CSS) and the `zh`/`en`
dictionary through `ctx.locale`; both are removed with the plugin lifetime. Batch state is
in-memory only (selection ids plus the current dialog phase/results) and is cleared with the
plugin lifetime. There is no agent-facing tool, no Host config schema and no persistent UI
storage.

## Troubleshooting

| Symptom | Cause | Action |
|---|---|---|
| No trash button and no menu item | the Session is not archived, or the archived filter hides its row | choose **All conversations (show archived)** or **Archived only** |
| No batch header icon though archived rows exist | sidebar is collapsed to the rail, or the page was loaded before the plugin was installed | expand the sidebar; reload the page once after installing |
| Batch header icon is disabled | no normal idle archived Session is in the summaries yet | wait for the Session list to load or make one archived and idle |
| Installing reports "cannot determine which package was installed" (无法从依赖变更中确定安装了哪一个包) | the bundle is already in the profile, so `pnpm add` left its dependency as it was and the manager's dependency diff named no new package | reload — a directory install is linked, so edits need no reinstall. To force a fresh install, remove the bundle first, then add it again |
| Dialog reports "only archived sessions can be deleted" | the Session was unarchived between opening the menu and confirming | archive it again, or leave it |
| Dialog or failure report says "still has unfinished work" | a turn, subagent, job or scheduled task is running | wait for it to finish, then retry (a failed batch row stays selected) |
| Dialog says the session is busy | another process holds the write lock, or a descendant in the deletion set is busy | close the other process or window and retry; if it persists, restart DSH and retry |
| Dialog says the storage backend does not support deletion | the active Session persistence backend reports `delete: false` (the bundled SQLite backend does) | switch to the bundled JSONL backend; nothing was deleted |
| Dialog says a subagent or side-conversation can only be deleted with its creator | the requested root is a subagent whose creator still exists | delete the creator Session instead |
| The row comes back after a reload | a registry cleanup step failed, so the durable archive entry survived even though the log is gone | the Host log names the failed step; delete the Session again to retry the ghost cleanup |

## Known limitations

- **Web UI only.** There is no agent tool for deleting Sessions.
- **Deletion is final.** No undo, no recovery folder; archiving is the reversible step.
- **Descendants are deleted together.** The Session and the subagent and side-conversation
  Sessions it created are removed together. Ordinary forks keep their own copied history.
  Shared attachments in the content-addressed store are not reclaimed.
- **The backend must support deletion.** Session persistence reports the capability through
  `capabilities().delete`. The bundled JSONL backend supports it; the optional SQLite backend
  reports `delete: false`, so the deletion is refused with a localized explanation and
  nothing is changed.
- **Busy Sessions are refused.** A Session held by another process, or whose running work
  does not release within DSH's `deleteReleaseTimeoutMs`, is refused before any files are
  removed; close the holding process or wait for work to settle and retry.
- **Idle live Agent after fallback.** DSH 0.4.0-rc.1 does not release an idle live Agent's
  writer during registry deletion. After the validated direct fallback the stored directory
  is gone and the row is removed, but that idle Agent remains in the current Host's memory
  holding an unlinked handle until DSH restarts. The fallback covers only the target
  Session's own JSONL directory, not descendants, and is never used for external-process
  locks or running work.
- **Derived data follows backend notifications.** After deletion the backend emits
  `session-persistence/flush`; search and projection caches react to that notification.
  Shared attachments and other Sessions' legacy trash copies are outside the deletion.
- **The archive re-check is not atomic with the registry.** The registry serialises its own
  writes; this route narrows the window with two reads but cannot close it. A last-moment
  unarchive can still lose to a deletion that started first.
- **Localized entries are `en` and `zh`.** Other DSH languages fall back along the locale
  chain.

## Development

```powershell
npm run check   # node --check on both halves
```

The public repository contains only runtime files, public documentation, policy and CI
metadata. Local-only test suites, fixtures, screenshots and design files stay in ignored
directories such as `test/` and `design/` and are never committed or published. See
[AGENTS.md](../AGENTS.md) for the allowlist and release checklist.

CI runs the syntax check on Node 20.11, 22 and 24, rejects tracked local-only paths, and
checks that `npm pack --dry-run` carries every runtime file without local material.
