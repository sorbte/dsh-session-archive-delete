/**
 * Browser half of the "delete archived Session" bundle.
 *
 * Adds one destructive row to the Session menu (the "…" popup and the
 * right-click menu), only while the Session is archived. The row asks the Host
 * endpoint to delete the log and then reports the outcome through the shared
 * menu toast.
 */

window.__ModuleLoader__.load({
  id: 'dsh-session-archive-delete',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dshSessionArchiveDelete'
    // Document-relative so a prefix-mounted Web GUI keeps working: the served
    // index carries `<base href="./">`, and the Desktop page resolves it under
    // its own dsh-app:// origin.
    const ENDPOINT = 'api/dsh-session-archive-delete/delete'
    const ICON_KEY = 'dsh-session-archive-delete.trash'

    const zh = {
      'menu.delete': '删除会话',
      'toast.deleted': '已删除「{title}」',
      'toast.deletedFallback': '已删除会话',
      'toast.failed': '删除失败，请重试',
      'error.notArchived': '只有已归档的会话可以删除',
      'error.sessionLive': '会话还有未结束的工作，请稍后重试',
      'error.unreadable': '会话日志无法读取，未删除',
      'error.failed': '删除失败',
    }
    const en = {
      'menu.delete': 'Delete session',
      'toast.deleted': 'Deleted "{title}"',
      'toast.deletedFallback': 'Session deleted',
      'toast.failed': 'Delete failed. Try again.',
      'error.notArchived': 'Only archived sessions can be deleted',
      'error.sessionLive': 'The session still has unfinished work. Try again in a moment.',
      'error.unreadable': 'The session log could not be read; nothing was deleted',
      'error.failed': 'Delete failed',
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

    /**
     * Map a Host failure code to the reader's language.
     * @param {string | undefined} code - `error.code` from the RPC failure.
     * @param {(key: string) => string} t - namespace translator.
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

    return {
      inject: ['slots', 'contextMenus', 'workspaces', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-session-archive-delete: dictionaries')
        const t = ctx.locale.bind(NS)

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: ICON_KEY,
        }, TrashIcon))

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
              run: async () => {
                let response
                try {
                  response = await fetch(ENDPOINT, {
                    method: 'POST',
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify({ sessionId }),
                    signal: AbortSignal.timeout(15000),
                  })
                } catch (_error) {
                  ctx.contextMenus.notify(t('toast.failed'), false)
                  return
                }
                if (!response.ok) {
                  ctx.contextMenus.notify(t('toast.failed'), false)
                  return
                }
                let outcome
                try {
                  outcome = await response.json()
                } catch (_error) {
                  ctx.contextMenus.notify(t('toast.failed'), false)
                  return
                }
                if (outcome === null || typeof outcome !== 'object' || outcome.ok !== true) {
                  const code = outcome !== null && typeof outcome === 'object' && outcome.error !== undefined
                    ? outcome.error.code
                    : undefined
                  ctx.contextMenus.notify(failureText(code, t), false)
                  return
                }
                ctx.contextMenus.notify(
                  title === '' ? t('toast.deletedFallback') : t('toast.deleted', { title }),
                  true,
                )
              },
            }]
          },
        }), 'dsh-session-archive-delete: session menu')
      },
    }
  },
})
