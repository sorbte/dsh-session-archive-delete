/**
 * Host half of the "delete archived Session" bundle.
 *
 * One authenticated fetch route serves the Session menu item. It refuses a
 * Session that is not archived and a Session the store still holds live, then
 * moves the Session's own log directory into the harness trash and drops its
 * archive bit, workspace account, and Client-side list row. The Session
 * persistence seam has no deletion API, so the directory move is the deletion.
 */

import { cp, mkdir, readdir, rename, rm, rmdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

/**
 * Exact Fetch route on the shared `/api` channel. Exact routes are reachable
 * only by an owner peer, so the browser page authenticates through the normal
 * Host cookie, and an API or shared-link peer is refused before this code runs.
 */
const ROUTE = '/api/dsh-session-archive-delete/delete'
/** Harness-home child holding moved Session directories. */
const TRASH_DIR = '_trash'
/** Stable on-disk trash batch prefix, kept for existing batches; do not rename. */
const TRASH_BATCH_PREFIX = 'archive-session-delete-'
/** Session ids are single safe wire tokens; anything else never reaches the filesystem. */
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/
/** One canonical generation file inside a Session directory. */
const SESSION_LOG = /^session(\.[A-Za-z0-9_.-]+)?\.jsonl(\.zstd)?$/

/** Services the deletion core and the route need. */
export const inject = ['connection', 'sessionPersistence', 'workspaceRegistry']

/**
 * Register the endpoint; removal is owned by the plugin fiber.
 * @param ctx - Host context carrying the Connection and Session services.
 */
export function apply(ctx) {
  ctx.effect(() => ctx.connection.fetch.register({
    path: ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      let payload
      try {
        payload = await request.json()
      } catch {
        return Response.json({
          ok: false,
          error: { code: 'dsh-session-archive-delete/bad-request', message: 'the request body is not JSON' },
        }, { status: 400 })
      }
      return Response.json(await deleteArchivedSession(ctx, payload))
    },
  }), 'dsh-session-archive-delete: delete route')
}

/**
 * Delete one archived Session.
 * @param ctx - Host context; only the injected services and `emit` are used.
 * @param payload - wire payload `{ sessionId }`.
 * @returns result with the deleted id, or a failure carrying its reason.
 */
export async function deleteArchivedSession(ctx, payload) {
  const sessionId = payload !== null && typeof payload === 'object' ? payload.sessionId : undefined
  if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) {
    return failure('dsh-session-archive-delete/invalid-session', 'the request does not name a valid Session id')
  }
  if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    return failure('dsh-session-archive-delete/not-archived', `Session '${sessionId}' is not archived; only archived Sessions can be deleted`)
  }
  if (await sessionHasWork(ctx, sessionId)) {
    return failure('dsh-session-archive-delete/session-live', `Session '${sessionId}' still has running work`)
  }

  let directory
  try {
    directory = await sessionDirectoryOf(ctx, sessionId)
  } catch (error) {
    return failure('dsh-session-archive-delete/unreadable', errorMessage(error))
  }

  // Re-read both gates immediately before touching the filesystem: an
  // unarchive or newly started work that landed while the metadata read was
  // in flight must win over this deletion.
  if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    return failure('dsh-session-archive-delete/not-archived', `Session '${sessionId}' is no longer archived`)
  }
  if (await sessionHasWork(ctx, sessionId)) {
    return failure('dsh-session-archive-delete/session-live', `Session '${sessionId}' has work running again; try later`)
  }

  let trashed = false
  if (directory !== undefined) {
    try {
      trashed = await moveToTrash(directory) !== undefined
    } catch (error) {
      return failure('dsh-session-archive-delete/delete-failed', errorMessage(error))
    }
  }

  // The log is gone; make every derived view agree. Each step is idempotent, so a
  // retried request finishes whatever a failed step left behind. A reporting
  // failure must not turn a completed deletion into an error response.
  try {
    await detachFromWorkspaces(ctx, sessionId)
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: could not detach '${sessionId}' from its workspace`, error)
  }
  try {
    ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: could not publish the removal of '${sessionId}'`, error)
  }
  try {
    await ctx.workspaceRegistry.unarchiveSession(sessionId)
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: deleted '${sessionId}' but could not clear its archive bit`, error)
  }
  return { ok: true, value: { sessionId, trashed } }
}

/**
 * Ask the composed activity providers whether the Session still runs work.
 * Members are the providers' own activity records; an empty list means idle.
 * A throwing provider is treated as running work: refusing is safer than
 * deleting a log a provider is still writing.
 * @param ctx - Host context.
 * @param sessionId - validated Session id.
 * @returns true when the Session still has running work.
 */
async function sessionHasWork(ctx, sessionId) {
  try {
    const activity = await ctx.waterfall(
      'workspace/session-activity', { sessionId }, () => Promise.resolve([]),
    )
    return Array.isArray(activity) && activity.length > 0
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: could not read the activity of '${sessionId}'`, error)
    return true
  }
}

/**
 * Resolve the Session-owned directory the persistence backend materialized.
 * @param ctx - Host context with `sessionPersistence`.
 * @param sessionId - validated Session id.
 * @returns the directory, or undefined when nothing was materialized.
 */
