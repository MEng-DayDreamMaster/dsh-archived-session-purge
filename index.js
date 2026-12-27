/**
 * Host half of `dsh-archived-session-purge`.
 *
 * DSH can archive a Session but never delete one, so this plugin adds the
 * missing terminal operation for archived Sessions only. A cold Session is
 * retired immediately. A Session that is still resident in this process cannot
 * be torn down safely from a plugin, because its Agent's disposer belongs to
 * the Session controller; deleting its files now would let the live copy
 * rewrite them. Such a Session is durably queued instead, and the queue is
 * completed on a later activation when the Session is cold.
 *
 * Immediate retirement performs the whole lifecycle:
 *
 * 1. prove the identity is a Session, and that no live Agent still holds it;
 * 2. locate the persisted artifact through `sessionPersistence`, never by
 *    guessing a path from the id;
 * 3. retire every registry reference (archive set, pin set, Workspace
 *    accounting) through the public `workspaceRegistry` mutations;
 * 4. forward `api-session/removed` so connected Clients drop the row;
 * 5. drop the projection-cache record and delete the per-Session directory;
 * 6. read both sides back and report what was proved, so the browser half can
 *    distinguish a clean deletion from a partial one.
 *
 * Deleting files is irreversible, so the durable references go first and a
 * registry failure rolls the archive flag back while the files are untouched.
 * The opposite failure direction — references retired, files lingering — can
 * never leave a clickable row behind, which is the invariant this plugin
 * exists to keep.
 */
import { lstat, rm } from 'node:fs/promises'
import { basename, dirname } from 'node:path'

export const name = 'archived-session-purge'
export const inject = ['connection', 'workspaceRegistry', 'sessionPersistence', 'storageDomain']

/** Exact route the authenticated connection channel dispatches to this plugin. */
const PURGE_PATH = '/api/archived-session-purge/delete'
/** Exact read-only route the browser uses to mirror the durable pending queue. */
const PENDING_PATH = '/api/archived-session-purge/pending'

/** Domain unit holding deferred deletion records across Host runs. */
const PENDING_DOMAIN = 'archived_session_purge'

/**
 * Sessions this plugin is retiring right now. Their own unarchive step must
 * not look like a user cancellation and erase the retry record.
 */
const retiring = new Set()

/**
 * Domain declaration. The storage facility validates records through a Zod
 * schema's `parse` method; this dependency-free plugin supplies the tiny
 * runtime-checking face it needs instead of importing a schema library.
 */
const PENDING_SPEC = Object.freeze({
  name: PENDING_DOMAIN,
  version: 1,
  tables: {
    pending: {
      valueSchema: Object.freeze({
        parse(value) {
          if (value === null || typeof value !== 'object' || Array.isArray(value)) {
            throw new TypeError('pending purge record must be an object')
          }
          if (typeof value.requestedAt !== 'number' || !Number.isFinite(value.requestedAt)) {
            throw new TypeError('pending purge record must carry a finite requestedAt')
          }
          if (value.startedAt !== undefined
            && (typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt))) {
            throw new TypeError('pending purge startedAt must be a finite number when present')
          }
          return value.startedAt === undefined
            ? { requestedAt: value.requestedAt }
            : { requestedAt: value.requestedAt, startedAt: value.startedAt }
        },
      }),
    },
  },
})

/**
 * Session identities are opaque branded strings: the shipped GUI uses both
 * `session-<uuid>` and bare UUIDs for subagent Sessions, so this check only
 * rejects values that could never be a single path segment.
 * @param value - candidate identity from the request body.
 * @returns whether the value is safe to compare against a path segment.
 */
function isSafeSessionId(value) {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= 200
    && value.trim() === value
    && value !== '.'
    && value !== '..'
    && !/[\u0000/\\]/u.test(value)
}

/**
 * Register the deletion route on the owner-only exact Fetch channel.
 * @param ctx - plugin context carrying the connection and the two storage services.
 */
