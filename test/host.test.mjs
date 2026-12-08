/**
 * Host-side tests for the dsh-session-archive-delete bundle.
 *
 * Every case runs against a throwaway DSH home so the suite never reads or
 * writes the real session store. Run with `npm test` (Node's built-in runner).
 */

import assert from 'node:assert/strict'
import { mkdir, mkdtemp, open, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, test } from 'node:test'

import { apply, deleteArchivedSession } from '../host.js'

const SESSION = 'session-11111111-2222-3333-4444-555555555555'
const INVALID = '../escape'

/** Temp harness home shared by the current test. */
let home
/** DSH_HOME value to restore after the current test. */
let previousHome

beforeEach(async () => {
  previousHome = process.env.DSH_HOME
  home = await mkdtemp(join(tmpdir(), 'dsh-session-archive-delete-'))
  process.env.DSH_HOME = home
})

afterEach(async () => {
  if (previousHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previousHome
  await rm(home, { recursive: true, force: true })
})

/**
 * Materialize one Session directory shaped like the JSONL backend's.
 * @returns the Session directory and its log path.
 */
async function createSession() {
  const directory = join(home, 'sessions', '--project--', SESSION)
  await mkdir(directory, { recursive: true })
  const logPath = join(directory, 'session.v4.jsonl.zstd')
  await writeFile(logPath, 'session-log-bytes')
  await writeFile(join(directory, 'session.lock'), '')
  return { directory, logPath }
}

/**
 * Build the minimal Host context the deletion core consumes.
 * @param options - archive set and the Session log location.
 * @returns the fake context and recorded bookkeeping calls.
 */
function fakeContext({ archived = [SESSION], location } = {}) {
  const calls = { detached: [], unarchived: [], emitted: [], warned: [] }
  const workspace = {
    id: 'workspace-1',
    sessionIds: [SESSION],
    detachSession: async (sessionId) => { calls.detached.push(sessionId) },
  }
  const ctx = {
    workspaceRegistry: {
      archivedSessionIds: archived,
      list: () => [workspace],
      unarchiveSession: async (sessionId) => { calls.unarchived.push(sessionId) },
    },
    sessionPersistence: {
      stat: async (sessionId) => (sessionId === SESSION && location !== undefined
        ? { location: { kind: 'jsonl', path: location } }
        : undefined),
    },
    waterfall: async () => [],
    emit: (name, sessionId) => { calls.emitted.push([name, sessionId]) },
    logger: { warn: (...args) => { calls.warned.push(args) } },
    effect: (execute) => { execute() },
  }
  return { ctx, calls }
}

describe('deleteArchivedSession', () => {
  test('deletes an archived Session and clears its bookkeeping', async () => {
    const { directory } = await createSession()
    const { ctx, calls } = fakeContext({ location: join(directory, 'session.v4.jsonl.zstd') })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.deepEqual(result, { ok: true, value: { sessionId: SESSION, deleted: true } })
    await assert.rejects(stat(directory), { code: 'ENOENT' })
    // Nothing is kept for recovery: a deletion leaves no trash folder behind.
    await assert.rejects(stat(join(home, '_trash')), { code: 'ENOENT' })
    assert.deepEqual(calls.detached, [SESSION])
    assert.deepEqual(calls.unarchived, [SESSION])
    assert.deepEqual(calls.emitted, [['api-session/removed', SESSION]])
  })

  test('refuses a Session that is not archived', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ archived: [], location: logPath })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'dsh-session-archive-delete/not-archived')
    await stat(logPath)
  })

  test('deletes a Session whose log is still held open by another handle', async () => {
    const { directory, logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    // A resident Session keeps its log open. The store should lose the log
    // without a DSH restart: the Node runtime DSH ships opens logs with delete
    // sharing, so the recursive delete unlinks it under the open handle. A
    // runtime that locks the file instead must refuse and leave it in place,
    // never half-delete it.
    const handle = await open(logPath, 'a')
    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })
    // Windows keeps the unlinked file delete-pending until the handle closes,
    // and the directory with it; releasing the handle settles both.
    await handle.close()
    try {
      if (result.ok) {
        assert.equal(result.value.deleted, true)
        await assert.rejects(stat(logPath), { code: 'ENOENT' })
      } else {
        assert.equal(result.error.code, 'dsh-session-archive-delete/delete-failed')
        await stat(logPath)
      }
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  })

  test('refuses a Session that still has running work', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    ctx.waterfall = async () => [{ kind: 'turn', items: [] }]

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/session-live')
    await stat(logPath)
  })

  test('refuses when the activity providers cannot be read', async () => {
    const { logPath } = await createSession()
    const { ctx, calls } = fakeContext({ location: logPath })
    ctx.waterfall = async () => { throw new Error('provider failed') }

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/session-live')
    assert.equal(calls.warned.length, 1)
    await stat(logPath)
  })

  test('re-checks the archive gate after the metadata read', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    const statLog = ctx.sessionPersistence.stat
    ctx.sessionPersistence.stat = async (sessionId) => {
      ctx.workspaceRegistry.archivedSessionIds = []
      return statLog(sessionId)
    }

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/not-archived')
    await stat(logPath)
  })

  test('re-checks running work after the metadata read', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    let calls = 0
    ctx.waterfall = async () => (++calls === 1 ? [] : [{ kind: 'turn', items: [] }])

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/session-live')
    await stat(logPath)
  })

  test('reports an unreadable store without deleting anything', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    ctx.sessionPersistence.stat = async () => {
      throw Object.assign(new Error('corrupt header'), { code: 'EIO' })
    }

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/unreadable')
    await stat(logPath)
  })

  test('tolerates a workspace that cannot be detached', async () => {
    const { logPath } = await createSession()
    const { ctx, calls } = fakeContext({ location: logPath })
    ctx.workspaceRegistry.list = () => [{
      id: 'workspace-1',
      sessionIds: [SESSION],
      detachSession: async () => { throw new Error('locked') },
    }]

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.ok, true)
    assert.equal(calls.warned.length, 1)
  })

  test('rejects an absent or non-object payload', async () => {
    const { ctx } = fakeContext()

    for (const payload of [undefined, null, 'session-id', [SESSION]]) {
      const result = await deleteArchivedSession(ctx, payload)
      assert.equal(result.error.code, 'dsh-session-archive-delete/invalid-session')
    }
  })

  test('tolerates OS junk beside the log', async () => {
    const { logPath } = await createSession()
    await writeFile(join(home, 'sessions', '--project--', SESSION, 'Thumbs.db'), 'junk')
    const { ctx } = fakeContext({ location: logPath })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.ok, true)
    await assert.rejects(
      stat(join(home, 'sessions', '--project--', SESSION, 'Thumbs.db')),
      { code: 'ENOENT' },
    )
    await assert.rejects(stat(logPath), { code: 'ENOENT' })
  })

  test('refuses a directory that contains a subdirectory', async () => {
    const { logPath } = await createSession()
    await mkdir(join(home, 'sessions', '--project--', SESSION, 'nested'))
    const { ctx } = fakeContext({ location: logPath })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/unreadable')
    await stat(join(home, 'sessions', '--project--', SESSION, 'nested'))
  })

  test('refuses a flat layout whose parent is not the Session directory', async () => {
    const project = join(home, 'sessions', '--project--')
    await mkdir(project, { recursive: true })
    const logPath = join(project, `${SESSION}.jsonl`)
    await writeFile(logPath, 'flat-log')
    const { ctx } = fakeContext({ location: logPath })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/unreadable')
    await stat(logPath)
  })

  test('rejects an id that is not a single safe path segment', async () => {
    const { ctx } = fakeContext()

    const result = await deleteArchivedSession(ctx, { sessionId: INVALID })

    assert.equal(result.error.code, 'dsh-session-archive-delete/invalid-session')
  })

  test('clears bookkeeping for an archived ghost whose log is already gone', async () => {
    const { ctx, calls } = fakeContext({ location: undefined })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.deepEqual(result, { ok: true, value: { sessionId: SESSION, deleted: false } })
    assert.deepEqual(calls.unarchived, [SESSION])
    assert.deepEqual(calls.emitted, [['api-session/removed', SESSION]])
  })

  test('removes only this Session’s 1.x trash copies and leaves other Sessions alone', async () => {
    const { logPath } = await createSession()
    const other = 'session-99999999-8888-7777-6666-555555555555'
    // One batch holds both Sessions; a second batch holds this Session again.
    const shared = join(home, '_trash', 'archive-session-delete-20260101-000000')
    await mkdir(join(shared, SESSION), { recursive: true })
    await writeFile(join(shared, SESSION, 'session.v4.jsonl.zstd'), 'old-log')
    await mkdir(join(shared, other), { recursive: true })
    await writeFile(join(shared, other, 'session.v4.jsonl.zstd'), 'other-log')
    const own = join(home, '_trash', 'archive-session-delete-20260102-000000')
    await mkdir(join(own, SESSION), { recursive: true })
    await writeFile(join(own, SESSION, 'session.v4.jsonl.zstd'), 'old-log')
    const foreign = join(home, '_trash', 'another-plugin')
    await mkdir(foreign, { recursive: true })
    await writeFile(join(foreign, 'keep.txt'), 'keep')
    const { ctx } = fakeContext({ location: logPath })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.ok, true)
    // This Session's copies are gone…
    await assert.rejects(stat(join(shared, SESSION)), { code: 'ENOENT' })
    await assert.rejects(stat(own), { code: 'ENOENT' })
    // …the other Session's copy and the foreign folder are untouched…
    await stat(join(shared, other, 'session.v4.jsonl.zstd'))
    await stat(join(foreign, 'keep.txt'))
    // …and `_trash` survives because something still lives in it.
    await stat(join(home, '_trash'))
  })

  test('drops the legacy batch and folder once nothing is left in them', async () => {
    const { logPath } = await createSession()
    const batch = join(home, '_trash', 'archive-session-delete-20260101-000000', SESSION)
    await mkdir(batch, { recursive: true })
    await writeFile(join(batch, 'session.v4.jsonl.zstd'), 'old-log')
    const { ctx } = fakeContext({ location: logPath })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.ok, true)
    await assert.rejects(stat(join(home, '_trash')), { code: 'ENOENT' })
  })

  test('still reports success when clearing the archive bit fails', async () => {
    const { logPath } = await createSession()
    const { ctx, calls } = fakeContext({ location: logPath })
    ctx.workspaceRegistry.unarchiveSession = async () => { throw new Error('disk full') }

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.ok, true)
    assert.equal(calls.warned.length, 1)
  })

  test('treats an unreadable activity answer as running work', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    // A provider that forgets to pass the list through resolves undefined.
    ctx.waterfall = async () => undefined

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/session-live')
    await stat(logPath)
  })

  test('removes the empty directory an interrupted deletion left behind', async () => {
    const directory = join(home, 'sessions', '--project--', SESSION)
    await mkdir(directory, { recursive: true })
    // No log file: a previous delete unlinked it but could not remove the
    // directory while another handle still held it.
    const { ctx, calls } = fakeContext({ location: join(directory, 'session.v4.jsonl.zstd') })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.deepEqual(result, { ok: true, value: { sessionId: SESSION, deleted: true } })
    await assert.rejects(stat(directory), { code: 'ENOENT' })
    assert.deepEqual(calls.unarchived, [SESSION])
  })

  test('refuses a linked Session directory rather than unlinking only the link', async (t) => {
    const outside = join(home, 'outside-session')
    await mkdir(outside, { recursive: true })
    const logPath = join(outside, 'session.v4.jsonl.zstd')
    await writeFile(logPath, 'real-log')
    const directory = join(home, 'sessions', '--project--', SESSION)
    await mkdir(dirname(directory), { recursive: true })
    try {
      await symlink(outside, directory, 'junction')
    } catch (error) {
      t.skip(`this platform cannot create a directory link (${error.code ?? error.message})`)
      return
    }
    const { ctx } = fakeContext({ location: join(directory, 'session.v4.jsonl.zstd') })

    const result = await deleteArchivedSession(ctx, { sessionId: SESSION })

    assert.equal(result.error.code, 'dsh-session-archive-delete/unreadable')
    // The real log and the link both survive: nothing was removed.
    await stat(logPath)
    await stat(directory)
  })
})

