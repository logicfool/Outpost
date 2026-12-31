export const REFRESH_TIMER_SEGMENTS = 10;

export function refreshCycle(
  now: number,
  intervalMs: number,
  dueAt?: number,
  since?: number,
): { activeSegments: number; remainingSeconds: number } {
  let elapsed: number;
  if (dueAt && Number.isFinite(dueAt)) {
    const cycleStart = dueAt - intervalMs,
      raw = now - cycleStart;
    if (raw <= 0) elapsed = 0;
    else {
      const wrapped = raw % intervalMs;
      elapsed = wrapped === 0 && now === dueAt ? intervalMs : wrapped;
    }
  } else if (since && Number.isFinite(since)) elapsed = Math.max(0, now - since) % intervalMs;
  else elapsed = 0;
  elapsed = Math.max(0, Math.min(intervalMs, elapsed));
  return {
    activeSegments: Math.min(REFRESH_TIMER_SEGMENTS, Math.floor(elapsed / 1000)),
    remainingSeconds: Math.max(0, Math.ceil((intervalMs - elapsed) / 1000)),
  };
}
