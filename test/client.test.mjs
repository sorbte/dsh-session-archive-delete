/**
 * Browser-half tests for the dsh-session-archive-delete bundle.
 *
 * `client.js` is a browser artifact, so the test installs the module loader and
 * the few globals the Web page provides, loads the bundle once, and drives the
 * contributions it registers against a fake Client context. React is a
 * stand-in that keeps elements inspectable but runs no effects: these cases
 * cover the contract around the confirmation (what is offered, what is
 * registered, and that no request leaves the page before the user confirms),
 * not the rendered pixels.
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
  let state = { archivedSessionIds: archived }
  const listeners = new Set()
  const ctx = {
    effect: (execute) => { execute() },
    locale: {
      register: () => {},
      bind: () => (key, params) => (params?.title === undefined ? key : `${key}|${params.title}`),
    },
    slots: {
      inject: (_name, factory) => factory(),
      register: (options, component) => {
        slots.push({
          name: options.name,
          key: options.key ?? options.id,
          order: options.order,
          component,
        })
        return () => {}
      },
    },
    workspaces: {
      list: {
        getSnapshot: () => state,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        /**
         * Test hook: replace the archive set and notify, the way the Host's
         * archive frame does.
         * @param ids - the new complete archive set.
         */
        replaceArchived: (ids) => {
          state = { archivedSessionIds: ids }
          for (const listener of listeners) listener()
        },
        /** Test hook: rows currently subscribed. */
        listenerCount: () => listeners.size,
      },
    },
    contextMenus: {
      register: (contribution) => { contributions.push(contribution); return () => {} },
      notify: () => {},
    },
  }
  return ctx
}

/**
 * Minimal React stand-in. Elements keep their props so a case can inspect and
 * fire them; every hook answers from the current render, which is enough for
 * these synchronous, effect-free assertions.
 * @returns the module the bundle's `require('react')` receives.
 */
function createReact() {
  return {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children }),
    // Subscribe for real so a case can prove the row listens to the store, and
    // read the current value in the same render.
    useSyncExternalStore: (subscribe, getSnapshot) => {
      subscribe(() => {})
      return getSnapshot()
    },
    useState: (initial) => [initial, () => {}],
    useEffect: () => {},
    useRef: () => ({ current: null }),
  }
}

/**
 * Load the bundle's factory with the React stand-in and a portal passthrough.
 * @param react - the React stand-in to hand the bundle.
 * @returns the bundle's exported definition.
 */
function createBundle(react = createReact()) {
  return bundle.factory((id) => {
    if (id === 'react') return react
    if (id === 'react-dom') return { createPortal: (node) => node }
    return undefined
  })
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

/**
 * Concatenate the text a stand-in element tree renders.
 * @param node - element, string, or nothing.
 * @returns the visible text, space separated.
 */
function collectText(node) {
  if (node === null || node === undefined) return ''
  if (typeof node === 'string') return node
  if (typeof node === 'number') return String(node)
  return node.children.map(collectText).filter(text => text !== '').join(' ')
}

/** The row strip's registration, as the harness would mount it. */
function rowActionSlot() {
  return slots.find(slot => slot.name === 'sidebar.workspaces.session.row.action')
}

/** The confirmation dialog's registration. */
function overlaySlot() {
  return slots.find(slot => slot.name === 'shell.overlay')
}

/**
 * Dismiss whatever confirmation is open by pressing the mask, exactly as the
 * page does, so a later case never inherits a request.
 * @param overlay - the overlay registration.
 */
function dismissDialog(overlay) {
  const dialog = overlay.component()
  assert.notEqual(dialog, null, 'expected an open confirmation to dismiss')
  dialog.children[0].props.onClick()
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

test('registers the icon, the row button and the overlay dialog', () => {
  const ctx = fakeContext()
  createBundle().apply(ctx)

  assert.deepEqual(slots.map(slot => slot.name).sort(), [
    'contextMenu.icon',
    'shell.overlay',
    'sidebar.workspaces.session.row.action',
  ])
  assert.equal(overlaySlot().key, 'dsh-session-archive-delete.confirm')
  assert.equal(rowActionSlot().key, 'dsh-session-archive-delete.delete-session')
  // After the built-in archive (100) and pin (200): the destructive button is
  // last in the strip.
  assert.equal(rowActionSlot().order, 300)
  // The stylesheet belongs to the plugin lifetime.
  assert.equal(styleParent.dataset.dshPlugin, 'dsh-session-archive-delete')
  assert.match(styleParent.textContent, /\.dsd-dialog\{/)
  assert.match(styleParent.textContent, /\.dsd-row-action\{/)
})

test('the row button is offered only on a row whose Session is archived', () => {
  createBundle().apply(fakeContext(['session-x']))
  const { component } = rowActionSlot()

  const button = component({ sessionId: 'session-x', displayTitle: 'Demo session' })
  assert.equal(button.type, 'button')
  assert.equal(button.props.className, 'dsd-row-action')
  assert.equal(button.props['aria-label'], 'menu.delete')
  assert.equal(typeof button.props.onClick, 'function')
  // 14 px like the strip's neighbours; the menu row keeps the 16 px glyph.
  assert.equal(button.children[0].props.size, 14)

  // A live Session has no menu entry either, so the row must offer nothing.
  assert.equal(component({ sessionId: 'session-y', displayTitle: '' }), null)
})

test('the row button follows the archive set, so an unarchived row loses it', () => {
  const ctx = fakeContext(['session-x'])
  createBundle().apply(ctx)
  const { component } = rowActionSlot()

  assert.notEqual(component({ sessionId: 'session-x', displayTitle: 'Demo session' }), null)
  // The row listens to the archive set; without that it could outlive the
  // archive bit and offer a Host-refused deletion.
  assert.ok(ctx.workspaces.list.listenerCount() >= 1)

  ctx.workspaces.list.replaceArchived([])

  assert.equal(component({ sessionId: 'session-x', displayTitle: 'Demo session' }), null)
})

test('the row button only opens the confirmation, which is the sole sender', () => {
  createBundle().apply(fakeContext(['session-x']))
  const overlay = overlaySlot()
  assert.equal(overlay.component(), null)

  let requested = false
  const originalFetch = globalThis.fetch
  globalThis.fetch = async () => { requested = true; throw new Error('should not run') }
  try {
    rowActionSlot().component({ sessionId: 'session-x', displayTitle: 'Row session' })
      .props.onClick()
  } finally {
    globalThis.fetch = originalFetch
  }

  const dialog = overlay.component()
  assert.notEqual(dialog, null)
  assert.match(collectText(dialog), /confirm\.desc\|Row session/)
  assert.equal(requested, false)

  dismissDialog(overlay)
  assert.equal(overlay.component(), null)
})

test('choosing the menu row sends nothing by itself', async () => {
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
  // Both entry points share one confirmation; close it so each case starts clean.
  assert.notEqual(overlaySlot().component(), null)
  dismissDialog(overlaySlot())
})

test('the overlay entry is a component, so the dialog is the only surface that can confirm', () => {
  const ctx = fakeContext()
  createBundle().apply(ctx)

  const overlay = slots.find(slot => slot.name === 'shell.overlay')
  assert.equal(typeof overlay.component, 'function')
  // Neither entry point references the endpoint: only the dialog posts.
  const [contribution] = contributions
  assert.equal(String(contribution.resolve).includes('api/'), false)
  assert.equal(String(rowActionSlot().component).includes('api/'), false)
})