export async function apply(ctx) {
  const pending = await openPendingStore(ctx)
  ctx.effect(
    () => ctx.connection.fetch.register({
      path: PURGE_PATH,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: request => purge(ctx, request, pending),
    }),
    'archived-session-purge: exact delete route',
  )
  ctx.effect(
    () => ctx.connection.fetch.register({
      path: PENDING_PATH,
      methods: ['GET'],
      requestBody: 'buffered',
      fetch: () => listPending(ctx, pending),
    }),
    'archived-session-purge: pending state route',
  )
  // Unarchiving is the documented way to retract a scheduled deletion. It can
  // arrive from any surface, so cancellation belongs to the Host operation,
  // not to one particular menu item.
  ctx.on('workspace/session-unarchiving', async (request) => {
    const sessionId = request !== null && typeof request === 'object' ? request.sessionId : undefined
    if (typeof sessionId !== 'string' || !isSafeSessionId(sessionId) || pending === null) return
    // The retirement itself unarchives the Session after all references are
    // cleared; that internal step must not delete the retry marker early.
    if (retiring.has(sessionId)) return
    await cancelQueuedPending(ctx, pending, sessionId)
  })
  // A deletion that was interrupted after the references moved but before the
  // row could disappear leaves an archived or pinned id without stored files.
  // Retire those dangling references once per activation, silently: an id that
  // cannot be opened again must not survive in either set.
  void reconcileDanglingReferences(ctx).catch((error) => {
    warn(ctx, `dangling-reference cleanup failed: ${messageOf(error)}`)
  })
  // Retry work that a previous process had to defer. A resident or active
  // Session stays queued; a Session that was unarchived while the queue was
  // dormant is simply forgotten.
  void sweepPending(ctx, pending).catch((error) => {
    warn(ctx, `pending-reference cleanup failed: ${messageOf(error)}`)
  })
}

/**
 * Open this plugin's durable pending queue. A failure leaves immediate
 * deletion available and reports the missing queue through the routes.
 * @param ctx - plugin context carrying the storage facility.
 * @returns the pending table, or null when the queue cannot be opened.
 */
async function openPendingStore(ctx) {
  try {
    const domain = await ctx.storageDomain.open(PENDING_SPEC)
    try {
      ctx.effect(() => () => domain.close(), 'archived-session-purge: pending store')
    } catch (error) {
      await domain.close().catch(() => {})
      throw error
    }
    return domain.table('pending')
  } catch (error) {
    warn(ctx, `pending purge queue unavailable: ${messageOf(error)}`)
    return null
  }
}

/**
 * @param ctx - plugin context.
 * @param sessionId - Session identity to test.
 * @returns whether this process still owns a live Agent or Session for it.
 */
function isResident(ctx, sessionId) {
  return ctx.get('agents')?.get(sessionId) !== undefined
    || ctx.get('sessions')?.get(sessionId) !== undefined
}

/**
 * @param ctx - plugin context.
 * @returns session ids the registry currently considers archived.
 */
function archivedIds(ctx) {
  return new Set(ctx.workspaceRegistry.archivedSessionIds)
}

/**
 * Forget a pending record without letting a storage fault obscure the main
 * answer.
 * @param ctx - plugin context used for diagnostics.
 * @param pending - pending table, when available.
 * @param sessionId - Session whose queued request is retired.
 */
async function forgetPending(ctx, pending, sessionId) {
  if (pending === null) return
  try {
    await pending.delete(sessionId)
  } catch (error) {
    warn(ctx, `could not drop pending purge for ${sessionId}: ${messageOf(error)}`)
  }
}

/**
 * Retract only a request that has not begun retiring. Once retirement touched
 * references, an unarchive can no longer cancel it safely.
 * @param ctx - plugin context used for diagnostics.
 * @param pending - pending table, when available.
 * @param sessionId - Session whose queued request is retracted.
 */
async function cancelQueuedPending(ctx, pending, sessionId) {
  if (pending === null) return
  const record = pending.get(sessionId)
  if (record === undefined || record.startedAt !== undefined) return
  try {
    await pending.delete(sessionId)
  } catch (error) {
    warn(ctx, `could not cancel pending purge for ${sessionId}: ${messageOf(error)}`)
  }
}

/**
 * Read the queue for the browser, omitting stale records whose Session was
 * unarchived while the plugin was inactive.
 * @param ctx - plugin context.
 * @param pending - pending table, when available.
 * @returns a no-store JSON response listing archived pending Sessions.
 */
function listPending(ctx, pending) {
  if (pending === null) {
    return json({
      ok: false,
      error: 'pending-unavailable',
      message: 'The pending purge queue is unavailable.',
    }, 503)
  }
  const archived = archivedIds(ctx)
  const records = []
  for (const [sessionId, record] of pending.entries()) {
    if (!archived.has(sessionId) || !isSafeSessionId(sessionId)) continue
    records.push(record.startedAt === undefined
      ? { sessionId, requestedAt: record.requestedAt }
      : { sessionId, requestedAt: record.requestedAt, startedAt: record.startedAt })
  }
  records.sort((left, right) => left.requestedAt - right.requestedAt
    || left.sessionId.localeCompare(right.sessionId))
  return json({ ok: true, pending: records })
}

