/**
 * Host half of the "delete archived Session" bundle.
 *
 * One authenticated fetch route serves the Session menu item. It refuses a
 * Session that is not archived and a Session the store still holds live, then
 * hands the permanent deletion to DSH 0.4.0's Workspace registry
 * (`workspaceRegistry.deleteSession`). The registry stops the live holders,
 * takes every member's write lock, removes the stored history (the Session and
 * its subagent and side-conversation descendants), drops the Workspace
 * account, archive bit and pin, and announces `workspace/session-deleted`.
 *
 * This plugin still owns the archived-only and idle gates, publishes
 * `api-session/removed` for every removed member so the page drops its rows,
 * sweeps legacy 1.x trash copies, and answers the routes and NDJSON stream.
 * DSH 0.4.0-rc.1 keeps an idle live Agent's write handle until Host unload, so
 * an idle Session still resident in this Host makes the registry's deletion
 * reservation fail with `SessionAlreadyOwnedError`. In that one case only,
 * after re-checking the same gates and validating the Session's own JSONL
 * directory, the plugin removes that directory directly and clears its derived
 * records; a Session held by another process is refused.
 *
 * Nothing is kept for recovery: archiving is the reversible step, deletion is
 * final.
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
/** Session ids are single safe wire tokens; anything else never reaches the store. */
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/
/** One canonical generation file inside a Session directory. */
const SESSION_LOG = /^session(\.[A-Za-z0-9_.-]+)?\.jsonl(\.zstd)?$/

/** Services the deletion core and the routes need. */
export const inject = ['connection', 'sessionPersistence', 'workspaceRegistry']

/**
 * Register the endpoint; removal is owned by the plugin fiber.
 * @param ctx - Host context carrying the Connection and Workspace registry.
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
 * Every id runs through exactly the same archive, running-work and registry
 * deletion gates as the single delete. A refusal for one Session becomes its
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
  // settle its own registry and bookkeeping work.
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
        // registry work above is complete, but do not emit to a closed consumer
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

  // Re-read both gates immediately before handing the deletion to the registry:
  // an unarchive or newly started work that landed while the gates were being
  // read must win over this deletion. Every refusal precedes the first write.
  if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    return failure('dsh-session-archive-delete/not-archived', `Session '${sessionId}' is no longer archived`)
  }
  if (await sessionHasWork(ctx, sessionId)) {
    return failure('dsh-session-archive-delete/session-live', `Session '${sessionId}' has work running again; try later`)
  }

  let deletedIds
  try {
    deletedIds = await deleteThroughRegistry(ctx, sessionId)
  } catch (error) {
    // An archived id whose live and stored root are both gone is a ghost entry
    // left by a crash or a manual removal. The registry refuses it as unknown;
    // clean the derived records the same idempotent way as a real deletion.
    if (isUnknownSessionError(error, sessionId)) {
      return finalizeGhost(ctx, sessionId)
    }
    // DSH 0.4.0-rc.1 keeps an idle live Agent's write handle, so the registry
    // reservation refuses a Session that is not running any work. When this
    // Host itself still holds that idle Agent, re-check both gates and remove
    // the Session's validated JSONL directory directly. A Session busy for any
    // other reason (for example another process) stays a session-busy refusal.
    if (isBusyDeletionError(error, sessionId) && liveAgentOf(ctx, sessionId) !== undefined) {
      return deleteIdleLiveSessionDirectly(ctx, sessionId)
    }
    return failure(deleteFailureCode(error), errorMessage(error))
  }

  // The registry committed the deletion: stored history and every registry
  // reference are gone. The steps below are idempotent and separately wrapped;
  // a failure there must not turn a completed deletion into an error response.
  await publishRemoval(ctx, sessionId, deletedIds)
  await sweepLegacyCopies(ctx, sessionId)
  return { ok: true, value: { sessionId, deleted: true } }
}

/**
 * Hand the permanent deletion to the DSH 0.4.0 Workspace registry. The registry
 * stops the Session's live holders, takes the deletion reservations (write
 * locks), removes the stored history descendants-first, clears the Workspace
 * accounts, archive bit and pin, and announces `workspace/session-deleted`.
 * @param ctx - Host context with the Workspace registry.
 * @param sessionId - validated Session id.
 * @returns the deleted ids, root first, as reported by the registry.
 */
