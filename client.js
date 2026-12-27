/**
 * Browser half of `dsh-archived-session-purge`.
 *
 * Two contributions only:
 * - a structured entry in every Session row menu (right-click and the "..."
 *   trigger share one action list), visible only while the Session is in the
 *   registry-global archive set, with a trash glyph and the danger treatment
 *   the shipped destructive actions use;
 * - a frame-wide confirmation dialog in `shell.overlay`, opened by that
 *   action, which explains the consequence once, lists the Session identity,
 *   and then asks the Host to delete it.
 *
 * After the Host succeeds the Session list is refreshed from the Host's own
 * storage, so the sidebar cannot keep a row whose files no longer exist. A
 * reload is the last resort when no refresh can prove the row disappeared.
 * A partial deletion keeps the dialog open with a retry, so the user is never
 * told a row is gone while its files remain.
 *
 * Hand-written in the loader's lazy factory protocol; no build step and no
 * imports from DSH Client packages.
 */
window.__ModuleLoader__.load({
  id: 'dsh-archived-session-purge',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'archivedPurge'
    const PURGE_PATH = '/api/archived-session-purge/delete'
    const ICON_KEY = 'archivedSessionPurge.trash'
    const REQUEST_TIMEOUT_MS = 20000

    const DICTS = {
      zh: {
        'menu.label': '永久删除会话',
        'dialog.title': '永久删除此会话？',
        'dialog.body': '这会从所有列表、工作区与归档记录中移除该会话，并删除它在本机的全部日志文件。删除后无法恢复，也无法重新打开。附件文件不在此次删除范围内。',
        'dialog.id': '会话 ID',
        'dialog.cancel': '取消',
        'dialog.confirm': '永久删除',
        'dialog.busy': '正在删除…',
        'dialog.resident': '该会话仍被本次运行的 Harness 加载着，现在删除会被内存中的副本覆盖。请重启 DeepSeek Harness 后再删除。',
        'dialog.active': '该会话仍有进行中的工作：{kinds}。请先停止后再删除。',
        'dialog.error': '删除失败：{message}',
        'dialog.partial': '会话记录已清理，但仍有本地文件未删除：{path}。请重试。',
        'dialog.incomplete': '清理未完成，请重试。',
        'dialog.timeout': '删除请求超时，请重试。',
        'toast.deleted': '已永久删除“{title}”',
      },
      en: {
        'menu.label': 'Delete session permanently',
        'dialog.title': 'Delete this session permanently?',
        'dialog.body': 'This removes the session from every list, workspace, and archived record, and deletes all of its log files on this machine. It cannot be restored or reopened. Attachments are not deleted.',
        'dialog.id': 'Session ID',
        'dialog.cancel': 'Cancel',
        'dialog.confirm': 'Delete permanently',
        'dialog.busy': 'Deleting…',
        'dialog.resident': 'This session is still loaded in the running Harness, so a deletion now would be overwritten by the live copy. Restart DeepSeek Harness, then delete it again.',
        'dialog.active': 'The session still has running work: {kinds}. Stop it before deleting.',
        'dialog.error': 'Delete failed: {message}',
        'dialog.partial': 'The session records were cleaned up, but some local files remain: {path}. Retry to finish.',
        'dialog.incomplete': 'Cleanup is incomplete. Retry.',
        'dialog.timeout': 'The delete request timed out. Retry.',
        'toast.deleted': 'Permanently deleted “{title}”.',
      },
      ja: {
        'menu.label': 'セッションを完全に削除',
        'dialog.title': 'このセッションを完全に削除しますか？',
        'dialog.body': 'すべての一覧、ワークスペース、アーカイブ記録から削除し、この端末上のログファイルも削除します。元に戻すことも、再度開くこともできません。添付ファイルは削除されません。',
        'dialog.id': 'セッション ID',
        'dialog.cancel': 'キャンセル',
        'dialog.confirm': '完全に削除',
        'dialog.busy': '削除中…',
        'dialog.resident': 'このセッションは実行中の Harness に読み込まれています。今削除してもメモリ上のコピーに上書きされます。DeepSeek Harness を再起動してから削除してください。',
        'dialog.active': 'このセッションには実行中の作業があります：{kinds}。停止してから削除してください。',
        'dialog.error': '削除に失敗しました：{message}',
        'dialog.partial': 'セッションの記録は片付けましたが、ローカルファイルが残っています：{path}。再試行してください。',
        'dialog.incomplete': '後片付けが完了していません。再試行してください。',
        'dialog.timeout': '削除リクエストがタイムアウトしました。再試行してください。',
        'toast.deleted': '「{title}」を完全に削除しました。',
      },
      es: {
        'menu.label': 'Eliminar sesión permanentemente',
        'dialog.title': '¿Eliminar esta sesión permanentemente?',
        'dialog.body': 'Se quitará de todas las listas, espacios de trabajo y registros archivados, y se borrarán todos sus archivos de registro en este equipo. No se puede restaurar ni volver a abrir. Los archivos adjuntos no se eliminan.',
        'dialog.id': 'ID de sesión',
        'dialog.cancel': 'Cancelar',
        'dialog.confirm': 'Eliminar permanentemente',
        'dialog.busy': 'Eliminando…',
        'dialog.resident': 'La sesión sigue cargada en el Harness en ejecución; eliminarla ahora sería sobrescrito por la copia en memoria. Reinicia DeepSeek Harness y vuelve a eliminarla.',
        'dialog.active': 'La sesión aún tiene trabajo en curso: {kinds}. Detenlo antes de eliminar.',
        'dialog.error': 'Error al eliminar: {message}',
        'dialog.partial': 'Se limpiaron los registros de la sesión, pero quedan archivos locales: {path}. Reintenta para terminar.',
        'dialog.incomplete': 'La limpieza quedó incompleta. Reintenta.',
        'dialog.timeout': 'La solicitud de eliminación agotó el tiempo. Reintenta.',
        'toast.deleted': 'Se eliminó permanentemente «{title}».',
      },
      fr: {
        'menu.label': 'Supprimer définitivement la session',
        'dialog.title': 'Supprimer définitivement cette session ?',
        'dialog.body': 'La session sera retirée de toutes les listes, espaces de travail et archives, et tous ses fichiers journaux sur cet appareil seront supprimés. Elle ne pourra être ni restaurée ni rouverte. Les fichiers joints ne sont pas supprimés.',
        'dialog.id': 'ID de session',
        'dialog.cancel': 'Annuler',
        'dialog.confirm': 'Supprimer définitivement',
        'dialog.busy': 'Suppression…',
        'dialog.resident': 'La session est encore chargée dans le Harness en cours ; une suppression maintenant serait écrasée par la copie en mémoire. Redémarrez DeepSeek Harness, puis supprimez-la à nouveau.',
        'dialog.active': 'La session a encore du travail en cours : {kinds}. Arrêtez-le avant de supprimer.',
        'dialog.error': 'Échec de la suppression : {message}',
        'dialog.partial': 'Les enregistrements de la session sont nettoyés, mais des fichiers locaux subsistent : {path}. Réessayez pour terminer.',
        'dialog.incomplete': 'Le nettoyage est incomplet. Réessayez.',
        'dialog.timeout': 'La demande de suppression a expiré. Réessayez.',
        'toast.deleted': '« {title} » supprimé définitivement.',
      },
      de: {
        'menu.label': 'Sitzung endgültig löschen',
        'dialog.title': 'Diese Sitzung endgültig löschen?',
        'dialog.body': 'Die Sitzung wird aus allen Listen, Arbeitsbereichen und Archivaufzeichnungen entfernt und alle zugehörigen Protokolldateien auf diesem Gerät werden gelöscht. Sie kann weder wiederhergestellt noch erneut geöffnet werden. Anhänge werden nicht gelöscht.',
        'dialog.id': 'Sitzungs-ID',
        'dialog.cancel': 'Abbrechen',
        'dialog.confirm': 'Endgültig löschen',
        'dialog.busy': 'Wird gelöscht…',
        'dialog.resident': 'Die Sitzung ist noch im laufenden Harness geladen; ein Löschen jetzt würde von der Kopie im Speicher überschrieben. Starte DeepSeek Harness neu und lösche sie dann erneut.',
        'dialog.active': 'Die Sitzung hat noch laufende Arbeit: {kinds}. Beende sie vor dem Löschen.',
        'dialog.error': 'Löschen fehlgeschlagen: {message}',
        'dialog.partial': 'Die Sitzungsdaten wurden bereinigt, aber einige lokale Dateien bleiben: {path}. Versuche es erneut, um abzuschließen.',
        'dialog.incomplete': 'Die Bereinigung ist unvollständig. Versuche es erneut.',
        'dialog.timeout': 'Die Löschanfrage ist abgelaufen. Versuche es erneut.',
        'toast.deleted': '„{title}“ endgültig gelöscht.',
      },
      ru: {
        'menu.label': 'Удалить сеанс навсегда',
        'dialog.title': 'Удалить этот сеанс навсегда?',
        'dialog.body': 'Сеанс будет удалён из всех списков, рабочих областей и архивных записей, а все его файлы журнала на этом устройстве будут удалены. Восстановить или снова открыть его нельзя. Вложения не удаляются.',
        'dialog.id': 'ID сеанса',
        'dialog.cancel': 'Отмена',
        'dialog.confirm': 'Удалить навсегда',
        'dialog.busy': 'Удаление…',
        'dialog.resident': 'Сеанс всё ещё загружен в работающий Harness; удаление сейчас будет перезаписано копией в памяти. Перезапустите DeepSeek Harness и удалите его снова.',
        'dialog.active': 'В сеансе ещё выполняется работа: {kinds}. Остановите её перед удалением.',
        'dialog.error': 'Не удалось удалить: {message}',
        'dialog.partial': 'Записи сеанса очищены, но локальные файлы остались: {path}. Повторите попытку.',
        'dialog.incomplete': 'Очистка не завершена. Повторите попытку.',
        'dialog.timeout': 'Запрос на удаление истёк. Повторите попытку.',
        'toast.deleted': 'Сеанс «{title}» удалён навсегда.',
      },
      pt: {
        'menu.label': 'Excluir sessão permanentemente',
        'dialog.title': 'Excluir esta sessão permanentemente?',
        'dialog.body': 'A sessão será removida de todas as listas, áreas de trabalho e registros arquivados, e todos os seus arquivos de log neste dispositivo serão apagados. Não é possível restaurar nem reabrir. Os anexos não são excluídos.',
        'dialog.id': 'ID da sessão',
        'dialog.cancel': 'Cancelar',
        'dialog.confirm': 'Excluir permanentemente',
        'dialog.busy': 'Excluindo…',
        'dialog.resident': 'A sessão ainda está carregada no Harness em execução; excluir agora seria sobrescrito pela cópia em memória. Reinicie o DeepSeek Harness e exclua novamente.',
        'dialog.active': 'A sessão ainda tem trabalho em andamento: {kinds}. Pare-o antes de excluir.',
        'dialog.error': 'Falha ao excluir: {message}',
        'dialog.partial': 'Os registros da sessão foram limpos, mas restam arquivos locais: {path}. Tente novamente para concluir.',
        'dialog.incomplete': 'A limpeza ficou incompleta. Tente novamente.',
        'dialog.timeout': 'A solicitação de exclusão expirou. Tente novamente.',
        'toast.deleted': '“{title}” excluída permanentemente.',
      },
    }

    /** Latest bound translator; `apply` replaces it on every activation. */
    let translate = key => key
    /** Client services the confirm flow needs; set by `apply`. */
    let runtime = null

    /** One pending confirmation: `req === null` means the overlay renders nothing. */
    let state = { req: null, phase: 'idle', error: null }
    const listeners = new Set()

    /**
     * Replace the store slice and notify the mounted overlay.
     * @param patch - fields to merge into the current state.
     */
    function setState(patch) {
      state = Object.assign({}, state, patch)
      for (const listener of listeners) {
        try {
          listener()
        } catch {
          // A crashing overlay must not take the deletion down with it.
        }
      }
    }

    /**
     * @param listener - called after every state replacement.
     * @returns unsubscribe.
     */
    function subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    }

    /** Subscribe the overlay component to the module store. */
    function usePurgeState() {
      const [snapshot, setSnapshot] = React.useState(state)
      React.useEffect(() => subscribe(() => setSnapshot(state)), [])
      return snapshot
    }

    /**
     * Open the confirmation for one archived Session.
     * @param sessionId - archived Session identity.
     * @param title - display title captured from the row menu.
     */
    function requestDelete(sessionId, title) {
      const safeTitle = typeof title === 'string' && title.length > 0 ? title : sessionId
      setState({ req: { sessionId, title: safeTitle }, phase: 'idle', error: null })
    }

    /** Close the dialog without deleting; ignored while a request is in flight. */
    function cancelDelete() {
      if (state.phase === 'busy') return
      setState({ req: null, phase: 'idle', error: null })
    }

    /**
     * Confirm the pending deletion against the Host, then reconcile the list.
     * A partial result leaves the dialog open with the residue path so the
     * user can retry instead of being told a row vanished while files remain.
     */
    async function confirmDelete() {
      const req = state.req
      if (req === null || state.phase === 'busy') return
      setState({ phase: 'busy', error: null })
      try {
        const result = await postPurge(req.sessionId)
        if (result === null || result.ok !== true) {
          const files = result === null ? undefined : result.files
          const residual = files !== undefined && Array.isArray(files.residual) ? files.residual : []
          const detail = residual.length > 0
            ? translate('dialog.partial', { path: String(residual[0]) })
            : translate('dialog.incomplete')
          setState({ phase: 'error', error: detail })
          return
        }
        setState({ req: null, phase: 'idle', error: null })
        notifyOutcome(result, req.title)
        await refreshSessionList(req.sessionId)
      } catch (error) {
        setState({ phase: 'error', error: failureText(error) })
      }
    }

    /**
     * Turn one failed request into a localized explanation.
     * @param error - rejected fetch or a failure carrying the Host error code.
     * @returns the text shown inside the dialog.
     */
    function failureText(error) {
      const code = error !== null && error !== undefined ? error.code : undefined
      if (code === 'session-resident') return translate('dialog.resident')
      if (code === 'session-active') {
        const raw = Array.isArray(error.activity) ? error.activity : []
        const kinds = raw.map(entry => String(entry !== null && entry !== undefined && entry.kind ? entry.kind : entry)).join(', ')
        return translate('dialog.active', { kinds })
      }
      return translate('dialog.error', { message: messageOf(error) })
    }

    /**
     * Ask the Host to retire the Session.
     * @param sessionId - archived Session identity.
     * @returns the Host report, or null when the body is unreadable.
     */
    async function postPurge(sessionId) {
      const controller = new AbortController()
      const timer = setTimeout(() => { controller.abort() }, REQUEST_TIMEOUT_MS)
      try {
        const response = await fetch(PURGE_PATH, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ sessionId }),
          signal: controller.signal,
        })
        let payload = null
        try {
          payload = await response.json()
        } catch {
          payload = null
        }
        if (!response.ok) {
          const message = payload !== null && typeof payload.message === 'string'
            ? payload.message
            : `HTTP ${response.status}`
          const failure = new Error(message)
          if (payload !== null && typeof payload === 'object') {
            if (typeof payload.error === 'string') failure.code = payload.error
            if (Array.isArray(payload.activity)) failure.activity = payload.activity
          }
          throw failure
        }
        return payload
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') {
          throw new Error(translate('dialog.timeout'))
        }
        throw error
      } finally {
        clearTimeout(timer)
      }
    }

    /**
     * Re-pull the Session baseline from the Host, whose list is derived from
     * storage: a deleted Session therefore cannot survive the refresh. A row
     * that a racing pull re-introduced is refreshed once more, and a reload is
     * the last resort when no refresh can prove the row disappeared.
     * @param sessionId - the Session that was just deleted.
     */
    async function refreshSessionList(sessionId) {
      const sessions = runtime === null ? undefined : runtime.sessions
      if (sessions !== undefined && sessions !== null && typeof sessions.refresh === 'function') {
        try {
          await sessions.refresh()
          if (!presentInList(sessions, sessionId)) return
          await sessions.refresh()
          if (!presentInList(sessions, sessionId)) return
        } catch {
          // Fall through to the hard consistency path.
        }
      }
      if (typeof window !== 'undefined' && window.location !== undefined
        && typeof window.location.reload === 'function') {
        window.location.reload()
      }
    }

    /**
     * @param sessions - Client sessions service face.
     * @param sessionId - Session to look for.
     * @returns whether the Host-derived list still carries that id.
     */
    function presentInList(sessions, sessionId) {
      try {
        const snapshot = typeof sessions.list?.getSnapshot === 'function'
          ? sessions.list.getSnapshot()
          : undefined
        return snapshot !== undefined && snapshot !== null
          && Array.isArray(snapshot.ids) && snapshot.ids.includes(sessionId)
      } catch {
        return false
      }
    }

    /**
     * Surface a clean deletion with the shared notice overlay.
     * @param result - Host report.
     * @param title - display title used in the success text.
     */
    function notifyOutcome(result, title) {
      const menus = runtime === null ? undefined : runtime.contextMenus
      if (menus === undefined || typeof menus.notify !== 'function') return
      try {
        menus.notify(translate('toast.deleted', { title }), true)
      } catch {
        // Notice delivery is best-effort; the deletion already happened.
      }
    }

    /**
     * @param error - unknown thrown value.
     * @returns a printable message.
     */
    function messageOf(error) {
      return error instanceof Error ? error.message : String(error)
    }

    /** Trash glyph drawn for the shared menu icon slot, matching the shipped 14px line icons. */
    function TrashGlyph(props) {
      const size = props !== null && props !== undefined && typeof props.size === 'number' ? props.size : 14
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: false,
      },
      h('path', { d: 'M4.5 7h15' }),
      h('path', { d: 'M9.5 7V4.9c0-.5.4-.9.9-.9h3.2c.5 0 .9.4.9.9V7' }),
      h('path', { d: 'M6.8 7l.7 11.4c.05.9.8 1.6 1.7 1.6h5.6c.9 0 1.65-.7 1.7-1.6L17.2 7' }),
      h('path', { d: 'M10.2 10.6v6M13.8 10.6v6' }))
    }

    /** Styles for the confirmation surface; host tokens with safe fallbacks. */
    const CSS = `
.dsh-asp-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--dsw-alias-bg-mask-1,rgba(15,17,22,.34));backdrop-filter:var(--dsw-mask-blur,none);animation:dsh-asp-fade .12s ease-out}
.dsh-asp-panel{width:420px;max-width:100%;box-sizing:border-box;padding:24px;border-radius:var(--dsw-radius-panel,16px);border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);box-shadow:var(--dsw-elevation-prominent,0 24px 64px rgba(0,0,0,.28));color:var(--dsw-alias-label-primary);font-family:inherit;font-size:13px;line-height:1.6;animation:dsh-asp-rise .14s ease-out}
.dsh-asp-title{margin:0;font-size:16px;font-weight:600;line-height:1.4}
.dsh-asp-panel:focus{outline:none}
.dsh-asp-desc{margin:8px 0 0;color:var(--dsw-alias-label-secondary)}
.dsh-asp-identity{margin-top:14px;padding:10px 12px;border-radius:8px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1)}
.dsh-asp-name{font-weight:500;overflow-wrap:anywhere}
.dsh-asp-id{margin-top:4px;font-size:11px;color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere}
.dsh-asp-error{margin-top:12px;color:var(--dsw-alias-state-error-primary);font-size:12.5px;overflow-wrap:anywhere}
.dsh-asp-status{margin-top:12px;color:var(--dsw-alias-label-secondary);font-size:12.5px}
.dsh-asp-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:20px}
.dsh-asp-button{height:32px;padding:0 14px;border-radius:8px;font-size:13px;font-family:inherit;cursor:pointer;transition:background .12s ease,border-color .12s ease,color .12s ease,opacity .12s ease}
.dsh-asp-button:disabled{cursor:default;opacity:.55}
.dsh-asp-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.dsh-asp-cancel{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary)}
.dsh-asp-cancel:not(:disabled):hover{background:var(--dsw-alias-bg-layer-1)}
.dsh-asp-danger{border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-state-error-primary)}
.dsh-asp-danger:not(:disabled):hover{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-state-error-primary)}
@keyframes dsh-asp-fade{from{opacity:0}to{opacity:1}}
@keyframes dsh-asp-rise{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.dsh-asp-overlay,.dsh-asp-panel{animation:none}}
`

    /** Frame-wide confirmation surface; renders nothing while no request is pending. */
    function ConfirmDialog() {
      const current = usePurgeState()
      const open = current.req !== null
      const busy = current.phase === 'busy'
      const panelRef = React.useRef(null)
      const restoreRef = React.useRef(null)

      React.useEffect(() => {
        if (!open) return undefined
        restoreRef.current = document.activeElement
        const previousOverflow = document.body.style.overflow
        document.body.style.overflow = 'hidden'
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            cancelDelete()
            return
          }
          if (event.key !== 'Tab') return
          const panel = panelRef.current
          if (panel === null) return
          const focusable = panel.querySelectorAll('button:not(:disabled)')
          if (focusable.length === 0) {
            event.preventDefault()
            panel.focus()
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
        document.addEventListener('keydown', onKeyDown, true)
        const focusTimer = setTimeout(() => {
          const panel = panelRef.current
          const target = panel === null ? null : panel.querySelector('button:not(:disabled)')
          if (target !== null) target.focus()
          else if (panel !== null) panel.focus()
        }, 0)
        return () => {
          clearTimeout(focusTimer)
          document.removeEventListener('keydown', onKeyDown, true)
          document.body.style.overflow = previousOverflow
          const previous = restoreRef.current
          if (previous !== null && previous !== undefined && typeof previous.focus === 'function') {
            try {
              previous.focus()
            } catch {
              // The invoking row may have been removed with the Session.
            }
          }
        }
      }, [open])

      React.useEffect(() => {
        if (!busy) return
        const panel = panelRef.current
        if (panel !== null) panel.focus()
      }, [busy])

      if (!open) return null
      const t = translate
      return h('div', {
        className: 'dsh-asp-overlay',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget) cancelDelete()
        },
      },
      h('style', null, CSS),
      h('div', {
        ref: panelRef,
        className: 'dsh-asp-panel',
        tabIndex: -1,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': 'dsh-asp-title',
        'aria-describedby': 'dsh-asp-desc',
      },
      h('h2', { id: 'dsh-asp-title', className: 'dsh-asp-title' }, t('dialog.title')),
      h('p', { id: 'dsh-asp-desc', className: 'dsh-asp-desc' }, t('dialog.body')),
      h('div', { className: 'dsh-asp-identity' },
        h('div', { className: 'dsh-asp-name' }, current.req.title),
        h('div', { className: 'dsh-asp-id' }, `${t('dialog.id')} · ${current.req.sessionId}`),
      ),
      current.error === null ? null : h('div', { className: 'dsh-asp-error', role: 'alert' }, current.error),
      busy ? h('div', { className: 'dsh-asp-status', role: 'status' }, t('dialog.busy')) : null,
      h('div', { className: 'dsh-asp-actions' },
        h('button', {
          type: 'button',
          className: 'dsh-asp-button dsh-asp-cancel',
          disabled: busy,
          onClick: cancelDelete,
        }, t('dialog.cancel')),
        h('button', {
          type: 'button',
          className: 'dsh-asp-button dsh-asp-danger',
          disabled: busy,
          onClick: () => { void confirmDelete() },
        }, t('dialog.confirm')),
      )))
    }

    /**
     * Register the menu entry, its glyph, and the confirmation overlay.
     * @param ctx - Client plugin context.
     */
    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      translate = t
      runtime = { sessions: ctx.sessions, contextMenus: ctx.contextMenus }

      ctx.effect(() => ctx.locale.register(NS, DICTS), 'archived-session-purge: dictionaries')

      ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
        name: 'contextMenu.icon',
        key: ICON_KEY,
      }, TrashGlyph))

      ctx.effect(() => ctx.contextMenus.register({
        id: 'archivedSessionPurge.delete',
        target: 'session',
        order: 700,
        // The archive set decides visibility; watching the workspace snapshot
        // and the locale re-resolves the open menu when a row is archived,
        // restored, or the language changes underneath it.
        observe: () => [ctx.workspaces.list, ctx.locale],
        resolve: ({ sessionId, displayTitle }) => {
          const snapshot = ctx.workspaces.list.getSnapshot()
          const archived = snapshot !== undefined && snapshot !== null
            && Array.isArray(snapshot.archivedSessionIds)
            && snapshot.archivedSessionIds.includes(sessionId)
          if (!archived) return []
          return [{
            id: 'delete',
            label: t('menu.label'),
            icon: { key: ICON_KEY },
            danger: true,
            separatorBefore: true,
            afterContent: true,
            run: () => requestDelete(sessionId, displayTitle),
          }]
        },
      }), 'archived-session-purge: session menu action')

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'archivedSessionPurge.confirm',
      }, ConfirmDialog))
    }

    return { inject: ['contextMenus', 'slots', 'locale', 'workspaces', 'sessions'], apply }
  },
})