/**
 * Complete queued deletions that became possible while no process held the
 * Session. This runs once per activation, before a user can normally act on
 * the new window. Resident or active Sessions remain queued.
 * @param ctx - plugin context.
 * @param pending - pending table, when available.
 */
async function sweepPending(ctx, pending) {
  if (pending === null) return
  for (const [sessionId] of [...pending.entries()]) {
    try {
      const record = pending.get(sessionId)
      if (record === undefined) continue
      if (!isSafeSessionId(sessionId)) {
        await pending.delete(sessionId)
        continue
      }
      // A queued-but-never-started request is retractable by unarchiving. A
      // started request may already have lost its references, so it must run
      // to completion even though the archive flag has moved.
      if (record.startedAt === undefined
        && !ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
        await pending.delete(sessionId)
        continue
      }
      if (isResident(ctx, sessionId)) continue
      let activity
      try {
        activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]))
      } catch (error) {
        warn(ctx, `could not check pending purge activity for ${sessionId}: ${messageOf(error)}`)
        continue
      }
      if (Array.isArray(activity) && activity.length > 0) continue
      if (record.startedAt === undefined) {
        // Last check before the irreversible step; an unarchive racing this
        // sweep wins by making the Session no longer archived.
        if (!ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
          await pending.delete(sessionId)
          continue
        }
        // Mark the request as started before touching any registry reference.
        // A crash then leaves enough information to finish the cleanup rather
        // than mistaking the intermediate state for a cancellation.
        await pending.put(sessionId, { requestedAt: record.requestedAt, startedAt: Date.now() })
      }
      const outcome = await retireOutcome(ctx, sessionId)
      if (outcome.body.ok) {
        await pending.delete(sessionId)
      } else {
        warn(ctx, `pending purge incomplete for ${sessionId}: ${outcome.body.error ?? 'files remain'}`)
        // A registry failure rolled the archive flag back, so the request is
        // still retractable by a later unarchive. Clear the progress marker.
        if (outcome.body.error === 'registry-write-failed'
          && ctx.workspaceRegistry.archivedSessionIds.includes(sessionId)) {
          try {
            await pending.put(sessionId, { requestedAt: record.requestedAt })
          } catch (error) {
            warn(ctx, `could not reset pending purge state for ${sessionId}: ${messageOf(error)}`)
          }
        }
      }
    } catch (error) {
      warn(ctx, `pending purge failed for ${sessionId}: ${messageOf(error)}`)
    }
  }
}

/**
 * Drop archived or pinned ids whose Session is provably no longer stored and
 * is not loaded in this process. A read failure proves nothing and is skipped.
 * @param ctx - plugin context carrying the registry and persistence services.
 */
async function reconcileDanglingReferences(ctx) {
  const registry = ctx.workspaceRegistry
  const persistence = ctx.sessionPersistence
  const loaded = id => ctx.get('sessions')?.get(id) !== undefined
    || ctx.get('agents')?.get(id) !== undefined
  const archived = [...registry.archivedSessionIds]
  for (const id of archived) {
    if (loaded(id)) continue
    let stored
    try {
      stored = (await persistence.stat(id)) !== undefined
    } catch {
      continue
    }
    if (stored) continue
    try {
      await registry.unarchiveSession(id)
      warn(ctx, `dropped dangling archived reference: ${id}`)
    } catch (error) {
      warn(ctx, `could not drop dangling archived reference ${id}: ${messageOf(error)}`)
      continue
    }
    for (const workspace of registry.list()) {
      try {
        await workspace.detachSession(id)
      } catch {
        // Accounting is a best-effort second side of the same reference.
      }
    }
  }
  for (const id of [...registry.pinnedSessionIds]) {
    if (loaded(id)) continue
    let stored
    try {
      stored = (await persistence.stat(id)) !== undefined
    } catch {
      continue
    }
    if (stored) continue
    try {
      await registry.unpinSession(id)
      warn(ctx, `dropped dangling pinned reference: ${id}`)
    } catch (error) {
      warn(ctx, `could not drop dangling pinned reference ${id}: ${messageOf(error)}`)
    }
  }
  await sweepProjectionCache(ctx, persistence, loaded)
}

