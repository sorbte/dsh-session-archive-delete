/**
 * Browser half of the "delete archived Session" bundle.
 *
 * Offers the deletion in two places, both only while the Session is archived:
 * one destructive row in the Session menu (the "…" popup and the right-click
 * menu), and one icon button in the row's hover strip beside that trigger, so
 * the usual case does not need the menu at all. Either one opens a centred
 * confirmation dialog — the same structure and metrics as the harness Modal,
 * with its destructive action outlined in the error colour, as the harness
 * draws it — and only its confirmation asks the Host to delete the log.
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
    const BATCH_ENDPOINT = 'api/dsh-session-archive-delete/delete-batch'
    const ICON_KEY = 'dsh-session-archive-delete.trash'
    const OVERLAY_KEY = 'dsh-session-archive-delete.confirm'
    const ROW_ACTION_KEY = 'dsh-session-archive-delete.delete-session'
    const SESSION_ACTION_KEY = 'dsh-session-archive-delete.workspace-batch'
    const BATCH_OVERLAY_KEY = 'dsh-session-archive-delete.batch-overlay'
    const BATCH_TIMEOUT_MS = 300000

    const zh = {
      'menu.delete': '删除会话',
      'confirm.title': '永久删除这个会话？',
      'confirm.desc': '“{title}”的日志会被永久删除，无法恢复。',
      'confirm.descFallback': '这个会话的日志会被永久删除，无法恢复。',
      'confirm.note': '本会话创建的子代理与侧会话日志会一并删除；共享附件不受影响。',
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
      'error.sessionBusy': '会话仍被另一个窗口或进程占用，请关闭后重试',
      'error.unsupported': '当前会话存储后端不支持删除',
      'error.subagent': '子代理或侧会话只能随创建它的会话一起删除',
      'error.failed': '删除失败',
      'error.incomplete': '部分删除结果未能确认，请刷新页面确认后重试',
      'batch.entry': '批量清理已归档会话',
      'selection.toolbar': '批量选择已归档会话',
      'selection.exit': '退出批量选择，不删除任何内容',
      'selection.title': '选择已归档会话',
      'selection.groupAria': '选择工作区“{workspace}”下的全部已归档会话',
      'selection.sessionAria': '选择已归档会话“{title}”',
      'selection.all': '全选',
      'selection.clearAll': '取消全选',
      'selection.selectAllTitle': '选择全部可删除的已归档会话',
      'selection.clearAllTitle': '取消选择全部可删除的会话',
      'selection.selected': '已选择 {count} 个会话',
      'selection.delete': '删除所选',
      'selection.actionLabel': '批量删除操作',
      'selection.running': '运行中',
      'selection.unarchived': '未归档',
      'selection.unavailable': '不可删除',
      'workspace.defaultName': '默认工作区',
      'batch.confirmTitle': '永久删除 {count} 个会话？',
      'batch.confirmDesc': '这 {count} 个会话的日志会被永久删除，无法恢复。',
      'batch.targetList': '将永久删除的会话',
      'batch.deleting': '正在删除…',
      'batch.progress': '删除进度',
      'batch.partialTitle': '有 {count} 个会话未能删除',
      'batch.partialDesc': '已永久删除 {success} 个会话。以下 {failed} 个仍保留在工作区中，可以重试。',
      'batch.partialDescNone': '所选 {failed} 个会话均未被删除，仍保留在工作区中，可以重试。',
      'batch.failureList': '未删除的会话与原因',
      'batch.ungrouped': '未分组',
      'batch.done': '完成',
      'batch.retry': '重试未删除项',
      'batch.failed': '批量删除请求失败，请重试',
      'toast.batchDeleted': '已删除 {count} 个会话',
      'toast.batchDeletedOne': '已删除 1 个会话',
    }
    const en = {
      'menu.delete': 'Delete session',
      'confirm.title': 'Delete this session permanently?',
      'confirm.desc': 'The log of "{title}" is deleted permanently. This cannot be undone.',
      'confirm.descFallback': 'This session\'s log is deleted permanently. This cannot be undone.',
      'confirm.note': 'Subagent and side-conversation logs created by this session are removed with it. Shared attachments are not affected.',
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
      'error.sessionBusy': 'The session is still owned by another window or process. Close it and try again.',
      'error.unsupported': 'The active session storage backend does not support deletion',
      'error.subagent': 'A subagent or side-conversation session can only be deleted together with the session that created it',
      'error.failed': 'Delete failed',
      'error.incomplete': 'Some deletion results could not be confirmed. Reload the page to verify the outcome before retrying.',
      'batch.entry': 'Batch clean up archived sessions',
      'selection.toolbar': 'Select archived sessions for batch deletion',
      'selection.exit': 'Leave batch selection without deleting anything',
      'selection.title': 'Select archived sessions',
      'selection.groupAria': 'Select every archived session in workspace "{workspace}"',
      'selection.sessionAria': 'Select archived session "{title}"',
      'selection.all': 'Select all',
      'selection.clearAll': 'Clear selection',
      'selection.selectAllTitle': 'Select every archived session that can be deleted',
      'selection.clearAllTitle': 'Clear all selected sessions',
      'selection.selected': '{count} selected',
      'selection.delete': 'Delete selected',
      'selection.actionLabel': 'Batch deletion actions',
      'selection.running': 'Running',
      'selection.unarchived': 'Not archived',
      'selection.unavailable': 'Not deletable',
      'workspace.defaultName': 'Default workspace',
      'batch.confirmTitle': 'Delete {count} sessions permanently?',
      'batch.confirmDesc': 'The logs of these {count} sessions are deleted permanently. This cannot be undone.',
      'batch.targetList': 'Sessions to delete permanently',
      'batch.deleting': 'Deleting…',
      'batch.progress': 'Deletion progress',
      'batch.partialTitle': '{count} sessions could not be deleted',
      'batch.partialDesc': 'Permanently deleted {success}. The following {failed} remain in your workspaces and can be retried.',
      'batch.partialDescNone': 'None of the {failed} selected sessions were deleted. They remain in your workspaces and can be retried.',
      'batch.failureList': 'Sessions not deleted and why',
      'batch.ungrouped': 'Ungrouped',
      'batch.done': 'Done',
      'batch.retry': 'Retry failed sessions',
      'batch.failed': 'The batch delete request failed. Try again.',
      'toast.batchDeleted': 'Deleted {count} sessions',
      'toast.batchDeletedOne': 'Deleted 1 session',
    }

    /**
     * Dialog styles: structure and metrics copied from the harness Modal
     * (`._dialog_1ytzq_33`, `._header_1ytzq_71`, `._description_1ytzq_124`,
     * `._body_1ytzq_99`, `._footer_1ytzq_141`) and Button (`._button_1ulci_2`),
     * with the destructive action kept as an outline button whose label reads
     * the error colour — border, hover wash and all other geometry stay the
     * default ones, the way the harness's own stop-and-archive confirmation
     * draws it. Every colour is a
     * runtime `--dsw-*` token, so the dialog follows the active theme.
     *
     * `.dsd-row-action` is the row strip's own button: the 24 px target, the
     * −4 px compensating margins, the radius and the resting grey of the
     * harness row buttons (`._iconButton_*` in ui-workspace's
     * `Rows.module.css`), so the delete icon sits on the same 29 px rhythm as
     * archive and pin. Only the hover colour differs: error red says what the
     * click does before it happens.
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
.dsd-danger{color:var(--dsw-alias-state-error-primary,#e00)}
.dsd-btn:focus-visible,.dsd-close:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#369);
  outline-offset:2px}
@media (prefers-reduced-motion:reduce){.dsd-mask,.dsd-dialog{animation:none}}
.dsd-row-action{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;
  margin:-4px;padding:0;border:none;border-radius:var(--dsw-radius-xs,6px);background:transparent;cursor:pointer;
  color:var(--dsw-alias-label-tertiary,#81858c)}
@media (hover:hover){.dsd-row-action:hover{color:var(--dsw-alias-state-error-primary,#e00)}}
.dsd-row-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#369);outline-offset:-2px}

/* ---------- Workspace-embedded batch selection ----------
   The controls live on exactly the native surfaces they replace or extend:
   a 28 px header icon, a 36 px section-header rhythm bar and a flat dock on
   the sidebar's own background. No floating card, border, shadow or gradient. */
.dsd-header-slot{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px;height:28px}
.dsd-batch-entry{box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;
  width:28px;height:28px;margin:0;padding:0;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;
  color:var(--dsw-alias-label-secondary,#61666b);cursor:pointer}
@media (hover:hover){.dsd-batch-entry:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}}
.dsd-batch-entry:disabled{cursor:not-allowed;opacity:.4}
.dsd-batch-entry:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:-2px}
[data-sidebar-workspace-header]:has(button[aria-expanded="true"]) [data-dsd-entry-host]{display:none}

[data-dsd-selectbar-host]{display:none;flex:none;width:100%}
[data-dsd-selector-host]{display:none;flex:none;width:100%;min-height:0}
[data-dsd-dock-host]{display:none;flex:none;width:100%}
[data-dsd-dock-host][data-dsd-dock-open="true"]{display:block}
/* DSH's native bottom fade is the last child of scrollRegion. The batch dock
   takes the bottom 36 px there, so lift that same native gradient above the
   dock: it once again fades only scrollable Session content into the sidebar
   fill, and returns to bottom:0 as soon as selection ends. */
[data-dsd-native-fade][data-dsd-fade-shift="true"]{bottom:36px!important}
[data-dsd-selecting="true"]>:not([data-dsd-selectbar-host]):not([data-dsd-selector-host]){display:none!important}
[data-dsd-selecting="true"]>[data-dsd-selectbar-host]{display:block}
[data-dsd-selecting="true"]>[data-dsd-selector-host]{display:block}
.dsd-session-action{display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0}

