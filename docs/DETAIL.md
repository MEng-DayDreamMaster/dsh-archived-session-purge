# Archived session purge

DSH can archive a Session but has no operation that deletes one. This plugin
adds that terminal step for archived Sessions and keeps the two sides in step:
the durable references (archive set, pin set, Workspace accounting) and the
local files (the Session log directory and its projection-cache record).

## Usage

1. Archive a Session as usual, then switch the sidebar to the archived view
   (or "all conversations").
2. Right-click the archived row, or open its "…" menu.
3. Choose **Delete permanently…** (red, below **Unarchive**).
4. One dialog explains the consequence and shows the Session title and id.
   Confirming deletes; cancelling changes nothing.
5. The row disappears because the Client re-reads the Host Session list.

## What it removes

- the id from the registry-global archive set and pin set;
- the id from every Workspace's Session accounting;
- the projection-cache record (`session_projcache`);
- the Session's own log directory, including every generation file inside it.

Attachments (`~/.dsh/attachments`) are content-addressed and shared with other
Sessions, so they are intentionally left alone.

## Consistency rules

The identity is resolved through `sessionPersistence` rather than guessed from
the id. A directory is deleted only when its own name proves it belongs to that
Session; any other layout falls back to unlinking the single log file.

When the two sides disagree — an archived id whose files are already gone, or
files whose registry references were lost — the plugin does not refuse: it
cleans whichever side still has a reference, then reports the outcome.

A Session that is still loaded in the Harness process is refused with a clear
message instead. DSH keeps an idle Agent for the rest of the process once a
Session was opened or used, and the list prefers live Sessions over persisted
ones; deleting a resident Session's files would therefore be undone by the
in-memory copy, which keeps the row visible. Only the Session's own owner can
dispose that Agent, so restart DeepSeek Harness first: a restart makes the
Session cold, and the deletion then completes normally. Running work (a turn,
job, subagent, or scheduled reminder) is reported separately by the same
`workspace/session-activity` admission seam the archive flow uses.

Registry cleanup happens before file deletion. A registry failure rolls the
archive flag back while the files are untouched, so the Session stays usable.
A file-deletion failure after the references were retired leaves orphaned
files only, never a clickable row that cannot be opened: the dialog stays open
with the residue path, and retrying re-runs the same idempotent cleanup.

## Limitations

- Only archived Sessions expose the action; live or unarchived Sessions do not.
- There is no undo and no trash retention.
- A single confirmation dialog is used; a second confirm step is intentionally
  not part of this plugin.
- The projection cache is derived data: if its record cannot be dropped, the
  deletion still succeeds and the failure is logged rather than shown.
- The local route trusts the authenticated owner-only Fetch channel; it does
  not re-check archival itself, so the browser entry point is the only caller.