/**
 * Drop cached checkpoint rows whose Session is not stored and not loaded. A
 * resident Session can rewrite its checkpoint while shutting down, so a cache
 * document may outlive the deletion that removed the log; it is derived data,
 * and a row with no Session behind it can never be read again.
 * @param ctx - plugin context.
 * @param persistence - session persistence service.
 * @param loaded - predicate for Sessions loaded in this process.
 */
async function sweepProjectionCache(ctx, persistence, loaded) {
  let table
  try {
    table = ctx.get('storageDomain')?.get?.('session_projcache')?.table?.('sessions')
  } catch {
    return
  }
  if (table === undefined || table === null || typeof table.keys !== 'function') return
  for (const id of [...table.keys()]) {
    if (loaded(id)) continue
    let stored
    try {
      stored = (await persistence.stat(id)) !== undefined
    } catch {
      continue
    }
    if (stored) continue
    try {
      await table.delete(id)
      warn(ctx, `dropped orphan projection cache: ${id}`)
    } catch (error) {
      warn(ctx, `could not drop orphan projection cache ${id}: ${messageOf(error)}`)
    }
  }
}

/**
 * Request shell: validate the envelope, queue a resident Session, and contain
 * every failure as a JSON answer instead of a broken socket.
 * @param ctx - plugin context.
 * @param request - buffered POST request.
 * @param pending - durable pending table, when available.
 * @returns JSON response describing the deletion or its refusal.
 */
async function purge(ctx, request, pending) {
  let input
  try {
    input = await request.json()
  } catch {
    return json({ ok: false, error: 'bad-json', message: 'Request body is not valid JSON.' }, 400)
  }
  const sessionId = input !== null && typeof input === 'object' && typeof input.sessionId === 'string'
    ? input.sessionId
    : ''
  if (!isSafeSessionId(sessionId)) {
    return json({ ok: false, error: 'bad-session-id', message: 'sessionId must be one Session identity.' }, 400)
  }
  const registry = ctx.workspaceRegistry
  if (!registry.archivedSessionIds.includes(sessionId)) {
    await cancelQueuedPending(ctx, pending, sessionId)
    return json({
      ok: false,
      error: 'session-not-archived',
      message: 'The session is no longer archived; its pending deletion was canceled.',
    }, 409)
  }
  // Running work blocks both immediate deletion and scheduling: a restart
  // must not silently destroy a live job, subagent, or reminder.
  let activity
  try {
    activity = await ctx.waterfall('workspace/session-activity', { sessionId }, () => Promise.resolve([]))
  } catch (error) {
    return json({ ok: false, error: 'activity-check-failed', message: messageOf(error) }, 500)
  }
  if (Array.isArray(activity) && activity.length > 0) {
    const kinds = activity.map(entry => String(entry && entry.kind ? entry.kind : entry)).join(', ')
    return json({
      ok: false,
      error: 'session-active',
      message: `The session still has running work: ${kinds}.`,
      activity,
    }, 409)
  }
  // A resident Session's Agent is owned by the Session controller; this plugin
  // has no safe way to tear it down and delete its files in the same process.
  // Preserve the intent and finish on a later activation, once the Agent is
  // cold. The archive marker and files stay untouched until then, so an
  // unarchive can still retract the request without a half-deleted Session.
  if (isResident(ctx, sessionId)) {
    if (pending === null) {
      return json({
        ok: false,
        error: 'pending-unavailable',
        message: 'The session is still loaded, and the pending purge queue is unavailable.',
      }, 503)
    }
    try {
      const existing = pending.get(sessionId)
      await pending.put(
        sessionId,
        existing !== undefined && existing.startedAt !== undefined
          ? existing
          : { requestedAt: Date.now() },
      )
    } catch (error) {
      return json({ ok: false, error: 'pending-write-failed', message: messageOf(error) }, 500)
    }
    // An unarchive may have won the race while the durable write was in
    // flight. Drop the stale request instead of scheduling a deleted row.
    if (!registry.archivedSessionIds.includes(sessionId)) {
      await cancelQueuedPending(ctx, pending, sessionId)
      return json({
        ok: false,
        error: 'session-not-archived',
        message: 'The session is no longer archived; its pending deletion was canceled.',
      }, 409)
    }
    return json({ ok: true, pending: true, sessionId }, 202)
  }
  try {
    const outcome = await retireOutcome(ctx, sessionId)
    if (outcome.body.ok) await forgetPending(ctx, pending, sessionId)
    return json(outcome.body, outcome.status)
  } catch (error) {
    warn(ctx, `purge failed for ${sessionId}: ${messageOf(error)}`)
    return json({ ok: false, error: 'purge-failed', message: messageOf(error) }, 500)
  }
}

