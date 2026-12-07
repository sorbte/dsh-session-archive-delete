# dsh-session-archive-delete

**Delete archived Sessions in DeepSeek Harness — permanently, after a confirmation styled to
match the harness's own modal.**

[![ci](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml/badge.svg)](https://github.com/sorbte/dsh-session-archive-delete/actions/workflows/ci.yml)
[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[中文说明](README.zh.md)

A DeepSeek Harness (DSH) bundle that adds one action — **Delete session** — to a Session's
`…` menu. The action is offered **only for archived Sessions**. After a confirmation it
permanently deletes the Session's stored log and every reference to it, so the sidebar row
disappears immediately.

The plugin is a local bundle: a Host half (`host.js`), a browser half (`client.js`),
and the bundle patch that mounts them.

## Behaviour

- **Archived only, on both sides.** The browser checks the archive set before rendering
  the row; the Host refuses a Session that is not archived. An unarchived Session has no
  delete entry at all.
- **Confirmed in a dialog, then permanent.** Choosing the row opens a centred confirmation
  styled and measured like the harness's own Modal: the title names the consequence, the
  body adds what is *not* deleted, and the destructive action is the dialog's filled
  primary button. Cancel, Escape, the close button and a click on the mask back out while
  no deletion is in flight. The deletion then removes the log directory — nothing is kept
  for recovery, so archive a Session instead while you may still want it back.
- **No dangling references.** The action detaches the Session from its workspace, clears
  its archive bit, and publishes `api-session/removed` so the current page drops the row.
  A ghost archive entry whose log is already gone is cleaned the same way.
- **No restart needed.** A Session whose log another handle still holds open does not block
  deletion: DSH opens logs with delete sharing, so the recursive delete unlinks the log
  beneath the open handle. Only a Session that still has running work is refused, with a
  retry message.
- **Its own 1.x trash copy goes too.** If a 1.x release had already moved this Session's
  directory into `<DSH_HOME>/_trash/archive-session-delete-*`, that copy is removed with
  it. Other Sessions' copies stay where they are — the confirmation covers one Session, so
  nothing else is swept. Empty batches (and an empty `_trash`) are dropped along the way.
- **Only the target log is deleted.** Subagent child logs are left in place. Derived
  caches stop being read; nothing else in the session store is touched.

## Requirements

- DeepSeek Harness with the Web UI (the bundle uses the workspace and context-menu
  plugins) — developed against 0.2.2-rc.5.
- Node.js ≥ 20.11 only for the test suite; the plugin itself runs inside DSH.

## Install

**From the app (recommended)**

1. Clone this repository:
   `git clone git@github.com:sorbte/dsh-session-archive-delete.git`
   (or `https://github.com/sorbte/dsh-session-archive-delete.git`).
2. Open **Settings → Plugins → Add plugin** and pick the cloned directory.
3. Enable `dsh-session-archive-delete` if it is not enabled yet.
4. If the menu row does not appear, reload the page once.

**From a shell / automation**

An agent session with the `plugin_manager` tool installs the same directory with its
`install_bundle` action. The profile records a link to this directory, so later edits to
the source take effect on the next reload.

## Usage

1. In the session list open **View options** and choose
   **All conversations (show archived)** or **Archived only**. Archived rows are hidden
   by default, so this step is required.
2. Open the archived Session's `…` menu and choose **Delete session**.
3. Confirm in the dialog. The log is deleted, a success toast reports the outcome, and the
   row disappears. A refused deletion (still running, unreadable, already unarchived) is
   shown inside the dialog instead of closing it.

To keep a Session recoverable, archive it instead: an archived Session keeps its log
until you delete it, and can be restored from the archived filter.

## How it works

The browser half registers a `contextMenus` contribution for the `session` target. It
resolves to one action only while `ctx.workspaces.list` snapshot's `archivedSessionIds`
contains the clicked Session.

The action opens a confirmation dialog rather than posting immediately; its destructive
action posts `{ sessionId }` to the document-relative URL
`api/dsh-session-archive-delete/delete` (`POST /api/dsh-session-archive-delete/delete` on the
Host), so a prefix-mounted GUI keeps working. That is an **exact fetch route** on the
shared `/api` channel, so it is authenticated through the normal browser cookie and
reachable only by an owner peer; other principals are refused before the handler runs.
The Host then re-checks the archive and liveness gates, validates that the resolved
directory is exactly this Session's own directory, and deletes it.

`api-session/removed` is the same event the Session controller publishes when it disposes
a Session, so the page updates through its normal path rather than a private channel.

## Development

```sh
npm test        # Node's built-in test runner; no dependencies to install
npm run check   # syntax checks both halves
```

Layout:

| Path | Purpose |
|---|---|
| `host.js` | Host bundle entry: route registration and the deletion core |
| `client.js` | Browser bundle: menu contribution, confirmation dialog, icon, locale |
| `cordis.patch.yml` | Loader patch that inserts the `dsh-session-archive-delete` row |
| `locale/{en,zh}.json` | Plugin-manager title and description |
| `test/host.test.mjs` | Host test suite against a throwaway DSH home |
| `test/client.test.mjs` | Browser-half tests: menu gate, slot wiring, no request before confirmation |
| `docs/dialog/` | The confirmation dialog's spec: HTML mocks in light and dark, plus `pending` |
| `icon.svg` | Plugin-manager artwork |

The test suite never touches the real session store: every case builds a temporary
`$DSH_HOME`, runs the core against a fake context, and removes the directory afterwards.

## Limitations

- The action lives in the Web UI only; there is no agent tool for deleting Sessions.
- **Deletion is final.** There is no undo beyond archiving first, and no recovery folder.
- **Old 1.x copies of *other* Sessions are left alone.** Only the copy of the Session you
  delete is removed from `_trash`; clear the rest by hand when you no longer need them:
  `rm -rf ~/.dsh/_trash` (`Remove-Item -Recurse -Force $env:USERPROFILE\.dsh\_trash` on
  Windows).
- **Descendant subagent logs are not deleted.** They end up orphaned and unreachable once
  their parent is gone; remove them from the session store manually if you need the space.
- **Attachments are not reclaimed.** They live in a content-addressed store shared across
  Sessions, so deleting one Session cannot remove blobs other Sessions may still cite.
- A deleted Session's projection-cache row can remain until it is overwritten; it is
  read-only derived data and cannot bring the Session back.
- Deleting a subagent Session leaves its parent's catalog row until the page reloads.
- The deletion core supports the current flat JSONL session layout (`<project>/<id>/`
  holding one `session[.vN].jsonl[.zstd]`). A Session directory that gains a subdirectory
  is reported as unreadable rather than deleted.

## License

[MIT](LICENSE)

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