async function deleteThroughRegistry(ctx, sessionId) {
  const registry = ctx.workspaceRegistry
  if (typeof registry.deleteSession !== 'function') {
    throw new Error('this DSH runtime does not provide workspaceRegistry.deleteSession; DeepSeek Harness 0.4.0 or newer is required')
  }
  const ids = await registry.deleteSession(sessionId)
  return Array.isArray(ids) ? ids : [sessionId]
}

/**
 * Whether a registry refusal means the archived Session has neither a live nor
 * a stored root any more (a ghost archive entry).
 * @param error - thrown value from `workspaceRegistry.deleteSession`.
 * @param sessionId - the Session this request named.
 * @returns true when the registry reported the named root as unknown.
 */
function isUnknownSessionError(error, sessionId) {
  return error instanceof Error
    && error.name === 'WorkspaceUnknownSessionError'
    && (error.sessionId === undefined || error.sessionId === sessionId)
}

/**
 * Map a registry deletion failure to the route's stable error code.
 * @param error - thrown value from `workspaceRegistry.deleteSession`.
 * @returns the plugin error code the browser localizes.
 */
function deleteFailureCode(error) {
  if (!(error instanceof Error)) return 'dsh-session-archive-delete/delete-failed'
  switch (error.name) {
    case 'WorkspaceSessionDeleteOriginError':
      return 'dsh-session-archive-delete/subagent-session'
    case 'WorkspaceSessionDeleteUnsupportedError':
      return 'dsh-session-archive-delete/delete-unsupported'
    case 'WorkspaceSessionReleaseTimeoutError':
    case 'SessionAlreadyOwnedError':
      return 'dsh-session-archive-delete/session-busy'
    default:
      return 'dsh-session-archive-delete/delete-failed'
  }
}

/**
 * Whether a registry deletion failure means the deletion reservation could not
 * be taken because the Session still has a live writer or stop did not settle.
 * @param error - thrown value from `workspaceRegistry.deleteSession`.
 * @param sessionId - the requested root Session id.
 * @returns true when the error names the root as busy.
 */
function isBusyDeletionError(error, sessionId) {
  return error instanceof Error
    && (error.name === 'WorkspaceSessionReleaseTimeoutError' || error.name === 'SessionAlreadyOwnedError')
    && (error.sessionId === undefined || error.sessionId === sessionId)
}

/**
 * Read the live Agent for a Session from this Host without requiring the agents
 * service to be composed: the fallback only applies when this Host itself holds
 * the idle writer. A missing service or lookup answers undefined.
 * @param ctx - Host context.
 * @param sessionId - validated Session id.
 * @returns the live Agent, when this Host has one for the Session.
 */
function liveAgentOf(ctx, sessionId) {
  try {
    const agents = typeof ctx.get === 'function' ? ctx.get('agents') : ctx.agents
    return agents !== null && agents !== undefined && typeof agents.get === 'function'
      ? agents.get(sessionId)
      : undefined
  } catch {
    return undefined
  }
}

/**
 * Remove an archived, idle Session whose only blocker is the idle live Agent
 * this Host keeps resident (DSH 0.4.0-rc.1). Both gates are re-read before any
 * filesystem write. The directory must be the Session's own safe JSONL
 * directory; the same derived cleanup as a ghost deletion then runs, with the
 * returned `deleted` flag saying whether the directory was actually removed.
 * @param ctx - Host context carrying sessionPersistence and workspaceRegistry.
 * @param sessionId - validated Session id.
 * @returns a successful deletion result, or a refusal in the route shape.
 */
async function deleteIdleLiveSessionDirectly(ctx, sessionId) {
  if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    return failure('dsh-session-archive-delete/not-archived', `Session '${sessionId}' is no longer archived`)
  }
  if (await sessionHasWork(ctx, sessionId)) {
    return failure('dsh-session-archive-delete/session-live', `Session '${sessionId}' has work running again; try later`)
  }

  let directory
  try {
    directory = await sessionDirectoryOf(ctx, sessionId)
  } catch (error) {
    return failure('dsh-session-archive-delete/delete-failed', errorMessage(error))
  }

  // Re-read the gates immediately before the fallback write: an unarchive or
  // newly started work that landed during the metadata read must win.
  if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
    return failure('dsh-session-archive-delete/not-archived', `Session '${sessionId}' is no longer archived`)
  }
  if (await sessionHasWork(ctx, sessionId)) {
    return failure('dsh-session-archive-delete/session-live', `Session '${sessionId}' has work running again; try later`)
  }

  let deleted = false
  if (directory !== undefined) {
    try {
      deleted = await deleteSessionDirectory(directory)
    } catch (error) {
      // A recursive delete can unlink the log before failing to remove the
      // directory while the live Agent still holds a handle. The log is what
      // "deleted" means; look before turning a finished deletion into an error.
      if (await holdsSessionLog(directory)) {
        return failure('dsh-session-archive-delete/delete-failed', errorMessage(error))
      }
      ctx.logger.warn(`dsh-session-archive-delete: deleted the log of '${sessionId}' but could not remove '${directory}'`, error)
      deleted = true
    }
  }

  return finalizeDerivedCleanup(ctx, sessionId, deleted)
}