describe('apply', () => {
  test('registers the exact owner-only fetch route and parses the request', async () => {
    const { logPath } = await createSession()
    const { ctx } = fakeContext({ location: logPath })
    let route
    ctx.connection = {
      fetch: {
        register: (specification) => {
          route = specification
          return () => {}
        },
      },
    }

    apply(ctx)

    assert.equal(route.path, '/api/dsh-session-archive-delete/delete')
    assert.deepEqual(route.methods, ['POST'])
    assert.equal(route.requestBody, 'buffered')
    const response = await route.fetch(new Request('http://host/api/dsh-session-archive-delete/delete', {
      method: 'POST',
      body: JSON.stringify({ sessionId: SESSION }),
    }))
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true, value: { sessionId: SESSION, deleted: true } })
  })

  test('rejects a body that is not JSON without touching the store', async () => {
    const { ctx } = fakeContext()
    let route
    ctx.connection = { fetch: { register: (specification) => { route = specification; return () => {} } } }

    apply(ctx)

    const response = await route.fetch(new Request('http://host/api/dsh-session-archive-delete/delete', {
      method: 'POST',
      body: 'not json',
    }))
    assert.equal(response.status, 400)
    assert.equal((await response.json()).error.code, 'dsh-session-archive-delete/bad-request')
  })
})
