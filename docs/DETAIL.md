# Archived session purge

DSH can archive a Session but has no operation that deletes one. This plugin
adds that terminal step for archived Sessions and keeps the two sides in step:
the durable references (archive set, pin set, Workspace accounting) and the
local files (the Session log directory and its projection-cache record).

## Usage

1. Archive a Session as usual, then switch the sidebar to the archived view
   (or "all conversations").
2. Right-click the archived row, or open its "…" menu.
3. Choose **Delete session permanently** (red, below **Unarchive**).
4. One dialog explains the consequence and shows the Session title and id.
   Confirming deletes; cancelling changes nothing.
5. If the Session is cold, the row disappears because the Client re-reads the
   Host Session list.
6. If the Session is still loaded in the running Host, the confirmation
   schedules deletion instead. The archived row gets a pale red background and
   a pending marker, the permanent-delete menu item becomes a disabled
   **Deletion scheduled** entry, and the hover card adds **Deletion scheduled.
   The session will be permanently destroyed after restart.** The row is
   removed when the next Host activation completes the queued deletion.

Unarchiving a Session before that activation retracts its scheduled deletion
from any surface, including the search result's unarchive control. Re-archiving
later does not restore the previous request.

## What it removes

- the id from the registry-global archive set and pin set;
- the id from every Workspace's Session accounting;
- the projection-cache record (`session_projcache`);
- the Session's own log directory, including every generation file inside it.

While a Session is still loaded, only the pending request is stored; none of
these references or files are touched early. This keeps unarchiving a safe,
reversible cancellation and avoids leaving a half-deleted Session that a live
Agent can rewrite.

Attachments (`~/.dsh/attachments`) are content-addressed and shared with other
Sessions, so they are intentionally left alone.

## Consistency rules

The identity is resolved through `sessionPersistence` rather than guessed from
the id. A directory is deleted only when its own name proves it belongs to that
Session; any other layout falls back to unlinking the single log file.

When the two sides disagree — an archived id whose files are already gone, or
files whose registry references were lost — the plugin does not refuse: it
cleans whichever side still has a reference, then reports the outcome.

A Session that is still loaded in the Host is queued instead of refused. DSH
keeps an idle Agent for the rest of the process once a Session was opened or
used, and only its owner, the Session controller, holds the capability to
dispose it. This plugin therefore cannot safely delete a resident Session's
files in the same process: the live copy would rewrite them and keep the row
visible. The pending request is durable; the next Host activation retries it
and, once the Session is cold, runs the normal registry-first retirement.
Before deleting, it rechecks that the Session is still archived, resident-free,
and without running work.

Unarchiving dispatches `workspace/session-unarchiving` before the archive flag
changes, and the plugin removes that id from the pending queue there while the
request has not started retiring. Before touching any reference, a sweep marks
the request as started; from then on it must run to completion, and the marker
is removed only after the whole retirement succeeds. This makes a crash
between reference cleanup and file cleanup recoverable instead of leaving
orphaned files. Running work (a turn, job, subagent, or scheduled reminder) is
still refused through the same `workspace/session-activity` admission seam the
archive flow uses.

The pending queue lives in its own Host storage domain,
`archived_session_purge`, and reaches the browser through the authenticated
exact route `GET /api/archived-session-purge/pending`. The Client mirrors it,
prunes entries when the archive snapshot drops an id, and refreshes on focus
and visibility changes so another window's cancellation converges.

Registry cleanup happens before file deletion. A registry failure rolls the
archive flag back while the files are untouched, so the Session stays usable.
A file-deletion failure after the references were retired leaves orphaned
files only, never a clickable row that cannot be opened. On an immediate
delete the dialog stays open with the residue path, and retrying re-runs the
same idempotent cleanup; a queued delete keeps its retry record instead.

## Limitations

- Only archived Sessions expose the action; unarchived Sessions do not.
- There is no undo and no trash retention.
- A Session that is still loaded is not deleted immediately; cleanup finishes
  on the next Host activation, and its disk space is released only then.
- The pending row tint relies on the current Session row's `data-row-key`
  marker. If a future DSH release changes that marker, only the tint is lost;
  the pending icon, hover line, disabled menu entry, and cancellation still
  work.
- The host hides the row's trailing slot while the row is hovered, has
  keyboard focus, or has an open menu. Keyboard-only and hoverless users do not
  get the full hover-card sentence; the tint and the disabled **Deletion
  scheduled** menu entry carry the state for them.
- Disabling the plugin pauses the pending queue and its unarchive listener;
  re-enabling it resumes cleanup. If the Session is still unarchived at the
  next sweep, its stale request is dropped. If it is unarchived and then
  archived again while the plugin is disabled, the old request is
  indistinguishable from a fresh archive and may still run at startup; keep
  the plugin enabled while using unarchive to cancel.
- A single confirmation dialog is used; a second confirm step is intentionally
  not part of this plugin.
- The projection cache is derived data: if its record cannot be dropped, the
  deletion still succeeds and the failure is logged rather than shown.
- The local route trusts the authenticated owner-only Fetch channel and
  re-checks that the Session is still archived before queueing or deleting it.
