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

The dialog is described by [docs/dialog/confirm-light.html](dialog/confirm-light.html) and
[docs/dialog/confirm-dark.html](dialog/confirm-dark.html); both are the spec, not the code.

## Deletion gates

A deletion passes these in order. Every refusal leaves the Session untouched.

1. **Payload shape** — `sessionId` must be a string matching
   `^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$`. Anything else never reaches the filesystem.
2. **Archived** — the id must be in `workspaceRegistry.archivedSessionIds`. This is the same
   set the browser gates on, so an unarchived Session has no entry, and the route refuses it.
3. **Idle** — the composed activity providers (`workspace/session-activity` waterfall) must
   report no running work: no turn in progress, no subagent, no background job, no scheduled
   task. A provider that throws, or that answers with no list, is treated as running work, so
   a broken provider refuses the deletion instead of allowing it.
4. **Directory resolution** — `sessionPersistence.stat(sessionId)` supplies the materialized
   log location. An absent log is a **ghost** archive entry: the deletion still clears the
   bookkeeping and reports `deleted: false`.
5. **Ownership and shape** — the resolved directory must be named exactly after the Session,
   must not be a link, must hold at least one `session[.vN].jsonl[.zstd]` file, and must
   contain no subdirectory. A flat-layout project directory or a filesystem root is refused.
   An empty directory is accepted: it is the leftover of an interrupted deletion, and removing
   it finishes that deletion.
6. **Re-check** — the archive bit and the activity providers are read again immediately
   before `rm`, so an unarchive or a newly started turn that landed meanwhile wins.

## What is removed, and what is not

Removed with the Session:

- its log directory — `session*.jsonl`, `session*.jsonl.zstd`, the write lease, and any other
  file inside that one directory;
- its entry in the durable archive set;
- its membership in every Workspace that still lists it;
- its row in the current page, through `api-session/removed`;
- a 1.x trash copy of *this* Session, if one exists (see below).

Not removed:

- descendant subagent Session logs — they become orphaned and unreachable;
- attachments — they live in a shared content-addressed store other Sessions may cite;
- another Session's 1.x trash copy;
- projection-cache rows — read-only derived data that cannot bring the Session back.

## Bookkeeping

The log is deleted first; everything after it is idempotent, so a retried request finishes
whatever an interrupted one left behind. Each step is wrapped separately and a failure is
logged as a warning rather than turned into an error response, because the deletion has
already happened:

1. detach the id from every Workspace that still accounts it;
2. publish `api-session/removed` so the page drops the row;
3. clear the archive bit;
4. sweep the legacy trash copies of this Session.

A recursive delete that unlinks the log but cannot remove the directory — Windows refuses
while another handle still holds the file — counts as deleted: the leftover directory is
logged, and a later delete of the same Session removes it (an empty Session directory is
accepted, see the gates).

A warning in the Host log names the affected Session and the step that failed. Repeating
the same delete from the UI is a safe way to retry the remaining steps when the log is
already gone.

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

`deleted: false` means the log directory was already gone and only the bookkeeping was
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
| `dsh-session-archive-delete/unreadable` | 200 | the directory could not be resolved, is not this Session's own directory, is a link, or does not hold one Session log |
| `dsh-session-archive-delete/delete-failed` | 200 | the filesystem refused the removal |

Refusals answer HTTP 200 with `ok: false` so the browser reads one shape; the code is the
contract, and the dialog maps it to the reader's language.

The route is registered with `requestBody: 'buffered'` and lives on the `/api` channel,
which means: normal browser cookie authentication, and exact routes answer a non-owner peer
with 403 before the handler runs. A shared-link peer cannot call it; an API connection
authenticated with the owner token is an owner peer and can. The URL in the browser half is
document-relative (`api/dsh-session-archive-delete/delete`), so a GUI mounted under a prefix
keeps working.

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
| `deleteArchivedSession(ctx, payload)` | the deletion core: gates, filesystem, bookkeeping |
| `sessionHasWork` | reads the activity waterfall; fail-closed |
| `sessionDirectoryOf` | resolves and validates the Session's own directory |
| `deleteSessionDirectory` | `rm` with retries; reports whether anything was there |
| `removeLegacyCopies` | the 1.x sweep |
| `detachFromWorkspaces` | removes the id from every Workspace account |

`client.js` (browser half) registers four things and nothing else:

| Registration | Purpose |
|---|---|
| `sidebar.workspaces.session.row.action` | the hover trash button |
| `contextMenus` contribution | the `…` and right-click menu item |
| `contextMenu.icon` | the trash glyph for the menu row |
| `shell.overlay` | the confirmation dialog |

The browser half also binds a `style` element (row button and dialog CSS) and the `zh`/`en`
dictionary through `ctx.locale`; both are removed with the plugin lifetime. There is no
agent-facing tool, no Host config schema, and no state beyond one pending confirmation.

## Troubleshooting

| Symptom | Cause | Action |
|---|---|---|
| No trash button and no menu item | the Session is not archived, or the archived filter hides its row | choose **All conversations (show archived)** or **Archived only** |
| Neither entry appears on an archived row | the plugin was installed while the page was open | reload the page once |
| Installing reports "cannot determine which package was installed" (无法从依赖变更中确定安装了哪一个包) | the bundle is already in the profile, so `pnpm add` left its dependency as it was and the manager's dependency diff named no new package | reload — a directory install is linked, so edits need no reinstall. To force a fresh install, remove the bundle first, then add it again |
| Dialog reports "only archived sessions can be deleted" | the Session was unarchived between opening the menu and confirming | archive it again, or leave it |
| Dialog reports "still has unfinished work" | a turn, subagent, job or scheduled task is running | wait for it to finish, then retry |
| Dialog reports the log could not be read | the Session directory has a subdirectory, is a link, or has no Session log | inspect the directory under the project folder; nothing was deleted |
| The row comes back after a reload | a bookkeeping step failed, so the durable archive entry survived even though the log is gone | the Host log names the failed step; delete the Session again to retry it. Restarting DSH does not clear the archive set |

## Known limitations

- **Web UI only.** There is no agent tool for deleting Sessions.
- **Deletion is final.** No undo, no recovery folder; archiving is the reversible step.
- **A resident Session is an edge case.** Archiving releases the page's reference, so a
  Session is normally not resident when you delete it. If another browser tab still holds it
  open, its handle keeps writing into an unlinked file, and the write lease that lived inside
  the deleted directory is gone. Close that tab, or restart DSH, before deleting.
- **Derived data is not reclaimed.** Subagent logs, attachments, and projection-cache rows
  are outside the deleted directory.
- **The flat JSONL layout is assumed.** A directory that gains a subdirectory is refused
  rather than deleted.
- **The archive re-check is not atomic with the registry.** The registry serialises its own
  writes; this route narrows the window with two reads but cannot close it. A last-moment
  unarchive can still lose to a deletion that started first.
- **Localized entries are `en` and `zh`.** Other DSH languages fall back along the locale
  chain.

## Development

```powershell
npm run check   # node --check on both halves
npm test        # host + client suites, 30 cases, no dependencies
```

`test/host.test.mjs` builds a temporary `$DSH_HOME` and a fake context per case, and removes
the directory afterwards. `test/client.test.mjs` installs the module loader, loads the
bundle once against a React stand-in, and drives the registrations: what is offered for an
archived Session, that the row button follows the archive set, that neither entry posts
before the user confirms, and that the dialog is the only sender.

CI runs both suites on Node 20, 22 and 24 under Linux and Windows, and a packaging job that
checks `npm pack --dry-run` carries every runtime file.
