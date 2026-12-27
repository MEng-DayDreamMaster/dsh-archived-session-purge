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
    const PENDING_PATH = '/api/archived-session-purge/pending'
    const ICON_KEY = 'archivedSessionPurge.trash'
    const REQUEST_TIMEOUT_MS = 20000

    const DICTS = {
      zh: {
        'menu.label': '永久删除会话',
        'menu.pending': '已安排删除',
        'dialog.title': '永久删除此会话？',
        'dialog.body': '这会从所有列表、工作区与归档记录中移除该会话，并删除它在本机的全部日志文件。删除后无法恢复，也无法重新打开。若会话仍被当前运行的 DSH 加载着，删除会安排到下次启动时完成；在此之前取消归档即可撤销。附件文件不在此次删除范围内。',
        'dialog.id': '会话 ID',
        'dialog.cancel': '取消',
        'dialog.confirm': '永久删除',
        'dialog.busy': '正在删除…',
        'dialog.pendingUnavailable': '该会话仍被当前运行的 DSH 加载着，但暂时无法保存待删除安排。请稍后重试，或重启 DSH 后再删除。',
        'dialog.notArchived': '该会话已不在归档列表中，待删除安排已取消。',
        'dialog.active': '该会话仍有进行中的工作：{kinds}。请先停止后再删除。',
        'dialog.error': '删除失败：{message}',
        'dialog.partial': '会话记录已清理，但仍有本地文件未删除：{path}。请重试。',
        'dialog.incomplete': '清理未完成，请重试。',
        'dialog.timeout': '删除请求超时，请重试。',
        'toast.deleted': '已永久删除“{title}”',
        'toast.pending': '已安排删除“{title}”，重启后将永久销毁会话；重启前取消归档可撤销',
        'hover.pending': '已安排删除，重启后将永久销毁会话',
        'row.pending.aria': '已安排删除，重启后将永久销毁此会话',
      },
      en: {
        'menu.label': 'Delete session permanently',
        'menu.pending': 'Deletion scheduled',
        'dialog.title': 'Delete this session permanently?',
        'dialog.body': 'This removes the session from every list, workspace, and archived record, and deletes all of its log files on this machine. It cannot be restored or reopened. If the session is still loaded in the running DSH, deletion is scheduled to finish after the next restart; unarchive it before then to cancel. Attachments are not deleted.',
        'dialog.id': 'Session ID',
        'dialog.cancel': 'Cancel',
        'dialog.confirm': 'Delete permanently',
        'dialog.busy': 'Deleting…',
        'dialog.pendingUnavailable': 'This session is still loaded in the running DSH, and a deferred deletion cannot be saved right now. Try again later, or restart DSH and delete it again.',
        'dialog.notArchived': 'This session is no longer archived; its scheduled deletion was canceled.',
        'dialog.active': 'The session still has running work: {kinds}. Stop it before deleting.',
        'dialog.error': 'Delete failed: {message}',
        'dialog.partial': 'The session records were cleaned up, but some local files remain: {path}. Retry to finish.',
        'dialog.incomplete': 'Cleanup is incomplete. Retry.',
        'dialog.timeout': 'The delete request timed out. Retry.',
        'toast.deleted': 'Permanently deleted “{title}”.',
        'toast.pending': 'Deletion of “{title}” is scheduled. It will be permanently destroyed after restart; unarchive it before then to cancel.',
        'hover.pending': 'Deletion scheduled. The session will be permanently destroyed after restart.',
        'row.pending.aria': 'Deletion scheduled; this session will be permanently destroyed after restart.',
      },
      ja: {
        'menu.label': 'セッションを完全に削除',
        'menu.pending': '削除を予約済み',
        'dialog.title': 'このセッションを完全に削除しますか？',
        'dialog.body': 'すべての一覧、ワークスペース、アーカイブ記録から削除し、この端末上のログファイルも削除します。元に戻すことも、再度開くこともできません。セッションが実行中の DSH に読み込まれている場合、削除は次回起動時に完了するよう予約されます。その前にアーカイブを解除すると取り消せます。添付ファイルは削除されません。',
        'dialog.id': 'セッション ID',
        'dialog.cancel': 'キャンセル',
        'dialog.confirm': '完全に削除',
        'dialog.busy': '削除中…',
        'dialog.pendingUnavailable': 'このセッションは実行中の DSH に読み込まれていますが、削除の予約を保存できません。しばらくしてから再試行するか、DSH を再起動してから削除してください。',
        'dialog.notArchived': 'このセッションはアーカイブされていません。削除の予約は取り消されました。',
        'dialog.active': 'このセッションには実行中の作業があります：{kinds}。停止してから削除してください。',
        'dialog.error': '削除に失敗しました：{message}',
        'dialog.partial': 'セッションの記録は片付けましたが、ローカルファイルが残っています：{path}。再試行してください。',
        'dialog.incomplete': '後片付けが完了していません。再試行してください。',
        'dialog.timeout': '削除リクエストがタイムアウトしました。再試行してください。',
        'toast.deleted': '「{title}」を完全に削除しました。',
        'toast.pending': '「{title}」の削除を予約しました。再起動後に完全に破棄されます。再起動前にアーカイブを解除すると取り消せます。',
        'hover.pending': '削除を予約しました。再起動後にセッションは完全に破棄されます。',
        'row.pending.aria': '削除を予約済み。再起動後にこのセッションは完全に破棄されます。',
      },
      es: {
        'menu.label': 'Eliminar sesión permanentemente',
        'menu.pending': 'Eliminación programada',
        'dialog.title': '¿Eliminar esta sesión permanentemente?',
        'dialog.body': 'Se quitará de todas las listas, espacios de trabajo y registros archivados, y se borrarán todos sus archivos de registro en este equipo. No se puede restaurar ni volver a abrir. Si la sesión sigue cargada en el DSH en ejecución, la eliminación se programará para completarse tras el próximo reinicio; desarchívala antes para cancelarla. Los archivos adjuntos no se eliminan.',
        'dialog.id': 'ID de sesión',
        'dialog.cancel': 'Cancelar',
        'dialog.confirm': 'Eliminar permanentemente',
        'dialog.busy': 'Eliminando…',
        'dialog.pendingUnavailable': 'La sesión sigue cargada en el DSH en ejecución y no se puede guardar una eliminación programada ahora mismo. Reintenta más tarde o reinicia DSH y vuelve a eliminarla.',
        'dialog.notArchived': 'La sesión ya no está archivada; su eliminación programada se canceló.',
        'dialog.active': 'La sesión aún tiene trabajo en curso: {kinds}. Detenlo antes de eliminar.',
        'dialog.error': 'Error al eliminar: {message}',
        'dialog.partial': 'Se limpiaron los registros de la sesión, pero quedan archivos locales: {path}. Reintenta para terminar.',
        'dialog.incomplete': 'La limpieza quedó incompleta. Reintenta.',
        'dialog.timeout': 'La solicitud de eliminación agotó el tiempo. Reintenta.',
        'toast.deleted': 'Se eliminó permanentemente «{title}».',
        'toast.pending': 'Se programó la eliminación de «{title}». Se destruirá permanentemente después de reiniciar; desarchívala antes para cancelar.',
        'hover.pending': 'Eliminación programada. La sesión se destruirá permanentemente después de reiniciar.',
        'row.pending.aria': 'Eliminación programada; esta sesión se destruirá permanentemente después de reiniciar.',
      },
      fr: {
        'menu.label': 'Supprimer définitivement la session',
        'menu.pending': 'Suppression programmée',
        'dialog.title': 'Supprimer définitivement cette session ?',
        'dialog.body': 'La session sera retirée de toutes les listes, espaces de travail et archives, et tous ses fichiers journaux sur cet appareil seront supprimés. Elle ne pourra être ni restaurée ni rouverte. Si la session est encore chargée dans le DSH en cours, la suppression sera programmée pour s’achever au prochain redémarrage ; désarchivez-la avant pour l’annuler. Les fichiers joints ne sont pas supprimés.',
        'dialog.id': 'ID de session',
        'dialog.cancel': 'Annuler',
        'dialog.confirm': 'Supprimer définitivement',
        'dialog.busy': 'Suppression…',
        'dialog.pendingUnavailable': 'La session est encore chargée dans le DSH en cours et une suppression programmée ne peut pas être enregistrée pour le moment. Réessayez plus tard ou redémarrez DSH avant de la supprimer.',
        'dialog.notArchived': 'La session n’est plus archivée ; sa suppression programmée a été annulée.',
        'dialog.active': 'La session a encore du travail en cours : {kinds}. Arrêtez-le avant de supprimer.',
        'dialog.error': 'Échec de la suppression : {message}',
        'dialog.partial': 'Les enregistrements de la session sont nettoyés, mais des fichiers locaux subsistent : {path}. Réessayez pour terminer.',
        'dialog.incomplete': 'Le nettoyage est incomplet. Réessayez.',
        'dialog.timeout': 'La demande de suppression a expiré. Réessayez.',
        'toast.deleted': '« {title} » supprimé définitivement.',
        'toast.pending': 'La suppression de « {title} » est programmée. Elle sera définitivement détruite après le redémarrage ; désarchivez-la avant pour l’annuler.',
        'hover.pending': 'Suppression programmée. La session sera définitivement détruite après le redémarrage.',
        'row.pending.aria': 'Suppression programmée ; cette session sera définitivement détruite après le redémarrage.',
      },
      de: {
        'menu.label': 'Sitzung endgültig löschen',
        'menu.pending': 'Löschen geplant',
        'dialog.title': 'Diese Sitzung endgültig löschen?',
        'dialog.body': 'Die Sitzung wird aus allen Listen, Arbeitsbereichen und Archivaufzeichnungen entfernt und alle zugehörigen Protokolldateien auf diesem Gerät werden gelöscht. Sie kann weder wiederhergestellt noch erneut geöffnet werden. Ist die Sitzung noch im laufenden DSH geladen, wird das Löschen für den Abschluss nach dem nächsten Neustart geplant; archiviere sie vorher zurück, um es abzubrechen. Anhänge werden nicht gelöscht.',
        'dialog.id': 'Sitzungs-ID',
        'dialog.cancel': 'Abbrechen',
        'dialog.confirm': 'Endgültig löschen',
        'dialog.busy': 'Wird gelöscht…',
        'dialog.pendingUnavailable': 'Die Sitzung ist noch im laufenden DSH geladen, und ein geplantes Löschen kann derzeit nicht gespeichert werden. Versuche es später erneut oder starte DSH neu und lösche sie dann erneut.',
        'dialog.notArchived': 'Die Sitzung ist nicht mehr archiviert; das geplante Löschen wurde abgebrochen.',
        'dialog.active': 'Die Sitzung hat noch laufende Arbeit: {kinds}. Beende sie vor dem Löschen.',
        'dialog.error': 'Löschen fehlgeschlagen: {message}',
        'dialog.partial': 'Die Sitzungsdaten wurden bereinigt, aber einige lokale Dateien bleiben: {path}. Versuche es erneut, um abzuschließen.',
        'dialog.incomplete': 'Die Bereinigung ist unvollständig. Versuche es erneut.',
        'dialog.timeout': 'Die Löschanfrage ist abgelaufen. Versuche es erneut.',
        'toast.deleted': '„{title}“ endgültig gelöscht.',
        'toast.pending': 'Das Löschen von „{title}“ ist geplant. Die Sitzung wird nach dem Neustart endgültig zerstört; archiviere sie vorher zurück, um es abzubrechen.',
        'hover.pending': 'Löschen geplant. Die Sitzung wird nach dem Neustart endgültig zerstört.',
        'row.pending.aria': 'Löschen geplant; diese Sitzung wird nach dem Neustart endgültig zerstört.',
      },
      ru: {
        'menu.label': 'Удалить сеанс навсегда',
        'menu.pending': 'Удаление запланировано',
        'dialog.title': 'Удалить этот сеанс навсегда?',
        'dialog.body': 'Сеанс будет удалён из всех списков, рабочих областей и архивных записей, а все его файлы журнала на этом устройстве будут удалены. Восстановить или снова открыть его нельзя. Если сеанс всё ещё загружен в работающий DSH, удаление будет запланировано на завершение после следующего перезапуска; до этого разархивируйте его, чтобы отменить. Вложения не удаляются.',
        'dialog.id': 'ID сеанса',
        'dialog.cancel': 'Отмена',
        'dialog.confirm': 'Удалить навсегда',
        'dialog.busy': 'Удаление…',
        'dialog.pendingUnavailable': 'Сеанс всё ещё загружен в работающий DSH, и отложенное удаление сейчас нельзя сохранить. Повторите попытку позже или перезапустите DSH и удалите его снова.',
        'dialog.notArchived': 'Сеанс больше не находится в архиве; запланированное удаление отменено.',
        'dialog.active': 'В сеансе ещё выполняется работа: {kinds}. Остановите её перед удалением.',
        'dialog.error': 'Не удалось удалить: {message}',
        'dialog.partial': 'Записи сеанса очищены, но локальные файлы остались: {path}. Повторите попытку.',
        'dialog.incomplete': 'Очистка не завершена. Повторите попытку.',
        'dialog.timeout': 'Запрос на удаление истёк. Повторите попытку.',
        'toast.deleted': 'Сеанс «{title}» удалён навсегда.',
        'toast.pending': 'Удаление сеанса «{title}» запланировано. После перезапуска он будет полностью уничтожен; до этого разархивируйте его, чтобы отменить.',
        'hover.pending': 'Удаление запланировано. После перезапуска сеанс будет полностью уничтожен.',
        'row.pending.aria': 'Удаление запланировано; после перезапуска этот сеанс будет полностью уничтожен.',
      },
      pt: {
        'menu.label': 'Excluir sessão permanentemente',
        'menu.pending': 'Exclusão agendada',
        'dialog.title': 'Excluir esta sessão permanentemente?',
        'dialog.body': 'A sessão será removida de todas as listas, áreas de trabalho e registros arquivados, e todos os seus arquivos de log neste dispositivo serão apagados. Não é possível restaurar nem reabrir. Se a sessão ainda estiver carregada no DSH em execução, a exclusão será agendada para terminar após a próxima reinicialização; desarquive-a antes para cancelar. Os anexos não são excluídos.',
        'dialog.id': 'ID da sessão',
        'dialog.cancel': 'Cancelar',
        'dialog.confirm': 'Excluir permanentemente',
        'dialog.busy': 'Excluindo…',
        'dialog.pendingUnavailable': 'A sessão ainda está carregada no DSH em execução e não é possível salvar uma exclusão agendada agora. Tente novamente mais tarde ou reinicie o DSH e exclua novamente.',
        'dialog.notArchived': 'A sessão não está mais arquivada; a exclusão agendada foi cancelada.',
        'dialog.active': 'A sessão ainda tem trabalho em andamento: {kinds}. Pare-o antes de excluir.',
        'dialog.error': 'Falha ao excluir: {message}',
        'dialog.partial': 'Os registros da sessão foram limpos, mas restam arquivos locais: {path}. Tente novamente para concluir.',
        'dialog.incomplete': 'A limpeza ficou incompleta. Tente novamente.',
        'dialog.timeout': 'A solicitação de exclusão expirou. Tente novamente.',
        'toast.deleted': '“{title}” excluída permanentemente.',
        'toast.pending': 'A exclusão de “{title}” foi agendada. Ela será destruída permanentemente após reiniciar; desarquive-a antes para cancelar.',
        'hover.pending': 'Exclusão agendada. A sessão será destruída permanentemente após reiniciar.',
        'row.pending.aria': 'Exclusão agendada; esta sessão será destruída permanentemente após reiniciar.',
      },
    }

    /** Latest bound translator; `apply` replaces it on every activation. */
    let translate = key => key
    /** Client services the confirm flow needs; set by `apply`. */
    let runtime = null

    /**
     * Mirror of the Host pending queue. The Host is authoritative; this
     * snapshot only drives row decoration and the context-menu state.
     */
    let pendingSnapshot = { ids: [] }
    let pendingSet = new Set()
    const pendingListeners = new Set()

    /** Notify every pending-state subscriber, containing their failures. */
    function notifyPending() {
      for (const listener of pendingListeners) {
        try {
          listener()
        } catch {
          // Decoration must not break the session list.
        }
      }
    }

    /**
     * Replace the pending-id snapshot with a deduplicated, safe list.
     * @param ids - Session identities from the Host or a local action.
     */
    function publishPending(ids) {
      const next = []
      const seen = new Set()
      for (const id of ids) {
        if (typeof id !== 'string' || id.length === 0 || seen.has(id)) continue
        seen.add(id)
        next.push(id)
      }
      pendingSnapshot = { ids: next }
      pendingSet = seen
      notifyPending()
    }

    /** Re-publish the same ids when only the locale changed. */
    function touchPending() {
      pendingSnapshot = { ids: pendingSnapshot.ids }
      notifyPending()
    }

    /** Observable source consumed by `contextMenus.observe`. */
    const pendingSource = {
      getSnapshot() {
        return pendingSnapshot
      },
      subscribe(listener) {
        pendingListeners.add(listener)
        return () => { pendingListeners.delete(listener) }
      },
    }

    /** Subscribe a slot component to the pending snapshot. */
    function usePendingState() {
      const [snapshot, setSnapshot] = React.useState(pendingSnapshot)
      React.useEffect(() => {
        setSnapshot(pendingSnapshot)
        return pendingSource.subscribe(() => { setSnapshot(pendingSnapshot) })
      }, [])
      return snapshot
    }

    /**
     * Refresh the pending snapshot from the Host. A failed read leaves the
     * existing decoration in place instead of making rows flicker.
     */
    async function refreshPending() {
      try {
        const response = await fetch(PENDING_PATH, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
        })
        if (!response.ok) return
        const payload = await response.json()
        if (payload === null || typeof payload !== 'object' || payload.ok !== true
          || !Array.isArray(payload.pending)) return
        publishPending(payload.pending.map(entry => entry !== null && typeof entry === 'object'
          ? entry.sessionId
          : undefined))
      } catch {
        // A later focus refresh can restore the mirror.
      }
    }

    /**
     * Mark one Session scheduled without waiting for a round trip.
     * @param sessionId - Session the Host accepted into its pending queue.
     */
    function markPending(sessionId) {
      if (pendingSet.has(sessionId)) return
      publishPending([...pendingSnapshot.ids, sessionId])
    }

    /**
     * Forget one scheduled Session after a clean immediate deletion.
     * @param sessionId - Session no longer pending.
     */
    function clearPending(sessionId) {
      if (!pendingSet.has(sessionId)) return
      publishPending(pendingSnapshot.ids.filter(id => id !== sessionId))
    }

    /**
     * Drop pending ids that are no longer archived. Unarchiving is the Host's
     * cancellation path; this only keeps the local decoration aligned.
     * @param archivedIds - current archive set from the workspace snapshot.
     */
    function prunePending(archivedIds) {
      const archived = new Set(archivedIds)
      const next = pendingSnapshot.ids.filter(id => archived.has(id))
      if (next.length !== pendingSnapshot.ids.length) publishPending(next)
    }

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
        if (result.pending === true) {
          markPending(req.sessionId)
          setState({ req: null, phase: 'idle', error: null })
          notifyScheduled(req.title)
          return
        }
        clearPending(req.sessionId)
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
      if (code === 'pending-unavailable' || code === 'session-resident') {
        return translate('dialog.pendingUnavailable')
      }
      if (code === 'session-not-archived') return translate('dialog.notArchived')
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
     * Surface a scheduled deletion with the shared notice overlay.
     * @param title - display title used in the notice.
     */
    function notifyScheduled(title) {
      const menus = runtime === null ? undefined : runtime.contextMenus
      if (menus === undefined || typeof menus.notify !== 'function') return
      try {
        menus.notify(translate('toast.pending', { title }), true)
      } catch {
        // Notice delivery is best-effort; the Host queue already holds the request.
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

    /** Styles for pending decorations; host tokens, no literal colors. */
    const PENDING_CSS = `
.dsh-asp-hover-pending{font-size:12px;line-height:20px;font-weight:500;color:var(--dsw-alias-hovercard-label-primary)}
.dsh-asp-pending-mark{display:inline-flex;align-items:center;justify-content:center;flex:none;color:var(--dsw-alias-state-error-primary)}
`

    /**
     * Escape a value for use inside a quoted CSS attribute selector.
     * @param value - Session identity already accepted by the Host.
     * @returns the escaped text content of the CSS string.
     */
    function escapeCssString(value) {
      return String(value)
        .replace(/\\/g, '\\\\')
        .replace(/"/g, '\\"')
        .replace(/\r/g, '\\d ')
        .replace(/\n/g, '\\a ')
    }

    /**
     * Build one row tint rule. The tint is a background image, so the host's
     * hover, selected, and menu-open fills stay visible underneath it and CSS
     * module ordering cannot erase the marker.
     * @param sessionId - pending Session identity.
     * @returns a row-scoped CSS rule.
     */
    function pendingRowRule(sessionId) {
      const selector = `[data-row-key="session:${escapeCssString(sessionId)}"]`
      const tint = 'color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent)'
      return `${selector}{background-image:linear-gradient(${tint},${tint})}`
    }

    /**
     * Live stylesheet for pending rows. Slot ownership removes it with the
     * plugin; the style element is rendered by React, never appended to DOM.
     */
    function PendingStyles() {
      const snapshot = usePendingState()
      return h('style', null, PENDING_CSS + snapshot.ids.map(pendingRowRule).join(''))
    }

    /**
     * One extra line in the Session hover card while deletion is scheduled.
     * @param props - slot props carrying the Session identity.
     */
    function PendingHoverLine(props) {
      usePendingState()
      const sessionId = props !== null && props !== undefined ? props.sessionId : undefined
      if (typeof sessionId !== 'string' || !pendingSet.has(sessionId)) return null
      return h('div', { className: 'dsh-asp-hover-pending' }, translate('hover.pending'))
    }

    /**
     * Non-interactive pending marker at the end of the session row. It gives
     * the state a non-color cue and an accessible label; hovering hides it
     * together with the resting strip and reveals the full hover-card line.
     * @param props - slot props carrying the Session identity.
     */
    function PendingTrailingIcon(props) {
      usePendingState()
      const sessionId = props !== null && props !== undefined ? props.sessionId : undefined
      if (typeof sessionId !== 'string' || !pendingSet.has(sessionId)) return null
      const label = translate('row.pending.aria')
      return h('span', {
        className: 'dsh-asp-pending-mark',
        role: 'img',
        'aria-label': label,
        title: label,
      }, h(TrashGlyph, { size: 12 }))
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
      ctx.effect(() => ctx.locale.subscribe(touchPending), 'archived-session-purge: pending locale')
      ctx.effect(() => {
        void refreshPending()
        const list = ctx.workspaces.list
        const unsubscribe = list !== undefined && list !== null && typeof list.subscribe === 'function'
          ? list.subscribe(() => {
            const snapshot = list.getSnapshot()
            prunePending(snapshot !== null && snapshot !== undefined
              && Array.isArray(snapshot.archivedSessionIds)
              ? snapshot.archivedSessionIds
              : [])
          })
          : undefined
        const onFocus = () => { void refreshPending() }
        const onVisibility = () => {
          if (document.visibilityState === 'visible') void refreshPending()
        }
        window.addEventListener('focus', onFocus)
        document.addEventListener('visibilitychange', onVisibility)
        return () => {
          if (typeof unsubscribe === 'function') unsubscribe()
          window.removeEventListener('focus', onFocus)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, 'archived-session-purge: pending mirror')

      ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
        name: 'contextMenu.icon',
        key: ICON_KEY,
      }, TrashGlyph))

      ctx.slots.inject('sidebar.session.row.hover', () => ctx.slots.register({
        name: 'sidebar.session.row.hover',
        id: 'archivedSessionPurge.pendingHover',
        order: 100,
      }, PendingHoverLine))

      ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
        name: 'sidebar.session.row.trailing',
        id: 'archivedSessionPurge.pendingMark',
        order: 100,
      }, PendingTrailingIcon))

      ctx.effect(() => ctx.contextMenus.register({
        id: 'archivedSessionPurge.delete',
        target: 'session',
        order: 700,
        // The archive set decides visibility; watching the workspace snapshot
        // and the locale re-resolves the open menu when a row is archived,
        // restored, or the language changes underneath it. The pending source
        // swaps the destructive action for its scheduled state.
        observe: () => [
          ctx.workspaces.list,
          ctx.locale,
          pendingSource,
        ],
        resolve: ({ sessionId, displayTitle }) => {
          const snapshot = ctx.workspaces.list.getSnapshot()
          const archived = snapshot !== undefined && snapshot !== null
            && Array.isArray(snapshot.archivedSessionIds)
            && snapshot.archivedSessionIds.includes(sessionId)
          if (!archived) return []
          if (pendingSet.has(sessionId)) {
            return [{
              id: 'pending',
              label: t('menu.pending'),
              icon: { key: ICON_KEY },
              disabled: true,
              separatorBefore: true,
              afterContent: true,
              run: () => {},
            }]
          }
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

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'archivedSessionPurge.pendingStyles',
      }, PendingStyles))
    }

    return { inject: ['contextMenus', 'slots', 'locale', 'workspaces', 'sessions'], apply }
  },
})
