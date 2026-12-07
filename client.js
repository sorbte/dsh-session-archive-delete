/**
 * Browser half of the "delete archived Session" bundle.
 *
 * Adds one destructive row to the Session menu (the "…" popup and the
 * right-click menu), only while the Session is archived. Choosing it opens a
 * centred confirmation dialog — the same structure and metrics as the harness
 * Modal, with a filled primary action rebound to the error colour — and only
 * its confirmation asks the Host to delete the log.
 */

window.__ModuleLoader__.load({
  id: 'dsh-session-archive-delete',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement

    const NS = 'dshSessionArchiveDelete'
    // Document-relative so a prefix-mounted Web GUI keeps working: the served
    // index carries `<base href="./">`, and the Desktop page resolves it under
    // its own dsh-app:// origin.
    const ENDPOINT = 'api/dsh-session-archive-delete/delete'
    const ICON_KEY = 'dsh-session-archive-delete.trash'
    const OVERLAY_KEY = 'dsh-session-archive-delete.confirm'

    const zh = {
      'menu.delete': '删除会话',
      'confirm.title': '永久删除这个会话？',
      'confirm.desc': '“{title}”的日志会被永久删除，无法恢复。',
      'confirm.descFallback': '这个会话的日志会被永久删除，无法恢复。',
      'confirm.note': '子代理日志与共享附件不受影响。',
      'confirm.pending': '正在删除…',
      'confirm.action': '永久删除',
      'confirm.cancel': '取消',
      'confirm.close': '关闭',
      'toast.deleted': '已删除「{title}」',
      'toast.deletedFallback': '已删除会话',
      'toast.failed': '删除失败，请重试',
      'error.timeout': '删除请求超时，请刷新页面确认结果',
      'error.notArchived': '只有已归档的会话可以删除',
      'error.sessionLive': '会话还有未结束的工作，请稍后重试',
      'error.unreadable': '会话日志无法读取，未删除',
      'error.failed': '删除失败',
    }
    const en = {
      'menu.delete': 'Delete session',
      'confirm.title': 'Delete this session permanently?',
      'confirm.desc': 'The log of "{title}" is deleted permanently. This cannot be undone.',
      'confirm.descFallback': 'This session\'s log is deleted permanently. This cannot be undone.',
      'confirm.note': 'Subagent logs and shared attachments are not affected.',
      'confirm.pending': 'Deleting…',
      'confirm.action': 'Delete permanently',
      'confirm.cancel': 'Cancel',
      'confirm.close': 'Close',
      'toast.deleted': 'Deleted "{title}"',
      'toast.deletedFallback': 'Session deleted',
      'toast.failed': 'Delete failed. Try again.',
      'error.timeout': 'The delete request timed out. Reload the page to confirm the outcome.',
      'error.notArchived': 'Only archived sessions can be deleted',
      'error.sessionLive': 'The session still has unfinished work. Try again in a moment.',
      'error.unreadable': 'The session log could not be read; nothing was deleted',
      'error.failed': 'Delete failed',
    }

    /**
     * Dialog styles: structure and metrics copied from the harness Modal
     * (`._dialog_1ytzq_33`, `._header_1ytzq_71`, `._description_1ytzq_124`,
     * `._body_1ytzq_99`, `._footer_1ytzq_141`) and Button (`._button_1ulci_2`),
     * with the destructive action filled the way the plugin manager's
     * `.dangerButton` rebinds primary to the error colour. Every colour is a
     * runtime `--dsw-*` token, so the dialog follows the active theme.
     */
    const CSS = `
.dsd-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;
  padding:max(24px,var(--dsh-frame-overlay-top,24px)) 24px}
.dsd-mask{position:absolute;inset:var(--dsh-frame-chrome-top,0px) 0 0;
  background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.24));animation:dsd-fade var(--ds-transition-duration,.2s) var(--ds-ease-in-out,ease)}
.dsd-dialog{box-sizing:border-box;position:relative;z-index:1;display:flex;flex-direction:column;gap:20px;
  width:min(380px,100%);padding:0 0 24px;overflow:hidden;border:0;border-radius:var(--dsw-radius-panel,28px);
  background:var(--dsw-alias-bg-layer-2,#fff);box-shadow:var(--dsw-elevation-prominent,0 0 0 .5px rgba(0,0,0,.16));
  animation:dsd-fade var(--ds-transition-duration,.2s) var(--ds-ease-in-out,ease)}
.dsd-dialog:focus{outline:none}
@keyframes dsd-fade{from{opacity:0}}
.dsd-content{display:flex;flex-direction:column;width:100%}
.dsd-header{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:22px 14px 12px 24px}
.dsd-title{margin:0;font-size:16px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-primary,#000)}
.dsd-close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;
  padding:0;border:none;border-radius:var(--dsw-radius-sm,8px);background:transparent;cursor:pointer;
  color:var(--dsw-alias-label-secondary,#666)}
.dsd-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.dsd-description{margin:0;padding:0 24px;font-size:14px;line-height:22px;font-weight:400;
  color:var(--dsw-alias-label-primary,#000)}
.dsd-body{display:flex;flex-direction:column;min-width:0;margin-top:20px;padding:0 24px}
.dsd-note{margin:0;font-size:13px;line-height:20px;color:var(--dsw-alias-label-secondary,#666)}
.dsd-status{margin:0;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary,#666)}
.dsd-error{margin:8px 0 0;font-size:12px;line-height:18px;color:var(--dsw-alias-state-error-primary,#e00)}
.dsd-footer{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:0 24px}
.dsd-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:4px;height:36px;
  padding:0 14px;border:none;border-radius:var(--dsw-radius-md,12px);background:transparent;cursor:pointer;
  box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l3,rgba(0,0,0,.12));
  color:var(--dsw-alias-label-primary,#000);font-family:inherit;font-size:14px;line-height:22px}
.dsd-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.06))}
.dsd-btn:disabled{cursor:not-allowed;opacity:.4}
.dsd-danger{background:var(--dsw-alias-state-error-primary,#e00);
  color:var(--dsw-alias-label-primary-foreground,#fff);box-shadow:none}
.dsd-danger:hover:not(:disabled){background:var(--dsw-alias-state-error-primary,#e00)}
.dsd-btn:focus-visible,.dsd-close:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#369);
  outline-offset:2px}
@media (prefers-reduced-motion:reduce){.dsd-mask,.dsd-dialog{animation:none}}
`

    /** One pending confirmation; the overlay component renders it while set. */
    let pending = null
    const listeners = new Set()

    /**
     * Replace the pending confirmation and wake the overlay.
     * @param {object | null} next - `{ sessionId, title }`, or null to close.
     */
    function setPending(next) {
      pending = next
      for (const listener of listeners) listener()
    }

    /** Subscribe the overlay to the pending confirmation. */
    function subscribePending(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }

    /** Trash glyph sized for one menu row; inherits the row's danger color. */
    function TrashIcon() {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { d: 'M4 7h16' }),
      h('path', { d: 'M9.5 7V5.2c0-.7.6-1.2 1.2-1.2h2.6c.6 0 1.2.5 1.2 1.2V7' }),
      h('path', { d: 'M6.3 7l.9 12.1c.1.8.7 1.4 1.5 1.4h6.6c.8 0 1.4-.6 1.5-1.4L17.7 7' }),
      h('path', { d: 'M10.2 11v6M13.8 11v6' }))
    }

    /** Close glyph of the Modal primitive (14 px inside a 28 px target). */
    function CloseIcon() {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: 14,
        height: 14,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { d: 'M6 6l12 12M18 6L6 18' }))
    }

    /**
     * Map a Host failure code to the reader's language.
     * @param {string | undefined} code - `error.code` from the RPC failure.
     * @param {(key: string, params?: object) => string} t - namespace translator.
     * @returns localized text.
     */
    function failureText(code, t) {
      switch (code) {
        case 'dsh-session-archive-delete/not-archived': return t('error.notArchived')
        case 'dsh-session-archive-delete/session-live': return t('error.sessionLive')
        case 'dsh-session-archive-delete/unreadable': return t('error.unreadable')
        case 'dsh-session-archive-delete/delete-failed': return t('toast.failed')
        default: return t('error.failed')
      }
    }

    /**
     * Ask the Host to delete one Session.
     * Never throws: a failure comes back as its localized reason so the dialog
     * can show it in place and keep the Session on screen.
     * @param {string} sessionId - Session the menu captured.
     * @param {(key: string, params?: object) => string} t - namespace translator.
     * @returns {Promise<{ok: boolean, failure?: string}>} the outcome.
     */
    async function requestDeletion(sessionId, t) {
      let response
      try {
        response = await fetch(ENDPOINT, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
          // A recursive delete of a large log can outlive a short timeout, and a
          // timeout is not proof that nothing happened: keep the window generous
          // and report an unknown outcome rather than a failure.
          signal: AbortSignal.timeout(60000),
        })
      } catch (error) {
        const timedOut = error !== null && typeof error === 'object' && error.name === 'TimeoutError'
        return { ok: false, failure: timedOut ? t('error.timeout') : t('toast.failed') }
      }
      if (!response.ok) return { ok: false, failure: t('toast.failed') }
      let outcome
      try {
        outcome = await response.json()
      } catch (_error) {
        return { ok: false, failure: t('toast.failed') }
      }
      if (outcome === null || typeof outcome !== 'object' || outcome.ok !== true) {
        const code = outcome !== null && typeof outcome === 'object' && outcome.error !== undefined
          ? outcome.error.code
          : undefined
        return { ok: false, failure: failureText(code, t) }
      }
      return { ok: true }
    }

    return {
      inject: ['slots', 'contextMenus', 'workspaces', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-session-archive-delete: dictionaries')
        const t = ctx.locale.bind(NS)

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshPlugin = 'dsh-session-archive-delete'
          style.textContent = CSS
          document.head.append(style)
          return () => { style.remove() }
        }, 'dsh-session-archive-delete: dialog styles')

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: ICON_KEY,
        }, TrashIcon))

        // A bundle that is unloaded and loaded again must not reopen a
        // confirmation the previous lifetime left behind.
        ctx.effect(() => () => {
          pending = null
          listeners.clear()
        }, 'dsh-session-archive-delete: dialog state')

        /** Centred confirmation; renders nothing while no request is pending. */
        function ConfirmDialog() {
          const request = React.useSyncExternalStore(
            subscribePending, () => pending, () => pending,
          )
          const [busy, setBusy] = React.useState(false)
          const [failure, setFailure] = React.useState(null)
          const cancelRef = React.useRef(null)
          const dialogRef = React.useRef(null)
          const restoreRef = React.useRef(null)

          React.useEffect(() => {
            if (request === null) return
            restoreRef.current = document.activeElement
            setBusy(false)
            setFailure(null)
            cancelRef.current?.focus()
            // Focus goes back where it came from when the dialog closes.
            return () => {
              const previous = restoreRef.current
              restoreRef.current = null
              if (previous !== null && typeof previous.focus === 'function') previous.focus()
            }
          }, [request])

          // While the buttons are disabled, the dialog itself keeps focus so it
          // cannot leak into the page behind an aria-modal surface.
          React.useEffect(() => {
            if (busy) dialogRef.current?.focus()
          }, [busy])

          React.useEffect(() => {
            if (request === null) return
            const onKeyDown = (event) => {
              if (event.key === 'Escape' && !busy) {
                event.preventDefault()
                setPending(null)
                return
              }
              if (event.key !== 'Tab') return
              const dialog = dialogRef.current
              if (dialog === null) return
              const focusable = dialog.querySelectorAll('button:not(:disabled)')
              if (focusable.length === 0) {
                // Everything is disabled mid-delete: stay on the dialog.
                event.preventDefault()
                dialog.focus()
                return
              }
              const first = focusable[0]
              const last = focusable[focusable.length - 1]
              if (event.shiftKey && document.activeElement === first) {
                event.preventDefault()
                last.focus()
              } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault()
                first.focus()
              }
            }
            const onFocusIn = (event) => {
              const dialog = dialogRef.current
              if (dialog !== null && !dialog.contains(event.target)) dialog.focus()
            }
            document.addEventListener('keydown', onKeyDown, true)
            document.addEventListener('focusin', onFocusIn, true)
            return () => {
              document.removeEventListener('keydown', onKeyDown, true)
              document.removeEventListener('focusin', onFocusIn, true)
            }
          }, [request, busy])

          if (request === null) return null
          const title = request.title
          const close = () => { if (!busy) setPending(null) }
          const confirm = async () => {
            setBusy(true)
            setFailure(null)
            const outcome = await requestDeletion(request.sessionId, t)
            setBusy(false)
            if (!outcome.ok) {
              setFailure(outcome.failure ?? t('error.failed'))
              return
            }
            setPending(null)
            try {
              ctx.contextMenus.notify(
                title === '' ? t('toast.deletedFallback') : t('toast.deleted', { title }),
                true,
              )
            } catch {
              // The page unloaded while the Host was deleting; the deletion stands.
            }
          }

          return ReactDOM.createPortal(
            h('div', { className: 'dsd-overlay', role: 'presentation' },
            h('div', {
              className: 'dsd-mask',
              'aria-hidden': true,
              onClick: close,
            }),
            h('div', {
              className: 'dsd-dialog',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': t('confirm.title'),
              ref: dialogRef,
              tabIndex: -1,
            },
            h('div', { className: 'dsd-content' },
              h('div', { className: 'dsd-header' },
                h('h2', { className: 'dsd-title' }, t('confirm.title')),
                h('button', {
                  type: 'button',
                  className: 'dsd-close',
                  'aria-label': t('confirm.close'),
                  disabled: busy,
                  onClick: close,
                }, h(CloseIcon))),
              h('p', { className: 'dsd-description' }, title === ''
                ? t('confirm.descFallback')
                : t('confirm.desc', { title })),
              h('div', { className: 'dsd-body' },
                h('p', { className: 'dsd-note' }, t('confirm.note')),
                busy ? h('p', { className: 'dsd-status', role: 'status' }, t('confirm.pending')) : null,
                failure === null ? null : h('p', { className: 'dsd-error', role: 'alert' }, failure))),
            h('div', { className: 'dsd-footer' },
              h('button', {
                type: 'button',
                className: 'dsd-btn',
                disabled: busy,
                onClick: close,
                ref: cancelRef,
              }, t('confirm.cancel')),
              h('button', {
                type: 'button',
                className: 'dsd-btn dsd-danger',
                disabled: busy,
                onClick: confirm,
              }, t('confirm.action'))))),
            document.body,
          )
        }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: OVERLAY_KEY,
        }, ConfirmDialog))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'dsh-session-archive-delete',
          target: 'session',
          order: 700,
          observe: () => [ctx.workspaces.list, ctx.locale],
          resolve: (target) => {
            const archived = ctx.workspaces.list.getSnapshot().archivedSessionIds
            if (!archived.includes(target.sessionId)) return []
            const sessionId = target.sessionId
            const title = typeof target.displayTitle === 'string' ? target.displayTitle.trim() : ''
            return [{
              id: 'delete-session',
              label: t('menu.delete'),
              icon: { key: ICON_KEY },
              danger: true,
              separatorBefore: true,
              afterContent: true,
              // Selecting the row only opens the confirmation; the Host is
              // asked from the dialog's destructive action.
              run: () => { setPending({ sessionId, title }) },
            }]
          },
        }), 'dsh-session-archive-delete: session menu')
      },
    }
  },
})
