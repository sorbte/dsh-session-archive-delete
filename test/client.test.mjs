/**
 * Browser-half tests for the dsh-session-archive-delete bundle.
 *
 * `client.js` is a browser artifact, so the test installs the module loader and
 * the few globals the Web page provides, loads the bundle once, and drives the
 * contribution it registers against a fake Client context. Nothing is rendered:
 * the confirmation is a React component, and these cases cover the contract
 * around it (what is offered, what is registered, and that no request leaves the
 * page before the user confirms).
 */

import assert from 'node:assert/strict'
import { test } from 'node:test'

/** Bundle definition captured from the module loader. */
let bundle
/** Context-menu contributions the bundle registered. */
let contributions
/** Slot registrations the bundle made. */
let slots
/** Parent node of the injected dialog stylesheet. */
let styleParent

globalThis.document = {
  head: { append(node) { styleParent = node } },
  createElement: () => ({ dataset: {}, textContent: '', remove() { styleParent = null } }),
  addEventListener() {},
  removeEventListener() {},
  activeElement: null,
}
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      bundle = definition
    },
  },
}
await import('../client.js')

/**
 * Build the Client bundle's context with the services its `apply` touches.
 * @param archived - Session ids the workspace snapshot reports as archived.
 * @returns the fake context.
 */
function fakeContext(archived = ['session-x']) {
  contributions = []
  slots = []
  const ctx = {
    effect: (execute) => { execute() },
    locale: {
      register: () => {},
      bind: () => (key, params) => (params?.title === undefined ? key : `${key}|${params.title}`),
    },
    slots: {
      inject: (_name, factory) => factory(),
      register: (options, component) => {
        slots.push({ name: options.name, key: options.key ?? options.id, component })
        return () => {}
      },
    },
    workspaces: { list: { getSnapshot: () => ({ archivedSessionIds: archived }) } },
    contextMenus: {
      register: (contribution) => { contributions.push(contribution); return () => {} },
      notify: () => {},
    },
  }
  return ctx
}

/** Load the bundle's factory with a minimal React stand-in. */
function createBundle() {
  return bundle.factory((id) => (id === 'react' ? {
    createElement: () => null,
    useSyncExternalStore: () => null,
    useState: () => [null, () => {}],
    useEffect: () => {},
    useRef: () => ({ current: null }),
  } : undefined))
}

/**
 * Resolve the bundle's single contribution for one Session.
 * @param ctx - fake Client context already applied.
 * @param sessionId - clicked Session.
 * @returns resolved actions.
 */
async function resolveActions(ctx, sessionId = 'session-x') {
  const contribution = contributions[0]
  return contribution.resolve({
    kind: 'session',
    sessionId,
    displayTitle: 'Demo session',
  }, new AbortController().signal)
}

test('offers the row only for an archived Session', async () => {
  const open = fakeContext(['session-x'])
  createBundle().apply(open)
  assert.equal(contributions.length, 1)
  const [action] = await resolveActions(open)
  assert.equal(action.id, 'delete-session')
  assert.equal(action.label, 'menu.delete')
  assert.deepEqual(action.icon, { key: 'dsh-session-archive-delete.trash' })
  assert.equal(action.danger, true)
  assert.equal(action.separatorBefore, true)
  assert.equal(action.afterContent, true)
  assert.equal(typeof action.run, 'function')

  const closed = fakeContext([])
  createBundle().apply(closed)
  assert.deepEqual(await resolveActions(closed), [])
})

test('registers the icon and the overlay dialog', () => {
  const ctx = fakeContext()
  createBundle().apply(ctx)

  assert.deepEqual(slots.map(slot => slot.name).sort(), ['contextMenu.icon', 'shell.overlay'])
  assert.equal(slots.find(slot => slot.name === 'shell.overlay').key, 'dsh-session-archive-delete.confirm')
  // The stylesheet belongs to the plugin lifetime.
  assert.equal(styleParent.dataset.dshPlugin, 'dsh-session-archive-delete')
  assert.match(styleParent.textContent, /\.dsd-dialog\{/)
})

test('choosing the row sends nothing by itself', async () => {
  const ctx = fakeContext()
  createBundle().apply(ctx)
  const [action] = await resolveActions(ctx)

  let requested = false
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => { requested = true; throw new Error('should not run') }
  try {
    await action.run()
  } finally {
    globalThis.fetch = originalFetch
  }

  assert.equal(requested, false)
})

test('the overlay entry is a component, so the dialog is the only surface that can confirm', () => {
  const ctx = fakeContext()
  createBundle().apply(ctx)

  const overlay = slots.find(slot => slot.name === 'shell.overlay')
  assert.equal(typeof overlay.component, 'function')
  // The menu action only stores the request; nothing in it references the endpoint.
  const [contribution] = contributions
  assert.equal(String(contribution.resolve).includes('api/'), false)
})
