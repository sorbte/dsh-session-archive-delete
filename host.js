/**
 * Host half of the "delete archived Session" bundle.
 *
 * One authenticated fetch route serves the Session menu item. It refuses a
 * Session that is not archived and a Session the store still holds live, then
 * permanently deletes the Session's own log directory and drops its archive
 * bit, workspace account, and Client-side list row. The Session persistence
 * seam has no deletion API, so removing the directory is the deletion.
 *
 * Nothing is kept for recovery: archiving is the reversible step, deletion is
 * final. Batches written by 1.x releases are swept once the delete succeeds.
 */

import { lstat, readdir, rm, rmdir, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'

/**
 * Exact Fetch route on the shared `/api` channel. Exact routes are reachable
 * only by an owner peer, so the browser page authenticates through the normal
 * Host cookie, and an API or shared-link peer is refused before this code runs.
 */
const ROUTE = '/api/dsh-session-archive-delete/delete'
/** Exact route for deleting several archived Sessions in one ordered batch. */
const BATCH_ROUTE = '/api/dsh-session-archive-delete/delete-batch'
/** Legacy trash folder under the harness home; 1.x moved deleted logs there. */
const LEGACY_TRASH_DIR = '_trash'
/** Stable on-disk batch prefix of that legacy trash folder. */
const LEGACY_TRASH_BATCH = 'archive-session-delete-'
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
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return parsed.response
      return Response.json(await deleteArchivedSession(ctx, parsed.payload))
    },
  }), 'dsh-session-archive-delete: delete route')

  ctx.effect(() => ctx.connection.fetch.register({
    path: BATCH_ROUTE,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async (request) => {
      const parsed = await readJsonBody(request)
      if (!parsed.ok) return parsed.response
      // The Workspace UI asks for NDJSON so it can advance its real progress
      // counter as each independent deletion settles. Other callers keep the
      // compact JSON aggregate below; both modes run the exact same item loop.
      if (request.headers?.get?.('accept')?.includes('application/x-ndjson')) {
        const sessionIds = validateBatchPayload(parsed.payload)
        if (sessionIds === undefined) {
          return Response.json(invalidBatchPayload())
        }
        return streamArchivedSessions(ctx, sessionIds, request.signal)
      }
      return Response.json(await deleteArchivedSessions(ctx, parsed.payload))
    },
  }), 'dsh-session-archive-delete: batch delete route')
}

/**
 * Buffer and parse a JSON request body, preserving the route's historical
 * `400 bad-request` answer for malformed input.
 * @param request - incoming Fetch request.
 * @returns `{ ok: true, payload }` or the response to return immediately.
 */
async function readJsonBody(request) {
  try {
    return { ok: true, payload: await request.json() }
  } catch {
    return {
      ok: false,
      response: Response.json({
        ok: false,
        error: { code: 'dsh-session-archive-delete/bad-request', message: 'the request body is not JSON' },
      }, { status: 400 }),
    }
  }
}

/** Failure returned when the batch envelope itself cannot be trusted. */
function invalidBatchPayload() {
  return failure(
    'dsh-session-archive-delete/invalid-session',
    'the request does not name a valid list of Session ids',
  )
}

/**
 * Validate a batch payload and collapse duplicate ids in first-seen order.
 * The whole envelope is rejected before any deletion when one entry is not a
 * safe Session id, so a malformed request can never partially touch the store.
 * @param payload - raw wire payload `{ sessionIds: string[] }`.
 * @returns unique ids, or undefined when anything in the payload is invalid.
 */
function validateBatchPayload(payload) {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return undefined
  const raw = payload.sessionIds
  if (!Array.isArray(raw) || raw.length === 0) return undefined
  const seen = new Set()
  const unique = []
  for (const sessionId of raw) {
    if (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId)) return undefined
    if (seen.has(sessionId)) continue
    seen.add(sessionId)
    unique.push(sessionId)
  }
  return unique
}

/**
 * Delete several archived Sessions, one after another in first-seen order.
 *
 * Every id runs through exactly the same archive, running-work, ownership and
 * bookkeeping gates as the single delete. A refusal for one Session becomes its
 * own result entry and never rolls back or stops the remaining ids; a truly
 * unexpected throw is contained the same way.
 * @param ctx - Host context; only the services deleteArchivedSession uses.
 * @param payload - wire payload `{ sessionIds: string[] }`.
 * @returns `{ ok: true, value: { results, deleted, failed } }`, or a failure
 *   for an invalid batch envelope.
 */
