// Tiny localStorage-backed draft autosave. Used to preserve user-typed input
// across conflict resolution flows and accidental reloads.

import { useEffect, useRef } from 'react';

const PREFIX = 'draft:';

const draftKey = (table: string, id: string) => `${PREFIX}${table}:${id}`;

export const readDraft = <T = unknown>(table: string, id: string): T | null => {
  try {
    const raw = localStorage.getItem(draftKey(table, id));
    if (!raw) return null;
    const { value, saved_at } = JSON.parse(raw);
    // Drafts older than 24h are considered stale and ignored.
    if (Date.now() - saved_at > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(draftKey(table, id));
      return null;
    }
    return value as T;
  } catch {
    return null;
  }
};

const writeDraft = (table: string, id: string, value: unknown) => {
  try {
    localStorage.setItem(
      draftKey(table, id),
      JSON.stringify({ value, saved_at: Date.now() }),
    );
  } catch { /* quota or private mode — ignore */ }
};

export const clearDraft = (table: string, id: string) => {
  try { localStorage.removeItem(draftKey(table, id)); } catch { /* ignore */ }
};

/**
 * Auto-save a value as a draft every `intervalMs` while it keeps changing.
 * Caller is responsible for calling `clearDraft` after a successful submit.
 */
export const useDraftAutoSave = (
  table: string,
  id: string | undefined | null,
  value: unknown,
  intervalMs = 5000,
) => {
  const lastJson = useRef<string>('');
  useEffect(() => {
    if (!id) return;
    const tick = () => {
      try {
        const json = JSON.stringify(value);
        if (json === lastJson.current) return;
        lastJson.current = json;
        writeDraft(table, id, value);
      } catch { /* ignore */ }
    };
    const handle = window.setInterval(tick, intervalMs);
    // Save immediately on unmount so users never lose the last edit.
    return () => {
      window.clearInterval(handle);
      tick();
    };
  }, [table, id, value, intervalMs]);
};
