/**
 * Defensive cleanup for stuck body styles left behind by Radix dialogs/sheets
 * that didn't unmount cleanly. Symptom: page scrolls but no buttons respond
 * because an invisible overlay or `pointer-events: none` is still on body.
 *
 * Safe to call repeatedly — only resets inline styles and removes orphaned
 * Radix portals that no longer have an open dialog.
 */
export function resetBodyInteractivity() {
  if (typeof document === 'undefined') return;
  try {
    const body = document.body;
    if (body.style.pointerEvents === 'none') body.style.pointerEvents = '';
    // Radix sets overflow: hidden via inline style when a dialog opens
    if (body.style.overflow === 'hidden') body.style.overflow = '';
    // Clean orphan Radix overlays — a portal with no open content but still in DOM
    const overlays = document.querySelectorAll<HTMLElement>('[data-radix-portal]');
    overlays.forEach((el) => {
      const hasOpenChild = el.querySelector('[data-state="open"]');
      if (!hasOpenChild && el.children.length === 0) {
        el.remove();
      }
    });
  } catch {
    /* best-effort cleanup */
  }
}
