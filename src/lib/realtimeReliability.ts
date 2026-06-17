/**
 * Shared helpers to make realtime listeners resilient to:
 *  - tab becoming hidden / visible
 *  - network drop / regain
 *  - silent socket disconnects
 *
 * Use `attachReliability(rejoinFn, catchUpFn)` to register handlers; it returns
 * a cleanup function. Both callbacks are debounced naturally by the events themselves.
 */
export type RejoinFn = () => void;
export type CatchUpFn = () => void | Promise<void>;

export function attachReliability(rejoin: RejoinFn, catchUp: CatchUpFn) {
  if (typeof window === 'undefined') return () => {};

  const onOnline = () => {
    console.log('[reliability] online → rejoin + catch-up');
    rejoin();
    Promise.resolve(catchUp()).catch(() => {});
  };
  const onVisible = () => {
    if (document.visibilityState !== 'visible') return;
    console.log('[reliability] tab visible → catch-up');
    Promise.resolve(catchUp()).catch(() => {});
  };

  // Periodic catch-up safety net every 20s while tab is open + visible.
  // Realtime is the primary path (sub-second); this just ensures we never
  // miss anything during a brief silent disconnect.
  const interval = setInterval(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    Promise.resolve(catchUp()).catch(() => {});
  }, 20000);

  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    clearInterval(interval);
  };
}