.dsd-selectbar{box-sizing:border-box;display:flex;align-items:center;gap:2px;width:100%;height:36px;margin:0;
  padding:0 1px 0 0;border:0;border-radius:0;background:transparent;color:var(--dsw-alias-label-primary,#0f1115)}
.dsd-selectbar-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:13px;font-weight:400;line-height:20px;color:var(--dsw-alias-label-secondary,#61666b)}
.dsd-icon-action{box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;
  width:28px;height:28px;margin:0;padding:0;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;
  color:var(--dsw-alias-label-secondary,#61666b);cursor:pointer}
@media (hover:hover){.dsd-icon-action:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}}
.dsd-icon-action:disabled{cursor:not-allowed;opacity:.4}
.dsd-icon-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:-2px}
.dsd-text-action{box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;
  height:28px;margin:0;padding:0 8px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;
  color:var(--dsw-alias-label-secondary,#61666b);font-family:inherit;font-size:13px;font-weight:400;line-height:20px;
  white-space:nowrap;cursor:pointer}
@media (hover:hover){.dsd-text-action:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}}
.dsd-text-action[aria-pressed="true"]{color:var(--dsw-alias-label-primary,#0f1115)}
.dsd-text-action:disabled{cursor:not-allowed;opacity:.4}
.dsd-text-action:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:-2px}

/* Flat bottom action row: same sidebar background as the rows above it. */
.dsd-dock{box-sizing:border-box;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;
  height:36px;margin:0;padding:0 0 0 11px;border:0;border-radius:0;background:transparent;box-shadow:none;
  color:var(--dsw-alias-label-secondary,#61666b);animation:dsd-fade .16s var(--ds-ease-in-out,ease) both}
.dsd-dock-count{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-label-secondary,#61666b);font-size:12px;font-weight:400;line-height:20px;
  font-variant-numeric:tabular-nums;letter-spacing:.01em}
.dsd-dock-delete{box-sizing:border-box;flex:none;display:inline-flex;align-items:center;justify-content:center;gap:3px;
  height:28px;margin:0;padding:0 8px 0 6px;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;
  color:var(--dsw-alias-state-error-primary,#c81010);font-family:inherit;font-size:13px;font-weight:500;line-height:20px;
  white-space:nowrap;cursor:pointer;transition:background-color .14s var(--ds-ease-in-out,ease),opacity .14s var(--ds-ease-in-out,ease)}
.dsd-dock-delete .dsd-icon{display:block;flex:none}
@media (hover:hover){.dsd-dock-delete:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}}
.dsd-dock-delete:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active,rgba(38,49,72,.1))}
.dsd-dock-delete:disabled{cursor:not-allowed;opacity:.36}
.dsd-dock-delete:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:-2px}

/* Dedicated archived-only selector. It replaces the native tree/list only
   while selecting, so normal browsing stays React-owned and untouched.
   Workspace rows keep the native drawer gesture: folder at rest, triangle on
   hover/keyboard focus, and clicking the title/icon collapses its children.
   Only the separate checkbox buttons change selection. */
.dsd-picker{box-sizing:border-box;display:flex;flex-direction:column;gap:0;width:100%;max-height:calc(100cqh - 72px);
  padding:2px 2px 16px;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;
  scrollbar-width:thin;scrollbar-color:var(--dsh-scrollbar-thumb,transparent) transparent}
.dsd-picker:focus{outline:none}
.dsd-pick-group{display:flex;flex-direction:column;min-width:0}
.dsd-pick-group+.dsd-pick-group{margin-top:4px}
.dsd-pick-list{display:flex;flex-direction:column;min-width:0;margin-top:2px}
.dsd-pick-list>.dsd-pick-row+.dsd-pick-row{margin-top:2px}
.dsd-pick-row{box-sizing:border-box;display:flex;align-items:center;gap:var(--dsh-sidebar-label-gap,6px);flex:none;width:100%;height:32px;
  margin:0;padding:0 8px;padding-inline-start:calc(var(--dsh-sidebar-row-padding,12px) - var(--dsh-sidebar-paint-inset,3px));
  border:0;border-inline:var(--dsh-sidebar-paint-inset,3px) solid transparent;border-radius:var(--dsw-radius-md,12px);
  background:transparent;background-clip:padding-box;color:var(--dsw-alias-label-primary,#0f1115);
  font-family:inherit;font-size:14px;font-weight:400;line-height:20px;
  -webkit-user-select:none;user-select:none}
.dsd-pick-session{padding-inline-start:calc(var(--dsh-sidebar-row-padding,12px) - var(--dsh-sidebar-paint-inset,3px) + 22px)}
.dsd-pick-session[data-dsd-running="true"]{color:var(--dsw-alias-label-tertiary,#81858c)}
.dsd-pick-toggle{box-sizing:border-box;display:flex;align-items:center;gap:6px;flex:1 1 auto;min-width:0;height:32px;
  margin:0;padding:0;border:0;border-radius:var(--dsw-radius-sm,8px);background:transparent;color:inherit;
  font:inherit;text-align:left;cursor:pointer}
.dsd-pick-toggle:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:-2px}
.dsd-pick-row[data-dsd-check-state="checked"]{
  background-color:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}
@media (hover:hover){
  .dsd-pick-workspace:hover{background-color:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}
  .dsd-pick-session:not([data-dsd-running="true"]):hover{background-color:var(--dsw-alias-interactive-bg-hover,rgba(38,49,72,.06))}
  .dsd-pick-workspace:hover .dsd-pick-folder{display:none}
  .dsd-pick-workspace:hover .dsd-pick-chevron{display:inline-flex}
}
.dsd-pick-toggle:focus-visible .dsd-pick-folder{display:none}
.dsd-pick-toggle:focus-visible .dsd-pick-chevron{display:inline-flex}
.dsd-pick-folder{display:inline-flex;align-items:center;justify-content:center;flex:none;width:16px;height:16px;
  color:var(--dsw-alias-label-tertiary,#81858c)}
.dsd-pick-chevron{display:none;align-items:center;justify-content:center;flex:none;width:16px;height:16px;
  color:var(--dsw-alias-label-caption,#858a91)}
.dsd-pick-arrow{display:block;transition:transform .15s var(--ds-ease-in-out,ease)}
.dsd-pick-toggle[aria-expanded="true"] .dsd-pick-arrow{transform:rotate(90deg)}
.dsd-pick-title{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsd-pick-running{display:inline-flex;align-items:center;flex:none;margin-left:2px;white-space:nowrap;
  font-size:12px;font-weight:400;line-height:18px;color:var(--dsw-alias-state-business-primary,#4176e6)}
.dsd-pick-check{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;flex:none;appearance:none;
  width:16px;height:16px;border:.5px solid var(--dsw-alias-border-l4,rgba(0,0,0,.16));
  margin:0 0 0 auto;padding:0;border-radius:var(--dsw-radius-xs,4px);background:var(--dsw-alias-bg-layer-1,#fff);cursor:pointer;
  color:var(--dsw-alias-label-primary-foreground,#fff)}
.dsd-pick-check[data-dsd-check-state="checked"],
.dsd-pick-check[data-dsd-check-state="mixed"]{
  border-color:var(--dsw-alias-button-primary-fill,var(--dsw-alias-label-primary,#0f1115));
  background:var(--dsw-alias-button-primary-fill,var(--dsw-alias-label-primary,#0f1115))}
.dsd-pick-check:disabled{opacity:.5;cursor:default}
.dsd-pick-check:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:2px}
.dsd-pick-check:not(:disabled):hover{border-color:var(--dsw-alias-label-secondary,#61666b)}
.dsd-pick-check[aria-checked="true"]:not(:disabled):hover,
.dsd-pick-check[aria-checked="mixed"]:not(:disabled):hover{border-color:var(--dsw-alias-button-primary-fill,var(--dsw-alias-label-primary,#0f1115))}
.dsd-pick-dash{display:block;width:8px;height:2px;border-radius:1px;background:currentColor}
@media (prefers-reduced-motion:reduce){.dsd-pick-row,.dsd-pick-check,.dsd-pick-arrow{transition:none}}

/* ---------- Batch confirmation, live progress and partial report ---------- */
.dsd-dialog-batch{width:min(460px,100%);max-height:calc(100vh - 48px);max-height:calc(100dvh - 48px)}
.dsd-dialog-batch .dsd-content{min-height:0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.dsd-dialog-batch .dsd-body{min-height:0}
.dsd-target-list,.dsd-failure-list{display:flex;flex-direction:column;flex:none;max-height:184px;margin:0;padding:4px;
  overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;border-radius:var(--dsw-radius-md,12px);
  background:var(--dsw-alias-bg-layer-1,#f7f8fa);box-shadow:inset 0 0 0 .5px var(--dsw-alias-border-l2,rgba(0,0,0,.1))}
.dsd-target-row{box-sizing:border-box;display:flex;flex:none;align-items:center;justify-content:space-between;gap:16px;
  height:34px;padding:0 10px;border-radius:var(--dsw-radius-xs,4px)}
.dsd-target-row+.dsd-target-row{box-shadow:inset 0 .5px 0 var(--dsw-alias-border-l1,rgba(0,0,0,.04))}
.dsd-target-title{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-label-primary,#0f1115);font-size:13px;font-weight:400;line-height:20px}
.dsd-target-workspace{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  color:var(--dsw-alias-label-secondary,#61666b);font-size:12px;line-height:18px}
.dsd-note{margin:12px 0 0;color:var(--dsw-alias-label-secondary,#61666b);font-size:13px;line-height:20px}
.dsd-progress{display:flex;flex-direction:column;gap:8px;margin-top:14px}
.dsd-progress-meta{display:flex;align-items:baseline;justify-content:space-between;gap:12px;
  color:var(--dsw-alias-label-secondary,#61666b);font-size:12px;line-height:18px}
.dsd-progress-count{flex:none;font-variant-numeric:tabular-nums;letter-spacing:.01em}
.dsd-progress-track{position:relative;width:100%;height:3px;overflow:hidden;border-radius:999px;
  background:var(--dsw-alias-border-l2,rgba(0,0,0,.1))}
.dsd-progress-bar{display:block;width:0%;height:100%;border-radius:inherit;background:var(--dsw-alias-label-primary,#0f1115);
  transition:width .2s var(--ds-ease-in-out,ease)}
.dsd-failure-row{box-sizing:border-box;display:flex;align-items:flex-start;gap:9px;flex:none;padding:9px 10px 10px;
  border-radius:var(--dsw-radius-xs,4px)}
.dsd-failure-row+.dsd-failure-row{box-shadow:inset 0 .5px 0 var(--dsw-alias-border-l1,rgba(0,0,0,.04))}
.dsd-failure-mark{flex:none;width:16px;height:16px;margin-top:2px;color:var(--dsw-alias-state-error-primary,#e00)}
.dsd-failure-content{display:flex;flex:1 1 auto;flex-direction:column;gap:2px;min-width:0}
.dsd-failure-heading{display:flex;align-items:baseline;flex-wrap:wrap;gap:2px 8px;min-width:0}
.dsd-failure-title{color:var(--dsw-alias-label-primary,#0f1115);font-size:13px;font-weight:500;line-height:20px;overflow-wrap:anywhere}
.dsd-failure-workspace{color:var(--dsw-alias-label-secondary,#61666b);font-size:12px;line-height:18px}
.dsd-failure-reason{margin:0;color:var(--dsw-alias-state-error-primary,#e00);font-size:12px;line-height:18px}
.dsd-dialog-batch .dsd-error{margin:12px 0 0}
.dsd-dialog-batch .dsd-btn:focus-visible,.dsd-dialog-batch .dsd-close:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#4176e6);outline-offset:2px}
@media (prefers-reduced-motion:reduce){.dsd-dock,.dsd-progress-bar{animation:none;transition:none}}
`

    /** One pending confirmation; the overlay component renders it while set. */
    let pending = null
    const listeners = new Set()
    /**
     * Narrow seam used by the dependency-free unit tests to drive the batch
     * store and inspect its presentational components. Never read by DSH.
     */
    let testSeam = null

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

    /**
     * Whether an element can take focus back after the dialog closes: still in
     * the page, and rendered. A row's action strip stops rendering while the
     * dialog holds focus and the row is no longer hovered, so the trigger
     * captured before opening can fail both tests.
     * @param element - captured focus target, or null when there was none.
     * @returns true when focusing it would land somewhere visible.
     */
    function canRestoreFocus(element) {
      return element !== null
        && typeof element === 'object'
        && element.isConnected === true
        && typeof element.focus === 'function'
        && typeof element.getClientRects === 'function'
        && element.getClientRects().length > 0
    }

    /**
     * Trash glyph; inherits the colour of whatever it sits in.
     * @param props - `size` in px: 16 for a menu row, 14 beside the row's own
     * actions, which use 14 px glyphs (the More trigger is the 16 px exception).
     * @returns the glyph.
     */
    function TrashIcon({ size = 16 } = {}) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1,
        className: 'dsd-icon',
        'data-dsh-icon': 'trash-outline',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M1.28149 3.88831H14.7187', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M5.41602 3.88833V2.47962C5.41602 2.29282 5.52492 2.11366 5.71876 1.98157C5.9126 1.84948 6.17551 1.77527 6.44964 1.77527H9.55053C9.82466 1.77527 10.0876 1.84948 10.2814 1.98157C10.4753 2.11366 10.5842 2.29282 10.5842 2.47962V3.88833', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M2.57349 3.88831L3.19366 13.2943C3.21937 13.5502 3.33952 13.7872 3.53065 13.9593C3.72178 14.1313 3.97016 14.2259 4.22729 14.2246H11.7728C12.0299 14.2259 12.2783 14.1313 12.4694 13.9593C12.6605 13.7872 12.7807 13.5502 12.8064 13.2943L13.4266 3.88831', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M6.44946 6.98926V11.1238', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M9.55054 6.98926V11.1238', stroke: 'currentColor' }))
    }

    /** Native `checklist-outline` glyph: header entry into batch selection. */
    function ChecklistIcon({ size = 14 } = {}) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1,
        className: 'dsd-icon',
        'data-dsh-icon': 'checklist-outline',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M3.75 6.25C4.7165 6.25 5.5 5.4665 5.5 4.5C5.5 3.5335 4.7165 2.75 3.75 2.75C2.7835 2.75 2 3.5335 2 4.5C2 5.4665 2.7835 6.25 3.75 6.25Z', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M7.5 4.5H13.5', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M3.75 13.25C4.7165 13.25 5.5 12.4665 5.5 11.5C5.5 10.5335 4.7165 9.75 3.75 9.75C2.7835 9.75 2 10.5335 2 11.5C2 12.4665 2.7835 13.25 3.75 13.25Z', stroke: 'currentColor' }),
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M7.5 11.5H13.5', stroke: 'currentColor' }))
    }

    /** Native `chevron-left-outline` glyph: leave selection without deleting. */
    function BackIcon({ size = 16 } = {}) {
      return h('svg', {
        viewBox: '1 1 14 14',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1,
        className: 'dsd-icon',
        'data-dsh-icon': 'chevron-left-outline',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { vectorEffect: 'non-scaling-stroke', d: 'M10 4L6.70711 7.29289C6.31658 7.68342 6.31658 8.31658 6.70711 8.70711L10 12', stroke: 'currentColor' }))
    }

    /** Warning glyph used beside a Session that could not be deleted. */
    function WarningIcon() {
      return h('svg', {
        viewBox: '0 0 24 24',
        width: 16,
        height: 16,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: 'dsd-icon',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { d: 'M10.3 4.2L2.5 17.5a2 2 0 001.7 3h15.6a2 2 0 001.7-3L13.7 4.2a2 2 0 00-3.4 0z' }),
      h('path', { d: 'M12 9v4.5' }),
      h('path', { d: 'M12 17h.01' }))
    }

    /** Outline folder used before a workspace group in the archived picker. */
    function FolderIcon({ size = 16 } = {}) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.2,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: 'dsd-icon',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { d: 'M2.25 4.6C2.25 3.71634 2.96634 3 3.85 3H6.1C6.52 3 6.92 3.18 7.21 3.48L8.12 4.45H12.15C13.0337 4.45 13.75 5.16634 13.75 6.05V11.4C13.75 12.2837 13.0337 13 12.15 13H3.85C2.96634 13 2.25 12.2837 2.25 11.4V4.6Z' }))
    }

    /** Filled drawer triangle: points right closed and rotates down when open. */
    function DrawerArrowIcon({ size = 10 } = {}) {
      return h('svg', {
        viewBox: '0 0 10 10',
        width: size,
        height: size,
        fill: 'currentColor',
        className: 'dsd-pick-arrow',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { d: 'M2.4 1.6L7.5 5L2.4 8.4Z' }))
    }

    /** Check stroke inside the native-style 16 px picker checkbox. */
    function CheckIcon({ size = 12 } = {}) {
      return h('svg', {
        viewBox: '0 0 16 16',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        className: 'dsd-icon',
        'aria-hidden': true,
        style: { display: 'block' },
      },
      h('path', { d: 'M3.3 8.35L6.45 11.45L12.75 5.15' }))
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
        case 'dsh-session-archive-delete/session-busy': return t('error.sessionBusy')
        case 'dsh-session-archive-delete/delete-unsupported': return t('error.unsupported')
        case 'dsh-session-archive-delete/subagent-session': return t('error.subagent')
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

    /**
     * Ask the Host to delete a validated list of archived Sessions, reading
     * its NDJSON result stream as each independent deletion settles.
     *
     * Never throws. `ok: true` means the stream finished; every requested id
     * then has an outcome, with per-item refusals returned in `failed`.
     * Transport, timeout or non-NDJSON errors return `ok: false` together with
     * any per-item results already observed so the caller never reports an
     * unknown item as deleted.
     * @param {string[]} sessionIds - unique ids in the user's visible list order.
     * @param {(key: string, params?: object) => string} t - namespace translator.
     * @param {(processed: number, entry: object) => void} [onResult] - progress.
     * @returns {Promise<{ok: boolean, deleted?: number, failed?: Array<{sessionId: string, failure: string}>, failure?: string, received?: object[]}>}
     */
    async function requestBatchDeletion(sessionIds, t, onResult) {
      const resultsById = new Map()
      const requested = new Set(sessionIds)
      const accept = (entry) => {
        if (entry === null || typeof entry !== 'object' || typeof entry.sessionId !== 'string') return
        if (typeof entry.ok !== 'boolean') return
        // A malformed or foreign result line can never satisfy a requested id
        // or advance the real progress count.
        if (!requested.has(entry.sessionId)) return
        if (resultsById.has(entry.sessionId)) return
        resultsById.set(entry.sessionId, entry)
        if (typeof onResult === 'function') onResult(resultsById.size, entry)
      }
      const finish = () => {
        const failed = []
        const unknown = []
        let deleted = 0
        for (const sessionId of sessionIds) {
          const entry = resultsById.get(sessionId)
          if (entry === undefined) {
            // No result is not a refusal. It could be a lost/malformed line or
            // a truncated response, so keep the item pending for reconciliation.
            unknown.push(sessionId)
          } else if (entry.ok === true) {
            deleted += 1
          } else {
            failed.push({
              sessionId,
              failure: failureText(entry?.error?.code, t),
            })
          }
        }
        if (unknown.length > 0) {
          return {
            ok: false,
            failure: t('error.incomplete'),
            received: Array.from(resultsById.values()),
          }
        }
        return { ok: true, deleted, failed }
      }
      try {
        const response = await fetch(BATCH_ENDPOINT, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/x-ndjson',
          },
          body: JSON.stringify({ sessionIds }),
          // Per-item deletes can each be slow on a large log; the batch window
          // covers the whole stream rather than pretending a short RPC timeout
          // proves nothing changed.
          signal: AbortSignal.timeout(BATCH_TIMEOUT_MS),
        })
        if (response === null || typeof response !== 'object' || response.ok !== true) {
          return { ok: false, failure: t('batch.failed'), received: Array.from(resultsById.values()) }
        }
        const contentType = typeof response.headers?.get === 'function'
          ? response.headers.get('content-type') ?? ''
          : ''
        if (!contentType.includes('application/x-ndjson')) {
          let outcome
          try {
            outcome = await response.json()
          } catch (_error) {
            return { ok: false, failure: t('batch.failed'), received: Array.from(resultsById.values()) }
          }
          if (outcome === null || typeof outcome !== 'object' || outcome.ok !== true) {
            const code = outcome !== null && typeof outcome === 'object' && outcome.error !== undefined
              ? outcome.error.code
              : undefined
            return { ok: false, failure: failureText(code, t), received: Array.from(resultsById.values()) }
          }
          const aggregate = outcome.value
          if (aggregate !== null && typeof aggregate === 'object' && Array.isArray(aggregate.results)) {
            for (const entry of aggregate.results) accept(entry)
          }
          return finish()
        }

        let buffer = ''
        const consumeLines = (flush) => {
          let newline
          while ((newline = buffer.indexOf('\n')) !== -1) {
            const line = buffer.slice(0, newline).replace(/\r$/, '')
            buffer = buffer.slice(newline + 1)
            if (line.trim() === '') continue
            try {
              accept(JSON.parse(line))
            } catch (_error) {
              // A malformed line is not a result; the missing id stays unknown
              // in finish() so it is neither deleted nor falsely called refused.
            }
          }
          if (flush) {
            const line = buffer.trim()
            buffer = ''
            if (line === '') return
            try {
              accept(JSON.parse(line))
            } catch (_error) {
              // Same: leave the id unincluded so it remains incomplete/unknown.
            }
          }
        }

        const body = response.body
        if (body !== null && body !== undefined && typeof body.getReader === 'function') {
          const reader = body.getReader()
          const decoder = new TextDecoder()
          for (;;) {
            const chunk = await reader.read()
            if (chunk.done) break
            if (chunk.value !== undefined) buffer += decoder.decode(chunk.value, { stream: true })
            consumeLines(false)
          }
          buffer += decoder.decode()
          consumeLines(true)
        } else {
          buffer = await response.text()
          consumeLines(true)
        }
        return finish()
      } catch (error) {
        const timedOut = error !== null && typeof error === 'object' && error.name === 'TimeoutError'
        return {
          ok: false,
          failure: timedOut ? t('error.timeout') : t('batch.failed'),
          received: Array.from(resultsById.values()),
        }
      }
    }

    const plugin = {
      inject: ['slots', 'contextMenus', 'workspaces', 'sessions', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-session-archive-delete: dictionaries')
        const t = ctx.locale.bind(NS)

        /* ---------- Batch selection and dialog store (per plugin lifetime) ---------- */

        const sessionsList = ctx.sessions !== null && ctx.sessions !== undefined
          ? ctx.sessions.list
          : undefined

        /** `{ active, selected: string[] }`; replaced on every change for React. */
        let selection = { active: false, selected: [] }
        /** `null | { kind: 'confirm' | 'deleting' | 'partial', ... }` */
        let batchDialog = null
        /** One monotonically increasing value subscribed to all native stores. */
        let storeRevision = 0
        const storeListeners = new Set()
        /** Assigned by the mounted workspace bridge; toggles native display state. */
        let syncNativeMode = null
        /**
         * Subscribe any batch-aware component to the archive store, Session
         * summaries, locale and our selection/dialog state through one value.
         * @param listener - React invalidation callback.
         * @returns unsubscribe function.
         */
        const subscribeStore = (listener) => {
          storeListeners.add(listener)
          return () => { storeListeners.delete(listener) }
        }
        const getStoreRevision = () => storeRevision
        const useStoreRevision = () =>
          React.useSyncExternalStore(subscribeStore, getStoreRevision, getStoreRevision)

        /** Wake React through every subscribed view. */
        const notifyStore = () => {
          storeRevision += 1
          for (const listener of Array.from(storeListeners)) {
            try { listener() } catch (_error) { /* one unmounting view must not block others */ }
          }
          if (syncNativeMode !== null) {
            try { syncNativeMode() } catch (_error) { /* DOM may be mid-unmount */ }
          }
        }
        const setSelection = (next) => {
          selection = next
          notifyStore()
        }
        const setBatchDialog = (next) => {
          batchDialog = next
          notifyStore()
        }

        // Re-publish on store changes. All service subscriptions live in one
        // effect owned by the plugin fiber, so disposing the bundle removes them.
        ctx.effect(() => {
          const stops = []
          const add = (observable) => {
            if (observable === null || observable === undefined || typeof observable.subscribe !== 'function') return
            const stop = observable.subscribe(notifyStore)
            if (typeof stop === 'function') stops.push(stop)
          }
          add(ctx.workspaces.list)
          add(sessionsList)
          add(ctx.locale)
          return () => {
            for (const stop of stops) {
              try { stop() } catch (_error) { /* already disconnected */ }
            }
          }
        }, 'dsh-session-archive-delete: batch store subscriptions')

        ctx.effect(() => () => {
          selection = { active: false, selected: [] }
          batchDialog = null
          storeListeners.clear()
        }, 'dsh-session-archive-delete: batch state')

        /** Archive ids from the authoritative workspace snapshot. */
        const archivedIds = () => {
          try {
            const snapshot = ctx.workspaces.list.getSnapshot()
            return snapshot !== null && snapshot !== undefined && Array.isArray(snapshot.archivedSessionIds)
              ? snapshot.archivedSessionIds
              : []
          } catch (_error) {
            return []
          }
        }

        /** Session summaries keyed by id, or an empty map before they load. */
        const summariesById = () => {
          try {
            const snapshot = sessionsList !== null && sessionsList !== undefined && typeof sessionsList.getSnapshot === 'function'
              ? sessionsList.getSnapshot()
              : null
            return snapshot !== null && snapshot !== undefined
              && snapshot.byId !== null && typeof snapshot.byId === 'object'
              ? snapshot.byId
              : {}
          } catch (_error) {
            return {}
          }
        }

        /**
         * Whether a Session summary is a normal top-level conversation the
         * workspace tree is allowed to list. Missing summaries are excluded until
         * the Session list loads; subagent/side logs and blank placeholders are
         * never offered for deletion in this surface.
         */
        const isNormalSummary = (summary) => summary !== null && summary !== undefined
          && typeof summary === 'object'
          && summary.blank !== true
          && summary.origin !== 'subagent'
          && summary.origin !== 'side'

        const labelOf = (sessionId, summary) => {
          if (summary !== null && summary !== undefined && typeof summary === 'object') {
            for (const candidate of [summary.displayTitle, summary.title]) {
              if (typeof candidate === 'string' && candidate.trim() !== '') return candidate.trim()
            }
          }
          return sessionId
        }

        /**
         * Archived-only picker groups in native workspace order. A real
         * workspace stays in the list only when it has at least one archived
         * top-level Session; unarchived/running-only workspaces disappear.
         * Archived running Sessions remain visible but disabled, so the user
         * can see why they cannot be chosen. Any archived ordinary Session
         * absent from workspace membership falls into the ungrouped bucket.
         * @returns {Array<{key: string, title: string, sessions: Array<{id: string, title: string, running: boolean}>, eligibleIds: string[]}>}
         */
        const archivedGroups = () => {
          const byId = summariesById()
          const archivedSet = new Set()
          for (const id of archivedIds()) {
            if (typeof id === 'string') archivedSet.add(id)
          }
          if (archivedSet.size === 0) return []
          let items = []
          try {
            const snapshot = ctx.workspaces.list.getSnapshot()
            items = snapshot !== null && snapshot !== undefined && Array.isArray(snapshot.items)
              ? snapshot.items
              : []
          } catch (_error) {
            items = []
          }
          const seen = new Set()
          const usedKeys = new Set()
          const groups = []
          const addGroup = (baseKey, rawTitle, workspaceId, ids) => {
            const sessions = []
            for (const id of ids) {
              if (typeof id !== 'string' || seen.has(id) || !archivedSet.has(id)) continue
              seen.add(id)
              const summary = byId[id]
              if (!isNormalSummary(summary)) continue
              sessions.push({ id, title: labelOf(id, summary), running: summary.running === true })
            }
            if (sessions.length === 0) return
            // Snapshot ids are normally unique, but never let an unusual
            // membership shape produce duplicate React keys: a duplicate
            // key would make only the first group reachable by its checkbox.
            let key = baseKey
            if (usedKeys.has(key)) {
              let suffix = 2
              while (usedKeys.has(`${baseKey}#${suffix}`)) suffix += 1
              key = `${baseKey}#${suffix}`
            }
            usedKeys.add(key)
            const raw = typeof rawTitle === 'string' ? rawTitle.trim() : ''
            const title = raw === ''
              ? (workspaceId === '' ? t('batch.ungrouped') : workspaceId)
              : raw === 'default-workspace' ? t('workspace.defaultName') : raw
            groups.push({
              key,
              title,
              sessions,
              eligibleIds: sessions.filter(session => !session.running).map(session => session.id),
            })
          }
          for (const item of items) {
            if (item === null || typeof item !== 'object' || !Array.isArray(item.sessionIds)) continue
            const workspaceId = item.workspaceId === undefined || item.workspaceId === null
              ? ''
              : String(item.workspaceId)
            addGroup(`workspace:${workspaceId}`, item.title, workspaceId, item.sessionIds)
          }
          // The workspace snapshot is the primary membership source; retain
          // archived records it has not associated yet rather than silently
          // hiding a deletable Session during a membership refresh.
          addGroup('ungrouped', '', '', Array.from(archivedSet))
          return groups
        }

        /**
         * All currently deletable archived Sessions, grouped by workspace and
         * flattened in that display order. Running Sessions stay visible in
         * the picker as disabled rows but are absent here; the Host re-checks
         * every gate regardless.
         * @returns {Array<{id: string, title: string, workspace: string}>}
         */
        const batchCandidates = () => archivedGroups().flatMap(group =>
          group.sessions
            .filter(session => !session.running)
            .map(session => ({ id: session.id, title: session.title, workspace: group.title })))

        /** Selected candidates in candidate order; stale ids are discarded. */
        const selectedCandidates = (candidates = batchCandidates()) => {
          const selected = new Set(selection.selected)
          return candidates.filter(candidate => selected.has(candidate.id))
        }

        const toast = (message) => {
          try {
            ctx.contextMenus.notify(message, true)
          } catch (_error) {
            // The page unloaded while the Host was deleting; the deletion stands.
          }
        }
        const toastBatchDeleted = (count) => {
          if (count <= 0) return
          toast(count === 1 ? t('toast.batchDeletedOne') : t('toast.batchDeleted', { count }))
        }

        function enterBatchSelection() {
          if (batchCandidates().length === 0) return
          setSelection({ active: true, selected: [] })
        }

        function exitBatchSelection() {
          if (selection.active === false && selection.selected.length === 0 && batchDialog === null) return
          selection = { active: false, selected: [] }
          batchDialog = null
          notifyStore()
        }

        function toggleBatchSession(sessionId) {
          if (selection.active !== true) return
          const candidate = batchCandidates().find(item => item.id === sessionId)
          if (candidate === undefined) return
          const selected = selection.selected.includes(sessionId)
            ? selection.selected.filter(id => id !== sessionId)
            : [...selection.selected, sessionId]
          setSelection({ active: true, selected })
        }

        /**
         * Whole-workspace checkbox gesture: select every eligible archived
         * Session in the group, or clear just that group when all are already
         * selected. Other groups and any separately retained ids survive.
         */
        function toggleBatchGroup(groupKey) {
          if (selection.active !== true) return
          const group = archivedGroups().find(item => item.key === groupKey)
          if (group === undefined || group.eligibleIds.length === 0) return
          const selected = new Set(selection.selected)
          const allSelected = group.eligibleIds.every(id => selected.has(id))
          let next
          if (allSelected) {
            const removing = new Set(group.eligibleIds)
            next = selection.selected.filter(id => !removing.has(id))
          } else {
            next = [...selection.selected]
            for (const id of group.eligibleIds) {
              if (selected.has(id)) continue
              selected.add(id)
              next.push(id)
            }
          }
          setSelection({ active: true, selected: next })
        }

        function toggleBatchSelectAll() {
          if (selection.active !== true) return
          const candidates = batchCandidates()
          if (candidates.length === 0) return
          const selected = new Set(selection.selected)
          const allSelected = candidates.every(candidate => selected.has(candidate.id))
          setSelection({
            active: true,
            selected: allSelected ? [] : candidates.map(candidate => candidate.id),
          })
        }

        function openBatchConfirm() {
          if (batchDialog !== null) return
          const items = selectedCandidates()
          if (items.length === 0) return
          setBatchDialog({ kind: 'confirm', items, error: null })
        }

        /**
         * Execute one confirmed selection (or a retry of its failures). The
         * Host's NDJSON stream advances the real completed-count progress bar;
         * no outcome is guessed ahead of its own result line.
         * @param {Array<{id: string, title: string, workspace: string}>} items
         * @returns {Promise<void>} settles after the overlay/store are final.
         */
        async function runBatchDeletion(items) {
          const list = items.map(item => ({ id: item.id, title: item.title, workspace: item.workspace }))
          if (list.length === 0) return
          setBatchDialog({ kind: 'deleting', items: list, done: 0 })
          const outcome = await requestBatchDeletion(list.map(item => item.id), t, (processed) => {
            if (batchDialog === null || batchDialog.kind !== 'deleting') return
            if (processed <= batchDialog.done) return
            setBatchDialog({ ...batchDialog, done: processed })
          })

          if (outcome.ok !== true) {
            // A broken stream may already have settled some items. Those are
            // real facts; every item without a confirmed success stays in the
            // selection, even if its summary became running, vanished or was
            // explicitly refused meanwhile. Store shape is not proof of deletion.
            const received = Array.isArray(outcome.received) ? outcome.received : []
            const succeeded = received.filter(entry => entry.ok === true)
              .map(entry => entry.sessionId)
            const remaining = list.filter(item => !succeeded.includes(item.id))
            toastBatchDeleted(succeeded.length)
            if (remaining.length === 0) {
              selection = { active: false, selected: [] }
              batchDialog = null
              notifyStore()
              return
            }
            selection = { active: true, selected: remaining.map(item => item.id) }
            batchDialog = { kind: 'confirm', items: remaining, error: outcome.failure ?? t('batch.failed') }
            notifyStore()
            return
          }

          const reasonById = new Map(outcome.failed.map(entry => [entry.sessionId, entry.failure]))
          const failures = list
            .filter(item => reasonById.has(item.id))
            .map(item => ({ ...item, reason: reasonById.get(item.id) }))
          if (failures.length === 0) {
            selection = { active: false, selected: [] }
            batchDialog = null
            notifyStore()
            toastBatchDeleted(outcome.deleted)
            return
          }
          // Failed rows remain selected so Done returns to the same in-place
          // selection and Retry resubmits exactly these items, nothing else.
          selection = { active: true, selected: failures.map(item => item.id) }
          batchDialog = { kind: 'partial', failures, successCount: outcome.deleted }
          notifyStore()
        }

        function closeBatchDialog() {
          if (batchDialog === null || batchDialog.kind === 'deleting') return
          setBatchDialog(null)
        }

        function retryFailedBatch() {
          if (batchDialog === null || batchDialog.kind !== 'partial') return undefined
          const items = batchDialog.failures.map(({ id, title, workspace }) => ({ id, title, workspace }))
          return runBatchDeletion(items)
        }

        function confirmBatchDelete() {
          if (batchDialog === null || batchDialog.kind !== 'confirm') return undefined
          return runBatchDeletion(batchDialog.items)
        }

        /* ---------- Native workspace bridge: header entry, in-place bar, dock and rows ---------- */

        /** Native checklist action in the browsing header. */
        function BatchHeaderEntry() {
          useStoreRevision()
          const available = batchCandidates().length > 0
          const label = t('batch.entry')
          return h('button', {
            type: 'button',
            className: 'dsd-batch-entry',
            'aria-label': label,
            title: label,
            'aria-pressed': selection.active,
            disabled: !available,
            onClick: () => { enterBatchSelection() },
          }, h(ChecklistIcon, { size: 14 }))
        }

        /** In-place 36 px bar that takes the native section header's place. */
        function BatchSelectionBar() {
          useStoreRevision()
          if (selection.active !== true) return null
          const candidates = batchCandidates()
          const selectedIds = new Set(selectedCandidates(candidates).map(item => item.id))
          const allSelected = candidates.length > 0 && candidateIdsAllSelected(candidates, selectedIds)
          const label = allSelected ? t('selection.clearAll') : t('selection.all')
          return h('div', {
            className: 'dsd-selectbar',
            role: 'toolbar',
            'aria-label': t('selection.toolbar'),
          },
          h('button', {
            type: 'button',
            className: 'dsd-icon-action',
            'data-dsd-action': 'exit-selection',
            'aria-label': t('selection.exit'),
            title: t('selection.exit'),
            onClick: () => { exitBatchSelection() },
          }, h(BackIcon, { size: 16 })),
          h('span', { className: 'dsd-selectbar-title' }, t('selection.title')),
          h('button', {
            type: 'button',
            className: 'dsd-text-action',
            'data-dsd-action': 'select-all',
            'aria-pressed': allSelected,
            'aria-label': label,
            title: allSelected ? t('selection.clearAllTitle') : t('selection.selectAllTitle'),
            disabled: candidates.length === 0,
            onClick: () => { toggleBatchSelectAll() },
          }, label))
        }

        function candidateIdsAllSelected(candidates, selectedIds) {
          return candidates.every(candidate => selectedIds.has(candidate.id))
        }

        /**
         * The archived-only selector rendered in its own portal inside the
         * workspace root while selection is active. Workspaces with no
         * archived Sessions never appear. Each visible workspace keeps a
         * native-style drawer: its title/icon collapses or expands the group,
         * and only its separate tri-state checkbox selects/clears its eligible
         * rows. Session checkboxes alone toggle individual rows; clicking a
         * Session title/running label does nothing.
         */
        function ArchivedSelector() {
          useStoreRevision()
          const active = selection.active === true
          const pickerRef = React.useRef(null)
          const previousFocusRef = React.useRef(null)
          const [collapsedGroups, setCollapsedGroups] = React.useState([])
          React.useEffect(() => {
            if (!active) return undefined
            const doc = typeof document !== 'undefined' ? document : undefined
            if (doc === undefined || doc === null) return undefined
            previousFocusRef.current = doc.activeElement ?? null
            const picker = pickerRef.current
            // Entering hides the native header that owned focus. Move focus to
            // the first usable checkbox (never a running-only disabled box).
            const first = picker !== null && typeof picker.querySelector === 'function'
              ? picker.querySelector('button[role="checkbox"]:not(:disabled)')
              : null
            const target = first ?? picker
            if (target !== null && target !== undefined && typeof target.focus === 'function') {
              try { target.focus({ preventScroll: true }) } catch (_error) { try { target.focus() } catch (_again) { /* unmounted */ } }
            }
            return () => {
              const seeded = previousFocusRef.current
              const entry = typeof doc.querySelector === 'function'
                ? doc.querySelector('[data-dsd-entry-host] .dsd-batch-entry')
                : null
              const returnTo = entry !== null && entry !== undefined && entry.disabled !== true
                ? entry
                : seeded
              previousFocusRef.current = null
              if (returnTo !== null && returnTo !== undefined && returnTo.isConnected !== false
                && typeof returnTo.focus === 'function') {
                try { returnTo.focus({ preventScroll: true }) } catch (_error) { try { returnTo.focus() } catch (_again) { /* removed with the view */ } }
              }
            }
          }, [active])
          React.useEffect(() => {
            // Each visit starts with all archived groups open; collapsing is a
            // local drawer gesture and never changes selection or the archive.
            if (!active) setCollapsedGroups(current => current.length === 0 ? current : [])
          }, [active])
          if (!active) return null
          const groups = archivedGroups()
          if (groups.length === 0) return null
          const selected = new Set(selectedCandidates().map(candidate => candidate.id))
          const toggleCollapsed = (groupKey) => {
            setCollapsedGroups(current => current.includes(groupKey)
              ? current.filter(key => key !== groupKey)
              : [...current, groupKey])
          }
          return h('div', {
            className: 'dsd-picker',
            role: 'group',
            'aria-label': t('selection.title'),
            ref: pickerRef,
            tabIndex: -1,
          }, groups.map(group => {
            const checkedCount = group.eligibleIds.filter(id => selected.has(id)).length
            const state = group.eligibleIds.length === 0
              ? 'unchecked'
              : checkedCount === 0 ? 'unchecked' : checkedCount === group.eligibleIds.length ? 'checked' : 'mixed'
            const ariaChecked = state === 'mixed' ? 'mixed' : state === 'checked' ? 'true' : 'false'
            const groupMark = state === 'checked'
              ? h(CheckIcon, { size: 12 })
              : state === 'mixed' ? h('span', { className: 'dsd-pick-dash', 'aria-hidden': 'true' }) : null
            const collapsed = collapsedGroups.includes(group.key)
            const sessions = group.sessions.map(session => {
              const rowChecked = selected.has(session.id)
              const rowState = rowChecked ? 'checked' : 'unchecked'
              const checkboxLabel = t('selection.sessionAria', { title: session.title })
              return h('div', {
                key: session.id,
                className: 'dsd-pick-row dsd-pick-session',
                'data-dsd-session-id': session.id,
                'data-dsd-check-state': rowState,
                'data-dsd-running': session.running ? 'true' : null,
              },
              h('span', { className: 'dsd-pick-title', title: session.title }, session.title),
              session.running ? h('span', { className: 'dsd-pick-running' }, `● ${t('selection.running')}`) : null,
              h('button', {
                type: 'button',
                role: 'checkbox',
                className: 'dsd-pick-check',
                'data-dsd-check-state': rowState,
                'aria-checked': rowChecked ? 'true' : 'false',
                'aria-label': checkboxLabel,
                title: checkboxLabel,
                disabled: session.running,
                onClick: () => { toggleBatchSession(session.id) },
              }, rowChecked ? h(CheckIcon, { size: 12 }) : null))
            })
            return h('div', {
              key: group.key,
              className: 'dsd-pick-group',
              'data-dsd-workspace-group': group.key,
              'data-dsd-collapsed': collapsed ? 'true' : 'false',
            },
            h('div', {
              className: 'dsd-pick-row dsd-pick-workspace',
              'data-dsd-check-state': state,
            },
            h('button', {
              type: 'button',
              className: 'dsd-pick-toggle',
              'aria-expanded': collapsed ? 'false' : 'true',
              title: group.title,
              onClick: () => { toggleCollapsed(group.key) },
            },
            h('span', { className: 'dsd-pick-folder', 'aria-hidden': 'true' }, h(FolderIcon, { size: 16 })),
            h('span', { className: 'dsd-pick-chevron', 'aria-hidden': 'true' }, h(DrawerArrowIcon, { size: 10 })),
            h('span', { className: 'dsd-pick-title' }, group.title)),
            h('button', {
              type: 'button',
              role: 'checkbox',
              className: 'dsd-pick-check',
              'data-dsd-check-state': state,
              'aria-checked': ariaChecked,
              'aria-label': t('selection.groupAria', { workspace: group.title }),
              title: t('selection.groupAria', { workspace: group.title }),
              disabled: group.eligibleIds.length === 0,
              onClick: () => { toggleBatchGroup(group.key) },
            }, groupMark)),
            collapsed ? null : h('div', { className: 'dsd-pick-list', role: 'group', 'aria-label': group.title }, sessions))
          }))
        }

        /** Flat sidebar-foot action row: live count + one destructive exit. */
        function BatchDock() {
          useStoreRevision()
          if (selection.active !== true) return null
          const count = selectedCandidates().length
          const label = t('selection.delete')
          return h('div', {
            className: 'dsd-dock',
            role: 'region',
            'aria-label': t('selection.actionLabel'),
          },
          h('span', { className: 'dsd-dock-count', 'aria-live': 'polite' }, t('selection.selected', { count })),
          h('button', {
            type: 'button',
            className: 'dsd-dock-delete',
            'data-dsd-action': 'open-confirm',
            'aria-label': label,
            title: label,
            disabled: count === 0,
            onClick: () => { openBatchConfirm() },
          }, h(TrashIcon, { size: 14 }), h('span', null, label)))
        }

        /**
         * Mounted once in wide mode by `sidebar.session.action`. It owns the
         * header entry, selection toolbar, archived-only picker and bottom dock,
         * plus the body observer that re-anchors them when the native sidebar
         * remounts. Normal browsing remains entirely native.
         */
        function WorkspaceBatchControls() {
          useStoreRevision()
          const [hosts, setHosts] = React.useState({ header: null, bar: null, tree: null, dock: null })

          React.useEffect(() => {
            const doc = typeof document !== 'undefined' ? document : undefined
            if (doc === undefined || doc === null || typeof doc.querySelector !== 'function') return undefined
            let headerHost = null
            let barHost = null
            let treeHost = null
            let dockHost = null
            let nativeFade = null
            let root = null
            let observer = null
            let disposed = false
            let scheduled = false

            const detach = (node) => {
              if (node === null || node === undefined) return
              if (typeof node.remove === 'function') node.remove()
              else if (node.parentNode !== null && node.parentNode !== undefined) node.parentNode.removeChild(node)
            }
            const makeHost = (attribute, className) => {
              const node = doc.createElement('div')
              node.setAttribute(attribute, '')
              node.className = className
              return node
            }
            const findSearchSlot = (header) => {
              const children = header.children
              if (children === null || children === undefined) return null
              for (let index = 0; index < children.length; index += 1) {
                const child = children[index]
                if (child === null || child === undefined) continue
                if (String(child.tagName).toUpperCase() !== 'DIV') continue
                if (typeof child.querySelector !== 'function') continue
                if (child.querySelector('button[aria-expanded]') !== null) return child
              }
              return null
            }
            const setAttr = (node, name, value) => {
              if (value === null) {
                if (typeof node.removeAttribute === 'function') node.removeAttribute(name)
                return
              }
              if (typeof node.getAttribute === 'function' && node.getAttribute(name) === value) return
              if (typeof node.setAttribute === 'function') node.setAttribute(name, value)
            }
            const resetHosts = () => {
              setHosts(current => current.header === null && current.bar === null
                && current.tree === null && current.dock === null
                ? current
                : { header: null, bar: null, tree: null, dock: null })
            }

            // Only these three attributes switch the native workspace between
            // untouched browsing and our dedicated picker. Native rows are
            // never retagged or rewritten while the picker is open.
            const applyMode = () => {
              if (disposed || root === null) return
              const active = selection.active === true
              setAttr(root, 'data-dsd-selecting', active ? 'true' : null)
              if (dockHost !== null) setAttr(dockHost, 'data-dsd-dock-open', active ? 'true' : null)
              if (nativeFade !== null) setAttr(nativeFade, 'data-dsd-fade-shift', active ? 'true' : null)
            }

            const attach = () => {
              if (disposed) return
              // Drop stale hosts left by an earlier lifetime in this document.
              for (const selector of ['[data-dsd-entry-host]', '[data-dsd-selectbar-host]', '[data-dsd-selector-host]', '[data-dsd-dock-host]']) {
                const stale = doc.querySelectorAll(selector)
                for (const node of stale) {
                  if (node !== headerHost && node !== barHost && node !== treeHost && node !== dockHost) detach(node)
                }
              }
              const header = doc.querySelector('[data-sidebar-workspace-header]')
              if (header === null || header === undefined) {
                root = null
                if (dockHost !== null) setAttr(dockHost, 'data-dsd-dock-open', null)
                if (nativeFade !== null) setAttr(nativeFade, 'data-dsd-fade-shift', null)
                resetHosts()
                return
              }
              const searchSlot = findSearchSlot(header)
              const parent = header.parentElement
              if (searchSlot === null || parent === null || parent === undefined) {
                root = null
                if (dockHost !== null) setAttr(dockHost, 'data-dsd-dock-open', null)
                if (nativeFade !== null) setAttr(nativeFade, 'data-dsd-fade-shift', null)
                resetHosts()
                return
              }
              // The dock belongs to the sidebar's bounded scroll region, not
              // to the content-sized workspace section: scrollRegion is the
              // flex column that grows between "New Session" and the foot, so
              // appending here pins the row to the bottom above account/footer.
              // DSH 0.4 marks its grid scroller with data-sidebar-scrollport;
              // keep the workspace root as a fallback for tests or older hosts.
              const scroller = typeof header.closest === 'function'
                ? header.closest('[data-sidebar-scrollport]')
                : null
              const dockParent = scroller !== null && scroller !== undefined
                && scroller.parentElement !== null && scroller.parentElement !== undefined
                ? scroller.parentElement
                : root
              if (root !== parent) {
                if (barHost !== null) detach(barHost)
                if (treeHost !== null) detach(treeHost)
                if (dockHost !== null) detach(dockHost)
                barHost = null
                treeHost = null
                dockHost = null
                root = parent
              }
              if (headerHost === null) headerHost = makeHost('data-dsd-entry-host', 'dsd-header-slot')
              if (headerHost.parentNode !== header || headerHost.previousElementSibling !== searchSlot) {
                searchSlot.insertAdjacentElement('afterend', headerHost)
              }
              // React owns the portal content inside these raw hosts, so only
              // create/move the empty anchors when necessary and never wipe them.
              if (barHost === null) barHost = makeHost('data-dsd-selectbar-host', '')
              if (treeHost === null) treeHost = makeHost('data-dsd-selector-host', '')
              if (barHost.parentNode !== root || treeHost.parentNode !== root
                || barHost.nextElementSibling !== treeHost || treeHost.nextElementSibling !== header) {
                root.insertBefore(barHost, header)
                root.insertBefore(treeHost, header)
              }
              if (dockHost === null) {
                dockHost = makeHost('data-dsd-dock-host', '')
                dockParent.append(dockHost)
              } else if (dockHost.parentNode !== dockParent) {
                dockParent.append(dockHost)
              }
              // Pair with the native gradient sibling of the grid scroller
              // only when the dock really lives in that bounded region.
              const fadeCandidate = dockParent !== root && scroller !== null && scroller !== undefined
                ? scroller.nextElementSibling
                : null
              const nextFade = fadeCandidate !== null && fadeCandidate !== undefined
                && String(fadeCandidate.tagName).toUpperCase() === 'SPAN'
                && typeof fadeCandidate.getAttribute === 'function'
                && fadeCandidate.getAttribute('aria-hidden') === 'true'
                ? fadeCandidate
                : null
              if (nativeFade !== null && nativeFade !== nextFade) {
                nativeFade.removeAttribute('data-dsd-native-fade')
                nativeFade.removeAttribute('data-dsd-fade-shift')
                nativeFade = null
              }
              if (nextFade !== null) {
                nativeFade = nextFade
                setAttr(nativeFade, 'data-dsd-native-fade', '')
              }
              setHosts(current => current.header === headerHost && current.bar === barHost
                && current.tree === treeHost && current.dock === dockHost
                ? current
                : { header: headerHost, bar: barHost, tree: treeHost, dock: dockHost })
              applyMode()
            }

            const schedule = () => {
              if (disposed || scheduled) return
              scheduled = true
              const run = () => {
                scheduled = false
                if (disposed) return
                attach()
              }
              if (typeof queueMicrotask === 'function') queueMicrotask(run)
              else Promise.resolve().then(run)
            }

            // The archived picker is made of ordinary buttons and has no
            // native row handlers left to inherit Escape from. Leave on
            // Escape from anywhere outside an open confirmation; the modal
            // owns that key while its dialog exists.
            const onKeyDown = (event) => {
              if (selection.active !== true || event.key !== 'Escape') return
              if (batchDialog !== null || pending !== null) return
              event.preventDefault()
              event.stopPropagation()
              if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation()
              exitBatchSelection()
            }

            syncNativeMode = applyMode
            attach()
            doc.addEventListener('keydown', onKeyDown, true)
            const Observer = typeof MutationObserver === 'function' ? MutationObserver : undefined
            if (Observer !== undefined && doc.body !== null && doc.body !== undefined) {
              observer = new Observer(schedule)
              observer.observe(doc.body, { childList: true, subtree: true })
            }

            return () => {
              disposed = true
              if (syncNativeMode === applyMode) syncNativeMode = null
              observer?.disconnect()
              doc.removeEventListener('keydown', onKeyDown, true)
              if (root !== null && typeof root.removeAttribute === 'function') {
                root.removeAttribute('data-dsd-selecting')
              }
              if (nativeFade !== null) {
                nativeFade.removeAttribute('data-dsd-native-fade')
                nativeFade.removeAttribute('data-dsd-fade-shift')
              }
              detach(headerHost)
              detach(barHost)
              detach(treeHost)
              detach(dockHost)
              headerHost = null
              barHost = null
              treeHost = null
              dockHost = null
              nativeFade = null
              root = null
            }
          }, [])

          // Portals only mount once the anchor hosts exist. When inactive the
          // hosts are display:none and the picker/dock components render null.
          return h(React.Fragment, null,
            hosts.header === null ? null : ReactDOM.createPortal(h(BatchHeaderEntry), hosts.header),
            hosts.bar === null ? null : ReactDOM.createPortal(h(BatchSelectionBar), hosts.bar),
            hosts.tree === null ? null : ReactDOM.createPortal(h(ArchivedSelector), hosts.tree),
            hosts.dock === null ? null : ReactDOM.createPortal(h(BatchDock), hosts.dock))
        }

        /**
         * `sidebar.session.action` HOC from ui-sidebar. Only wide mode gets the
         * bridge; in the collapsed rail the New Session row passes through.
         * The original New Session button always stays rendered: batch
         * selection changes only workspace content and its row actions.
         * @param props - `{ wide, children }` supplied by the sidebar owner.
         * @returns wrapper around the original button, or untouched children.
         */
        function SessionActionBatchMode({ wide, children }) {
          if (wide === false) return children
          return h('div', { className: 'dsd-session-action' }, children, h(WorkspaceBatchControls))
        }

        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshPlugin = 'dsh-session-archive-delete'
          style.textContent = CSS
          document.head.append(style)
          return () => { style.remove() }
        }, 'dsh-session-archive-delete: row button and dialog styles')

        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: ICON_KEY,
        }, TrashIcon))

        /**
         * Subscriptions one row button needs: the archive set decides whether
         * the button is there at all, and the locale service decides its label,
         * so a language switch updates a mounted row instead of waiting for the
         * next unrelated render.
         * @param onChange - invalidation callback the row subscribes with.
         * @returns unsubscribe function releasing both.
         */
        const subscribeRow = (onChange) => {
          const stopArchive = ctx.workspaces.list.subscribe(onChange)
          const stopLocale = typeof ctx.locale.subscribe === 'function' ? ctx.locale.subscribe(onChange) : null
          return () => {
            stopArchive()
            stopLocale?.()
          }
        }

        /**
         * Whether one Session is in the registry-global archive set.
         * @param sessionId - Session to test.
         * @returns true while the Session is archived.
         */
        const isArchivedSession = (sessionId) =>
          ctx.workspaces.list.getSnapshot().archivedSessionIds.includes(sessionId)

        /**
         * The row's own delete button. It occupies the row's hover strip — the
         * `sidebar.workspaces.session.row.action` list the built-in archive and
         * pin buttons share — so an archived row offers deletion one click away
         * instead of behind `…`. It renders only while the Session is archived,
         * and it opens the same confirmation the menu row opens: nothing leaves
         * the page before the user confirms there.
         * @param props - the row's Session identity and its display title.
         * @returns the icon button, or null for a Session that is not archived.
         */
        function SessionDeleteAction({ sessionId, displayTitle }) {
          const archived = React.useSyncExternalStore(
            subscribeRow,
            () => isArchivedSession(sessionId),
            () => isArchivedSession(sessionId),
          )
          if (!archived) return null
          const title = typeof displayTitle === 'string' ? displayTitle.trim() : ''
          const label = t('menu.delete')
          return h('button', {
            type: 'button',
            className: 'dsd-row-action',
            'aria-label': label,
            onClick: () => {
              // A single confirmation is not about a batch selection; leave
              // selection first so only the single dialog is in play.
              if (selection.active) exitBatchSelection()
              setPending({ sessionId, title })
            },
          }, h(TrashIcon, { size: 14 }))
        }

        // Order 300 places it after the built-in archive (100) and pin (200), so
        // on an archived row — where pin renders nothing and archive reads as
        // Unarchive — the trash sits last, right after Unarchive and furthest
        // from the More trigger. Hoverless devices keep the strip but hide its
        // quick actions, which is why the menu row stays.
        ctx.slots.inject('sidebar.workspaces.session.row.action', () => ctx.slots.register({
          name: 'sidebar.workspaces.session.row.action',
          id: ROW_ACTION_KEY,
          order: 300,
        }, SessionDeleteAction))

        // The sidebar owner mounts this HOC only in wide mode. Order leaves
        // room for other wrappers and keeps the original button as children.
        ctx.slots.inject('sidebar.session.action', () => ctx.slots.register({
          name: 'sidebar.session.action',
          id: SESSION_ACTION_KEY,
          order: 100,
        }, SessionActionBatchMode))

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
          const rowRef = React.useRef(null)

          React.useEffect(() => {
            if (request === null) return
            const active = document.activeElement
            restoreRef.current = active
            // Both entry points live in a strip that hides as soon as focus
            // leaves the row, so the captured trigger may be unrenderable by the
            // time this dialog closes. The row itself always is; keep it as the
            // fallback so a keyboard user is not dropped on the document body.
            rowRef.current = active !== null && typeof active.closest === 'function'
              ? active.closest('[role="treeitem"]')
              : null
            setBusy(false)
            setFailure(null)
            cancelRef.current?.focus()
            // Focus goes back where it came from when the dialog closes.
            return () => {
              const previous = restoreRef.current
              const row = rowRef.current
              restoreRef.current = null
              rowRef.current = null
              if (canRestoreFocus(previous)) previous.focus()
              else if (canRestoreFocus(row)) row.focus()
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

        /**
         * Batch confirm / live progress / partial-failure report. All phases
         * read the external batch store, so the real per-item NDJSON results
         * repaint the same modal instead of guessing progress from timers.
         */
        function BatchOverlay() {
          useStoreRevision()
          const dialog = batchDialog
          const open = dialog !== null
          const kind = dialog === null ? null : dialog.kind
          const busy = kind === 'deleting'
          const cancelRef = React.useRef(null)
          const doneRef = React.useRef(null)
          const dialogRef = React.useRef(null)
          const restoreRef = React.useRef(null)

          React.useEffect(() => {
            if (!open) return undefined
            const active = document.activeElement
            restoreRef.current = active
            return () => {
              const previous = restoreRef.current
              restoreRef.current = null
              if (canRestoreFocus(previous)) {
                previous.focus()
                return
              }
              const fallback = typeof document.querySelector === 'function'
                ? document.querySelector('.dsd-batch-entry')
                : null
              if (canRestoreFocus(fallback)) fallback.focus()
            }
          }, [open])

          // Initial focus: cancel on confirmation, Done on the report, or the
          // non-interactive dialog while every control is disabled mid-delete.
          React.useEffect(() => {
            if (kind === 'confirm') cancelRef.current?.focus()
            else if (kind === 'partial') doneRef.current?.focus()
            else if (kind === 'deleting') dialogRef.current?.focus()
          }, [kind])

          React.useEffect(() => {
            if (!open) return undefined
            const onKeyDown = (event) => {
              const current = batchDialog
              if (current === null) return
              if (event.key === 'Escape' && current.kind !== 'deleting') {
                event.preventDefault()
                event.stopPropagation()
                closeBatchDialog()
                return
              }
              if (event.key !== 'Tab') return
              const node = dialogRef.current
              if (node === null) return
              const focusable = node.querySelectorAll('button:not(:disabled)')
              if (focusable.length === 0) {
                event.preventDefault()
                node.focus()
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
              const node = dialogRef.current
              if (node !== null && !node.contains(event.target)) node.focus()
            }
            document.addEventListener('keydown', onKeyDown, true)
            document.addEventListener('focusin', onFocusIn, true)
            return () => {
              document.removeEventListener('keydown', onKeyDown, true)
              document.removeEventListener('focusin', onFocusIn, true)
            }
          }, [open])

          if (dialog === null) return null

          const close = () => { closeBatchDialog() }
          let content
          if (batchDialog.kind === 'partial') {
            const failures = batchDialog.failures
            const successCount = batchDialog.successCount
            const description = successCount > 0
              ? t('batch.partialDesc', { success: successCount, failed: failures.length })
              : t('batch.partialDescNone', { failed: failures.length })
            content = h(React.Fragment, null,
              h('div', { className: 'dsd-content' },
                h('div', { className: 'dsd-header' },
                  h('h2', { className: 'dsd-title', id: 'dsd-batch-title' }, t('batch.partialTitle', { count: failures.length })),
                  h('button', {
                    type: 'button',
                    className: 'dsd-close',
                    'aria-label': t('confirm.close'),
                    onClick: close,
                  }, h(CloseIcon))),
                h('p', { className: 'dsd-description', id: 'dsd-batch-desc' }, description),
                h('div', { className: 'dsd-body' },
                  h('div', { className: 'dsd-failure-list', role: 'list', 'aria-label': t('batch.failureList') },
                    failures.map(failure => h('div', { className: 'dsd-failure-row', role: 'listitem', key: failure.id },
                      h('span', { className: 'dsd-failure-mark' }, h(WarningIcon)),
                      h('div', { className: 'dsd-failure-content' },
                        h('div', { className: 'dsd-failure-heading' },
                          h('span', { className: 'dsd-failure-title' }, failure.title),
                          h('span', { className: 'dsd-failure-workspace' }, failure.workspace)),
                        h('p', { className: 'dsd-failure-reason' }, failure.reason))))))),
              h('div', { className: 'dsd-footer' },
                h('button', {
                  type: 'button',
                  className: 'dsd-btn',
                  ref: doneRef,
                  onClick: close,
                }, t('batch.done')),
                h('button', {
                  type: 'button',
                  className: 'dsd-btn dsd-danger',
                  onClick: () => retryFailedBatch(),
                }, t('batch.retry'))))
          } else {
            const items = dialog.items
            const total = items.length
            const done = dialog.kind === 'deleting' ? Math.min(dialog.done ?? 0, total) : 0
            const percent = total > 0 ? Math.round((done / total) * 100) : 0
            content = h(React.Fragment, null,
              h('div', { className: 'dsd-content' },
                h('div', { className: 'dsd-header' },
                  h('h2', { className: 'dsd-title', id: 'dsd-batch-title' }, t('batch.confirmTitle', { count: total })),
                  h('button', {
                    type: 'button',
                    className: 'dsd-close',
                    'aria-label': t('confirm.close'),
                    disabled: busy,
                    onClick: close,
                  }, h(CloseIcon))),
                h('p', { className: 'dsd-description', id: 'dsd-batch-desc' }, t('batch.confirmDesc', { count: total })),
                h('div', { className: 'dsd-body' },
                  h('div', { className: 'dsd-target-list', role: 'list', 'aria-label': t('batch.targetList') },
                    items.map(item => h('div', { className: 'dsd-target-row', role: 'listitem', key: item.id },
                      h('span', { className: 'dsd-target-title', title: item.title }, item.title),
                      h('span', { className: 'dsd-target-workspace' }, item.workspace)))),
                  dialog.kind === 'deleting' ? h('div', { className: 'dsd-progress' },
                    h('div', { className: 'dsd-progress-meta', role: 'status', 'aria-live': 'polite' },
                      h('span', null, t('batch.deleting')),
                      h('span', { className: 'dsd-progress-count' }, `${done} / ${total}`)),
                    h('div', {
                      className: 'dsd-progress-track',
                      role: 'progressbar',
                      'aria-label': t('batch.progress'),
                      'aria-valuemin': 0,
                      'aria-valuemax': total,
                      'aria-valuenow': done,
                    }, h('span', { className: 'dsd-progress-bar', style: { width: `${percent}%` } }))) : null,
                  h('p', { className: 'dsd-note' }, t('confirm.note')),
                  dialog.error === null || dialog.error === undefined
                    ? null
                    : h('p', { className: 'dsd-error', role: 'alert' }, dialog.error))),
              h('div', { className: 'dsd-footer' },
                h('button', {
                  type: 'button',
                  className: 'dsd-btn',
                  disabled: busy,
                  ref: cancelRef,
                  onClick: close,
                }, t('confirm.cancel')),
                h('button', {
                  type: 'button',
                  className: 'dsd-btn dsd-danger',
                  disabled: busy,
                  onClick: () => confirmBatchDelete(),
                }, t('confirm.action'))))
          }

          return ReactDOM.createPortal(h('div', { className: 'dsd-overlay', role: 'presentation' },
            h('div', {
              className: 'dsd-mask',
              'aria-hidden': true,
              onClick: close,
            }),
            h('div', {
              className: 'dsd-dialog dsd-dialog-batch',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-labelledby': 'dsd-batch-title',
              'aria-describedby': 'dsd-batch-desc',
              ref: dialogRef,
              tabIndex: -1,
            }, content)), document.body)
        }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: BATCH_OVERLAY_KEY,
        }, BatchOverlay))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'dsh-session-archive-delete',
          target: 'session',
          order: 700,
          observe: () => [ctx.workspaces.list, ctx.locale],
          resolve: (target) => {
            if (selection.active) return []
            // DSH 0.4's menu registry passes the unwrapped
            // `{ sessionId, displayTitle }` target to resolve(); earlier releases
            // passed `{ value: ... }`. Accept both shapes.
            const value = target !== null && typeof target === 'object'
              && target.value !== null && typeof target.value === 'object'
              ? target.value
              : target
            if (value === null || typeof value !== 'object') return []
            const archived = ctx.workspaces.list.getSnapshot().archivedSessionIds
            if (!archived.includes(value.sessionId)) return []
            const sessionId = value.sessionId
            const title = typeof value.displayTitle === 'string' ? value.displayTitle.trim() : ''
            return [{
              id: 'delete-session',
              label: t('menu.delete'),
              icon: { key: ICON_KEY },
              danger: true,
              separatorBefore: true,
              afterContent: true,
              // Selecting the row only opens the confirmation; the Host is
              // asked from the dialog's destructive action.
              run: () => {
                if (selection.active) exitBatchSelection()
                setPending({ sessionId, title })
              },
            }]
          },
        }), 'dsh-session-archive-delete: session menu')

        testSeam = {
          getSelection: () => selection,
          getBatchDialog: () => batchDialog,
          candidates: batchCandidates,
          groups: archivedGroups,
          enterSelection: enterBatchSelection,
          exitSelection: exitBatchSelection,
          toggle: toggleBatchSession,
          toggleWorkspace: toggleBatchGroup,
          toggleAll: toggleBatchSelectAll,
          openConfirm: openBatchConfirm,
          closeDialog: closeBatchDialog,
          retry: retryFailedBatch,
          components: {
            header: BatchHeaderEntry,
            bar: BatchSelectionBar,
            selector: ArchivedSelector,
            dock: BatchDock,
          },
        }
      },
    }
    plugin.__testing = () => testSeam
    return plugin
  },
})