export async function deleteArchivedSessions(ctx, payload) {
  const sessionIds = validateBatchPayload(payload)
  if (sessionIds === undefined) return invalidBatchPayload()
  const results = []
  let deleted = 0
  let failed = 0
  for (const sessionId of sessionIds) {
    let result
    try {
      result = await deleteArchivedSession(ctx, { sessionId })
    } catch (error) {
      // Expected refusals are already values. An unexpected throw belongs to
      // this Session only; keep the batch response 200 and continue with the
      // rest of the validated ids.
      result = failure('dsh-session-archive-delete/delete-failed', errorMessage(error))
    }
    if (result.ok === true) {
      deleted += 1
      results.push({ sessionId, ok: true, deleted: result.value.deleted })
    } else {
      failed += 1
      results.push({ sessionId, ok: false, error: result.error })
    }
  }
  return { ok: true, value: { results, deleted, failed } }
}

/**
 * Stream one NDJSON result object per Session as soon as it settles. The route
 * has already validated the envelope; errors inside an individual item are
 * normal result lines, not stream failures.
 * @param ctx - Host context.
 * @param sessionIds - validated, deduplicated ids in requested order.
 * @param signal - optional request abort signal, treated as cancellation.
 * @returns a Fetch `Response` carrying newline-delimited result objects.
 */
