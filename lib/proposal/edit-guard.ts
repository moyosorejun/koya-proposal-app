// The rules an open edit box follows when the saved section changes underneath it (E20).
// Kept pure, so the exact case the side-panel test hit (12.1) is a unit test.

/** The version (and its text) an edit started from. */
export type EditBase = { version: number; content: string };
export type Saved = { version: number; content: string };

/**
 * `versionToSend` is always the version the person started from, never the one the page shows now.
 * The page refreshes after any action, so a version read from the page could be newer than the text
 * in the box, and the server's check would then wave an overwrite through.
 */
export function editState(base: EditBase, saved: Saved, draft: string) {
  const dirty = draft !== base.content;
  const stale = saved.version !== base.version;
  return { dirty, stale, canSave: dirty && !stale, versionToSend: base.version };
}

/** "Start from their version": the box and the base both move to the newer save. */
export const startFromTheirs = (saved: Saved): EditBase => ({ version: saved.version, content: saved.content });

/** "Save mine over theirs": a knowing choice; only the version moves, so the person's text stays dirty. */
export const keepMine = (base: EditBase, saved: Saved): EditBase => ({ ...base, version: saved.version });