/**
 * Finish a ghost deletion after the registry refused an unknown root: its log
 * is already gone, so only the derived records remain. Each step is idempotent
 * and separately wrapped; a failure is logged instead of turning the cleanup
 * into an error response.
 * @param ctx - Host context.
 * @param sessionId - validated Session id.
 * @returns a successful result with `deleted: false`.
 */
async function finalizeGhost(ctx, sessionId) {
  return finalizeDerivedCleanup(ctx, sessionId, false)
}

/**
 * Clear the derived records of a Session whose history was already removed by
 * the direct fallback or was already absent (ghost). Each step is idempotent
 * and separately wrapped; a failure is logged instead of turning completed
 * cleanup into an error response.
 * @param ctx - Host context.
 * @param sessionId - validated Session id.
 * @param deleted - whether the directory was removed by the caller.
 * @returns a successful result carrying `deleted`.
 */
async function finalizeDerivedCleanup(ctx, sessionId, deleted) {
  try {
    await detachFromWorkspaces(ctx, sessionId)
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: could not detach '${sessionId}' from its workspace`, error)
  }
  emitRemoved(ctx, sessionId)
  try {
    await ctx.workspaceRegistry.unarchiveSession(sessionId)
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: deleted '${sessionId}' but could not remove its archive bit`, error)
  }
  await sweepLegacyCopies(ctx, sessionId)
  return { ok: true, value: { sessionId, deleted } }
}

/**
 * Publish `api-session/removed` for every id the registry deleted so the page
 * drops their rows. The root is always published; descendants reported by the
 * registry are published too.
 * @param ctx - Host context.
 * @param sessionId - the requested root id.
 * @param deletedIds - ids returned by `workspaceRegistry.deleteSession`.
 * @returns resolution after each emission attempt.
 */
async function publishRemoval(ctx, sessionId, deletedIds) {
  const removed = []
  for (const id of deletedIds) {
    if (typeof id === 'string' && id.length > 0 && !removed.includes(id)) removed.push(id)
  }
  if (!removed.includes(sessionId)) removed.unshift(sessionId)
  for (const id of removed) emitRemoved(ctx, id)
}

/**
 * Emit one removal notification, containing a failure so a completed deletion
 * never becomes an error response.
 * @param ctx - Host context.
 * @param sessionId - removed Session id.
 */
function emitRemoved(ctx, sessionId) {
  try {
    ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    ctx.logger.warn(`dsh-session-archive-delete: could not publish the removal of '${sessionId}'`, error)
  }
}

/**
 * Sweep the legacy 1.x trash copies of a Session, containing any failure.
 * @param ctx - Host context; only `logger` is used.
 * @param sessionId - validated Session id.
 */
async function sweepLegacyCopies(ctx, sessionId) {
  try {
    await removeLegacyCopies(ctx, sessionId)
  } catch (error) {
    ctx.logger.warn('dsh-session-archive-delete: could not clear the legacy trash folder', error)
  }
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
 * Resolve the Session-owned JSONL directory the persistence backend
 * materialized for the direct fallback. The directory must be named exactly
 * after the Session, must not be a link, must hold at least one Session log,
 * and must contain no subdirectory.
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
  const location = snapshot?.location
  if (location === undefined) return undefined
  if (location.kind !== 'jsonl' || typeof location.path !== 'string' || location.path.length === 0) {
    throw new Error(`refusing to remove '${sessionId}' directly: it has no JSONL Session directory`)
  }
  const directory = dirname(location.path)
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
  // An empty directory is the leftover of an interrupted deletion; removing it
  // finishes that deletion.
  return directory
}

/**
 * Remove one Session directory for good.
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
 * Detach the id from every project that still accounts it (ghost cleanup only;
 * a successful registry deletion already clears every membership).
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