/**
 * Retire one Session across both sides and verify the result.
 * @param ctx - plugin context.
 * @param sessionId - validated Session identity.
 * @returns HTTP status and body with the registry, file, and cache outcomes.
 */
async function retireOutcome(ctx, sessionId) {
  retiring.add(sessionId)
  try {
    return await retireSession(ctx, sessionId)
  } finally {
    retiring.delete(sessionId)
  }
}

/**
 * Perform the registry-first retirement and its read-back verification.
 * @param ctx - plugin context.
 * @param sessionId - validated Session identity.
 * @returns HTTP status and body with the registry, file, and cache outcomes.
 */
async function retireSession(ctx, sessionId) {
  const registry = ctx.workspaceRegistry
  const persistence = ctx.sessionPersistence
  const archived = registry.archivedSessionIds.includes(sessionId)
  const pinned = registry.pinnedSessionIds.includes(sessionId)
  const workspaces = registry.list()
  // Count what the visible projection reports, but detach from every Workspace:
  // detached accounting is durable, and a stale id must not survive merely
  // because the projection filtered it out.
  const accounted = workspaces.filter(workspace => workspace.sessionIds.includes(sessionId)).length
  const located = await locate(persistence, sessionId)

  const steps = []
  try {
    if (archived) {
      await registry.unarchiveSession(sessionId)
      steps.push('unarchive')
    }
    if (pinned) {
      await registry.unpinSession(sessionId)
      steps.push('unpin')
    }
    for (const workspace of workspaces) {
      await workspace.detachSession(sessionId)
      steps.push('detach')
    }
  } catch (error) {
    // Files are untouched here, so the Session can return to its archived
    // state and stay openable: no half-deleted row can survive this branch.
    let rollback = 'not-needed'
    if (steps.includes('unarchive')) {
      try {
        await registry.archiveSession(sessionId)
        rollback = 'restored'
      } catch (failure) {
        rollback = `failed: ${messageOf(failure)}`
      }
    }
    return {
      status: 500,
      body: {
        ok: false,
        error: 'registry-write-failed',
        message: messageOf(error),
        rollback,
      },
    }
  }

  // Connected Clients fold this forwarded event into their Session list; the
  // browser half additionally refreshes the list from the Host, so a lost
  // notification degrades to a reload rather than to a dead row.
  try {
    ctx.emit('api-session/removed', sessionId)
  } catch (error) {
    warn(ctx, `api-session/removed not delivered for ${sessionId}: ${messageOf(error)}`)
  }

  const cache = await dropProjectionCache(ctx, sessionId)
  const files = await removeArtifact(located.path, sessionId)
  const warnings = []
  if (typeof cache === 'string' && cache.startsWith('failed')) {
    warnings.push('projection-cache')
    warn(ctx, `projection cache not removed for ${sessionId}: ${cache}`)
  }

  const stored = await storedState(persistence, sessionId, files)
  if (stored === 'unknown') warnings.push('storage-unknown')
  const archivedNow = registry.archivedSessionIds.includes(sessionId)
  const stillAccounted = registry.list().some(workspace => workspace.sessionIds.includes(sessionId))
  const dirGone = files.dir === null ? true : await absent(files.dir)
  const ok = files.residual.length === 0 && stored === 'gone' && !archivedNow && !stillAccounted && dirGone

  return {
    status: 200,
    body: {
      ok,
      warnings,
      sessionId,
      wasArchived: archived,
      wasPinned: pinned,
      workspaceCount: accounted,
      registry: {
        unarchived: steps.includes('unarchive'),
        unpinned: steps.includes('unpin'),
        detached: accounted,
        archivedNow,
        stillAccounted,
      },
      files: {
        location: files.location,
        dir: files.dir,
        gone: files.gone,
        residual: files.residual,
      },
      cache,
    },
  }
}

/**
 * Resolve the per-Session artifact through the persistence backend itself.
 * `stat` is the cheap path; a failing or absent row falls back to one listing
 * so an inconsistent registry entry can still find and clean real files.
 * @param persistence - session persistence service.
 * @param sessionId - Session to locate.
 * @returns artifact path when one exists.
 */