async function sessionDirectoryOf(ctx, sessionId) {
  let snapshot
  try {
    snapshot = await ctx.sessionPersistence.stat(sessionId)
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
  const location = snapshot?.location?.path
  if (typeof location !== 'string' || location.length === 0) return undefined
  const directory = dirname(location)
  if (directory === dirname(directory) || basename(directory) !== sessionId) {
    // The JSONL backend stores each Session under <project>/<encodeSegment(id)>;
    // every id this endpoint accepts encodes to itself. Anything else would be a
    // project directory in a flat layout or a filesystem root — never this Session.
    throw new Error(`refusing to delete '${directory}': it is not this Session's own directory`)
  }
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
  const files = entries.filter(entry => entry.isFile()).map(entry => entry.name)
  if (entries.some(entry => entry.isDirectory()) || !files.some(name => SESSION_LOG.test(name))) {
    throw new Error(`refusing to delete '${directory}': it does not hold exactly one Session log`)
  }
  return directory
}

/**
 * Move one Session directory under the harness trash so the deletion is recoverable.
 * @param directory - materialized Session directory.
 * @returns the path the directory now occupies, or undefined when it disappeared.
 */
async function moveToTrash(directory) {
  if (await missing(directory)) return undefined
  const root = join(dshHome(), TRASH_DIR, `${TRASH_BATCH_PREFIX}${timestamp()}`)
  await mkdir(root, { recursive: true })
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const target = await unusedPath(root, basename(directory))
    try {
      await rename(directory, target)
      return target
    } catch (error) {
      if (isMissing(error)) return undefined
      if (isCrossDevice(error)) {
        // A configured harness home on another volume cannot be renamed across.
        await cp(directory, target, { recursive: true, preserveTimestamps: true })
        await rm(directory, { recursive: true, force: true })
        return target
      }
      // A resident Session keeps its log open, which forbids renaming the
      // directory on Windows. Moving the files themselves follows the open
      // handle, so the log leaves the Session store without a DSH restart.
      if (isLocked(error)) return moveFilesToTrash(directory, target)
      // Another delete claimed this name first; pick the next free one.
      if (!isCollision(error)) throw error
    }
  }
  throw new Error(`could not find a free trash path for '${directory}'`)
}

/**
 * Move every file of one Session directory into its trash target, then remove
 * the emptied directory. Used when the directory rename is refused because the
 * resident Session still holds a file open; the open handle follows the moved
 * file, so later writes land in the trash instead of recreating the log.
 * @param directory - Session directory to empty.
 * @param target - already-reserved trash directory for this Session.
 * @returns the target directory.
 */
async function moveFilesToTrash(directory, target) {
  await mkdir(target, { recursive: true })
  const moved = []
  try {
    for (const name of await readdir(directory)) {
      await rename(join(directory, name), join(target, name))
      moved.push(name)
    }
    await rmdir(directory)
    return target
  } catch (error) {
    // Roll the moved files back so a failed attempt never splits one log.
    for (const name of moved.reverse()) {
      try {
        await rename(join(target, name), join(directory, name))
      } catch {
        // Best effort: the caller reports the original failure.
      }
    }
    throw error
  }
}

/**
 * Detach the id from every project that still accounts it.
 * @param ctx - Host context with `workspaceRegistry`.
 * @param sessionId - validated Session id.
 */
async function detachFromWorkspaces(ctx, sessionId) {
  for (const workspace of ctx.workspaceRegistry.list()) {
    if (!workspace.sessionIds.includes(sessionId)) continue
    try {
      await workspace.detachSession(sessionId)
    } catch (error) {
      ctx.logger.warn(`dsh-session-archive-delete: could not detach '${sessionId}' from workspace '${workspace.id}'`, error)
    }
  }
}

/** Harness home, defaulting exactly like the launcher does. */
function dshHome() {
  const configured = process.env.DSH_HOME
  return configured !== undefined && configured.trim().length > 0 ? configured : join(homedir(), '.dsh')
}

/** Local `YYYYMMDD-HHmmss`, one trash batch per invocation. */
function timestamp(now = new Date()) {
  const pad = value => String(value).padStart(2, '0')
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`
    + `-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}

/** A free child path, so two deletes in one second cannot collide. */
async function unusedPath(root, name) {
  let candidate = join(root, name)
  for (let index = 2; ; index += 1) {
    try {
      await stat(candidate)
    } catch (error) {
      if (isMissing(error)) return candidate
      throw error
    }
    candidate = join(root, `${name}-${index}`)
  }
}

/** Whether a filesystem observation means "nothing is there". */
function isMissing(error) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/** Whether a directory rename lost a race for its target name. */
function isCollision(error) {
  if (!(error instanceof Error) || !('code' in error)) return false
  return error.code === 'EEXIST' || error.code === 'ENOTEMPTY'
}

/** Whether a directory rename was refused because a resident process holds a file open. */
function isLocked(error) {
  if (!(error instanceof Error) || !('code' in error)) return false
  return error.code === 'EPERM' || error.code === 'EACCES' || error.code === 'EBUSY'
}

/** Whether a rename crossed a filesystem boundary. */
function isCrossDevice(error) {
  return error instanceof Error && 'code' in error && error.code === 'EXDEV'
}

/** Whether a path no longer exists. */
async function missing(path) {
  try {
    await stat(path)
    return false
  } catch (error) {
    if (isMissing(error)) return true
    throw error
  }
}

/** One failure in the route's result shape. */
function failure(code, message) {
  return { ok: false, error: { code, message, details: {} } }
}

/** Readable message for a thrown value. */
function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}