function streamArchivedSessions(ctx, sessionIds, signal) {
  const encoder = new TextEncoder()
  // Shared with cancel()/abort: a response cancellation stops the loop before
  // it starts another deletion. Only an item already in flight is allowed to
  // settle its own filesystem and bookkeeping work.
  let cancelled = false
  const stop = () => { cancelled = true }
  if (signal?.aborted === true) cancelled = true
  signal?.addEventListener?.('abort', stop, { once: true })
  const stream = new ReadableStream({
    async start(controller) {
      const send = (value) => {
        if (cancelled) return false
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`))
          return true
        } catch {
          cancelled = true
          return false
        }
      }
      for (const sessionId of sessionIds) {
        if (cancelled) break
        let result
        try {
          result = await deleteArchivedSession(ctx, { sessionId })
        } catch (error) {
          result = failure('dsh-session-archive-delete/delete-failed', errorMessage(error))
        }
        // Cancellation landed while this item was already in flight: its
        // bookkeeping above is complete, but do not emit to a closed consumer
        // and do not begin the next queued Session.
        if (cancelled) break
        if (result.ok === true) {
          if (!send({ sessionId, ok: true, deleted: result.value.deleted })) break
        } else {
          if (!send({ sessionId, ok: false, error: result.error })) break
        }
      }
      if (!cancelled) {
        try {
          controller.close()
        } catch {
          // The browser disconnected after the final line.
        }
      }
      signal?.removeEventListener?.('abort', stop)
    },
    cancel() {
      cancelled = true
    },
  })
  return new Response(stream, {
    status: 200,
    headers: {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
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

  let deleted = false
  if (directory !== undefined) {
    // A 1.x trash copy of this Session is deleted alongside it; another
    // Session's copy is never touched.
    const archivedStill = ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)
    if (!archivedStill) {
      return failure('dsh-session-archive-delete/not-archived', `Session '${sessionId}' is no longer archived`)
    }
    try {
      deleted = await deleteSessionDirectory(directory)
    } catch (error) {
      // A recursive delete can fail after it has already unlinked the log: on
      // Windows the directory cannot be removed while another handle still holds
      // the file, and the runtime answers EPERM/ENOTEMPTY. The log is what
      // "deleted" means, so look before turning a finished deletion into an
      // error and leaving the Session listed with its log gone.
      if (await holdsSessionLog(directory)) {
        return failure('dsh-session-archive-delete/delete-failed', errorMessage(error))
      }
      ctx.logger.warn(`dsh-session-archive-delete: deleted the log of '${sessionId}' but could not remove '${directory}'`, error)
      deleted = true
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
  try {
    await removeLegacyCopies(ctx, sessionId)
  } catch (error) {
    ctx.logger.warn('dsh-session-archive-delete: could not clear the legacy trash folder', error)
  }
  return { ok: true, value: { sessionId, deleted } }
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
    // A provider that forgets to pass the list through returns undefined; an
    // unreadable answer is treated as running work, like a throwing provider,
    // because refusing is safer than deleting a log something still writes.
    return !Array.isArray(activity) || activity.length > 0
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
  let info
  try {
    info = await lstat(directory)
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
  // A link would be unlinked while its target survives, so the deletion would
  // report success and leave the log in place.
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error(`refusing to delete '${directory}': it is not a directory this plugin may remove`)
  }
  let entries
  try {
    entries = await readdir(directory, { withFileTypes: true })
  } catch (error) {
    if (isMissing(error)) return undefined
    throw error
  }
  if (entries.some(entry => entry.isDirectory())) {
    throw new Error(`refusing to delete '${directory}': it contains a subdirectory`)
  }
  const files = entries.filter(entry => entry.isFile()).map(entry => entry.name)
  if (files.length > 0 && !files.some(name => SESSION_LOG.test(name))) {
    throw new Error(`refusing to delete '${directory}': it does not hold a Session log`)
  }
  // An empty directory is the leftover of a deletion whose rmdir was refused
  // while another handle still held it; removing it finishes that deletion.
  return directory
}

/**
 * Remove one Session directory for good.
 * The recursive delete also covers a Session the page still has open: the
 * runtime opens logs with delete sharing, so the unlink succeeds and the file
 * disappears from the store while the open handle drains.
 * @param directory - materialized Session directory.
 * @returns true when it was removed, false when it had already vanished.
 */
async function deleteSessionDirectory(directory) {
  if (await missing(directory)) return false
  await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 60 })
  return true
}

/**
 * Whether a Session directory still holds a Session log.
 * A log that is open elsewhere can already be unlinked and answer `EPERM` or
 * `ENOENT` on a stat while still being listed; that file does not keep the
 * Session alive.
 * @param directory - the Session's own directory.
 * @returns true when a log file is still present and readable as a path.
 */
async function holdsSessionLog(directory) {
  let entries
  try {
    entries = await readdir(directory)
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
  for (const name of entries) {
    if (!SESSION_LOG.test(name)) continue
    try {
      await lstat(join(directory, name))
      return true
    } catch (error) {
      if (isMissing(error) || error.code === 'EPERM') continue
      throw error
    }
  }
  return false
}

/**
 * Remove the 1.x trash copies of the Session being deleted.
 * 1.x moved a deleted Session's directory into `<DSH_HOME>/_trash/<batch>/` and
 * left it there. Deleting this Session should not leave its own copies behind,
 * but it must not touch another Session's copy either — the user confirmed only
 * this one. So only entries named after this Session are removed, and a batch
 * (or `_trash` itself) goes away only once it is empty.
 * @param ctx - Host context; only `logger` is used.
 * @param sessionId - validated Session id.
 * @returns how many copies were removed.
 */
export async function removeLegacyCopies(ctx, sessionId) {
  const root = join(dshHome(), LEGACY_TRASH_DIR)
  let batches
  try {
    batches = await readdir(root, { withFileTypes: true })
  } catch (error) {
    if (!isMissing(error)) {
      ctx.logger.warn(`dsh-session-archive-delete: could not read '${root}'`, error)
    }
    return 0
  }
  let removed = 0
  for (const batch of batches) {
    if (!batch.isDirectory() || !batch.name.startsWith(LEGACY_TRASH_BATCH)) continue
    const batchPath = join(root, batch.name)
    let entries
    try {
      entries = await readdir(batchPath)
    } catch (error) {
      ctx.logger.warn(`dsh-session-archive-delete: could not read legacy batch '${batch.name}'`, error)
      continue
    }
    let remaining = entries.length
    for (const name of entries) {
      if (!isLegacyCopyOf(name, sessionId)) continue
      try {
        await rm(join(batchPath, name), { recursive: true, force: true, maxRetries: 3, retryDelay: 40 })
        remaining -= 1
        removed += 1
      } catch (error) {
        ctx.logger.warn(`dsh-session-archive-delete: could not clear legacy copy '${batch.name}/${name}'`, error)
      }
    }
    if (remaining === 0) {
      try {
        // rmdir, not rm: it refuses a directory that gained an entry meanwhile.
        await rmdir(batchPath)
      } catch {
        // Another writer added an entry between the listing and the removal.
      }
    }
  }
  if (removed > 0) {
    // Drop the folder itself once it holds nothing else; a foreign entry keeps it.
    try {
      await rmdir(root)
    } catch {
      // Still populated by something this plugin does not own.
    }
  }
  return removed
}

/**
 * Whether a 1.x trash entry names this Session.
 * 1.x reused the Session id as the directory name inside a per-delete batch, and
 * suffixed a collision twin with `-2`, `-3`, … in the same batch.
 * @param name - one entry inside a legacy batch.
 * @param sessionId - validated Session id.
 * @returns true when the entry is a copy of this Session.
 */
function isLegacyCopyOf(name, sessionId) {
  if (name === sessionId) return true
  if (!name.startsWith(`${sessionId}-`)) return false
  return /^[0-9]+$/.test(name.slice(sessionId.length + 1))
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

/** Whether a filesystem observation means "nothing is there". */
function isMissing(error) {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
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