async function locate(persistence, sessionId) {
  try {
    const snapshot = await persistence.stat(sessionId)
    const path = snapshot?.location?.path
    if (typeof path === 'string' && path.length > 0) return { path, source: 'stat' }
  } catch {
    // Unsupported or unreadable logs still reach the listing fallback.
  }
  try {
    const rows = await persistence.list()
    const row = rows.find(candidate => candidate?.header?.id === sessionId)
    const path = row?.location?.path
    if (typeof path === 'string' && path.length > 0) return { path, source: 'list' }
  } catch {
    // No artifact can be located; the registry side is still cleaned below.
  }
  return { path: undefined, source: 'none' }
}

/**
 * Delete the projection-cache record through the live domain, so the cache
 * service's in-memory view and the durable document stay in step. The record
 * is derived data: a failure here leaves no row behind and is reported only.
 * @param ctx - plugin context.
 * @param sessionId - Session whose checkpoint is dropped.
 * @returns a stable status token for the response.
 */
async function dropProjectionCache(ctx, sessionId) {
  try {
    const domain = ctx.get('storageDomain')?.get?.('session_projcache')
    if (domain === undefined || domain === null) return 'unavailable'
    await domain.table('sessions').delete(sessionId)
    return 'removed'
  } catch (error) {
    return `failed: ${messageOf(error)}`
  }
}

/**
 * The JSONL backend encodes a Session id into one filesystem-safe segment
 * (safe code units stay literal, everything else becomes `~XXXX`). This mirror
 * is used only to prove that a directory belongs to exactly this Session before
 * it is removed; a mismatch never widens the deletion.
 * @param raw - non-empty Session identity.
 * @returns the encoded single path segment.
 */
function encodeSegment(raw) {
  if (raw === '.') return '~002E'
  if (raw === '..') return '~002E~002E'
  let out = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    const ch = String.fromCharCode(code)
    if (ch !== '~' && /^[A-Za-z0-9._-]$/.test(ch)) out += ch
    else out += `~${code.toString(16).toUpperCase().padStart(4, '0')}`
  }
  return out
}

/**
 * Delete the Session-owned directory. A directory is removed only when its own
 * name proves it belongs to exactly this Session; any other layout falls back
 * to unlinking the single artifact file, never a parent directory.
 * @param location - backend-resolved artifact path, when one exists.
 * @param sessionId - the Session being deleted.
 * @returns what was deleted and what survived.
 */
async function removeArtifact(location, sessionId) {
  const residual = []
  let dir = null
  let gone = true
  if (typeof location === 'string' && location.length > 0) {
    const candidate = dirname(location)
    if (basename(candidate) === encodeSegment(sessionId)) {
      const info = await lstat(candidate).catch(() => undefined)
      if (info?.isDirectory() === true) {
        try {
          await rm(candidate, { recursive: true, force: true })
          dir = candidate
        } catch {
          residual.push(candidate)
        }
      } else if (info !== undefined) {
        // A symlink or file where the directory belongs: unlink the entry
        // itself, never the target it may point at.
        try {
          await rm(candidate, { force: true })
          dir = candidate
        } catch {
          residual.push(candidate)
        }
      }
      gone = await absent(candidate)
    } else if (basename(location).startsWith('session.')) {
      try {
        await rm(location, { force: true })
      } catch {
        residual.push(location)
      }
      gone = await absent(location)
    } else {
      residual.push(location)
    }
  }
  return { location: typeof location === 'string' ? location : null, dir, residual, gone }
}

/**
 * Read the persisted side back after deletion. A clean deletion must be
 * proved, not assumed: an unreadable backend is `unknown` (never success), and
 * only a provably absent artifact can settle a failed read.
 * @param persistence - session persistence service.
 * @param sessionId - deleted Session.
 * @param files - artifact result, used when the backend cannot answer.
 * @returns `'gone'`, `'present'`, or `'unknown'`.
 */
async function storedState(persistence, sessionId, files) {
  try {
    return (await persistence.stat(sessionId)) === undefined ? 'gone' : 'present'
  } catch {
    if (files.location === null) return 'unknown'
    return files.gone ? 'gone' : 'present'
  }
}

/**
 * @param path - absolute path.
 * @returns true when nothing exists at that path.
 */
async function absent(path) {
  try {
    await lstat(path)
    return false
  } catch {
    return true
  }
}

/**
 * @param body - JSON-compatible response body.
 * @param status - HTTP status.
 * @returns a no-store JSON response.
 */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

/**
 * @param error - unknown thrown value.
 * @returns a printable message.
 */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * @param ctx - plugin context whose logger may exist.
 * @param message - diagnostic text.
 */
function warn(ctx, message) {
  if (ctx.logger !== undefined && typeof ctx.logger.warn === 'function') ctx.logger.warn(message)
}
