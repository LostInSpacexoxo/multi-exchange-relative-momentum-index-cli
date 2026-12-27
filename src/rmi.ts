export interface Periods {
  momentum?: number;
  smoothing?: number;
}

export interface Candle {
  /** UTC bucket start, Unix milliseconds. */
  start: number;
  close: number;
}

export interface Reading extends Candle {
  rmi: number;
}

export function periods({ momentum = 5, smoothing = 14 }: Periods) {
  for (const [name, n] of Object.entries({ momentum, smoothing })) {
    if (!Number.isSafeInteger(n) || n < 1)
      throw new RangeError(`${name} must be a positive integer`);
  }
  return { momentum, smoothing };
}

/** Oldest first. Output starts at input index momentum + smoothing - 1. */
export function calculateRmi(closes: readonly number[], options: Periods = {}): number[] {
  const { momentum, smoothing } = periods(options);
  let up = 0;
  let down = 0;
  const result: number[] = [];
  for (const [i, close] of closes.entries()) {
    if (!Number.isFinite(close)) throw new RangeError("Expected finite closes");
    const previous = closes[i - momentum];
    if (previous === undefined) continue;
    const change = close - previous;
    const gain = Math.max(change, 0);
    const loss = Math.max(-change, 0);
    const count = i - momentum + 1;
    if (count <= smoothing) {
      up += gain;
      down += loss;
      if (count < smoothing) continue;
      up /= smoothing;
      down /= smoothing;
    } else {
      up = (up * (smoothing - 1) + gain) / smoothing;
      down = (down * (smoothing - 1) + loss) / smoothing;
    }
    result.push(down === 0 ? (up === 0 ? 50 : 100) : 100 - 100 / (1 + up / down));
  }
  return result;
}

/** Calculate each consecutive run separately so lag and smoothing never cross a gap. */
export function closedReadings(
  candles: readonly Candle[],
  options: Periods & { intervalMs: number; now: number },
): Reading[] {
  const { intervalMs, now } = options;
  if (!Number.isSafeInteger(intervalMs) || intervalMs <= 0 || !Number.isSafeInteger(now)) {
    throw new RangeError("Expected a positive interval and an integer timestamp in milliseconds");
  }
  const { momentum, smoothing } = periods(options);
  const buckets = new Map<number, number>();
  for (const { start, close } of candles) {
    if (
      !Number.isSafeInteger(start) ||
      start < 0 ||
      start % intervalMs !== 0 ||
      start + intervalMs > now ||
      !Number.isFinite(close) ||
      close <= 0
    )
      continue;
    if (buckets.has(start) && buckets.get(start) !== close)
      throw new Error(`conflicting closes for ${start}`);
    buckets.set(start, close);
  }
  const result: Reading[] = [];
  let run: Candle[] = [];
  let last: number | undefined;
  function flush() {
    const values = calculateRmi(
      run.map((c) => c.close),
      { momentum, smoothing },
    );
    for (const [i, candle] of run.entries()) {
      const rmi = values[i - momentum - smoothing + 1];
      if (rmi !== undefined) result.push({ ...candle, rmi });
    }
    run = [];
  }
  for (const [start, close] of [...buckets].sort(([a], [b]) => a - b)) {
    if (last !== undefined && start !== last + intervalMs) flush();
    run.push({ start, close });
    last = start;
  }
  flush();
  return result;
}
