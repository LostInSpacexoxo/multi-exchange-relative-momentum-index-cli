import { closedReadings, periods, type Periods, type Reading } from "./rmi.js";
import { fetchMarket, history, minutes, venues, type Venue, type Interval } from "./venues.js";

export { calculateRmi, closedReadings, type Candle, type Reading, type Periods } from "./rmi.js";
export { venues, type Venue, type Interval } from "./venues.js";

export interface Options extends Periods {
  asset?: string;
  interval?: Interval;
  venues?: readonly Venue[];
}
export interface Report {
  asset: string;
  interval: Interval;
  momentum: number;
  smoothing: number;
  /** Shared UTC bucket start in Unix milliseconds, or null if nothing aligns. */
  start: number | null;
  rows: { venue: Venue; market: string; close: number; rmi: number }[];
  errors: { venue: Venue; message: string }[];
}

export async function compareVenues(options: Options = {}): Promise<Report> {
  const { asset = "BTC", interval = "1h", venues: selected = venues } = options;
  const { momentum, smoothing } = periods(options);
  if (!/^[A-Z0-9]{2,12}$/.test(asset))
    throw new RangeError("Expected an uppercase asset symbol such as BTC");
  if (!Object.hasOwn(minutes, interval)) throw new RangeError("Unsupported interval");
  if (
    !Array.isArray(selected) ||
    !selected.length ||
    new Set(selected).size !== selected.length ||
    selected.some((v) => !venues.includes(v))
  ) {
    throw new RangeError("Expected a non-empty list of distinct supported venues");
  }
  if (momentum + smoothing > history)
    throw new RangeError(`The sum of the periods cannot exceed ${history}`);
  const intervalMs = minutes[interval] * 60000;
  const end = Math.floor(Date.now() / intervalMs) * intervalMs;
  const report: Report = {
    asset,
    interval,
    momentum,
    smoothing,
    start: null,
    rows: [],
    errors: [],
  };
  const results = await Promise.all(
    selected.map(async (venue: Venue) => {
      try {
        const { market, candles } = await fetchMarket(venue, asset, interval, end);
        const readings = closedReadings(
          candles.filter((c) => c.start >= end - history * intervalMs),
          { momentum, smoothing, intervalMs, now: end },
        );
        if (!readings.length)
          return { venue, message: `Need ${momentum + smoothing} consecutive closed candles` };
        return { venue, market, readings: new Map(readings.map((r) => [r.start, r])) };
      } catch (error) {
        const message = error instanceof Error ? error.message : "SDK request failed";
        return { venue, message };
      }
    }),
  );
  const usable: { venue: Venue; market: string; readings: Map<number, Reading> }[] = [];
  for (const result of results) {
    if (result.readings) usable.push(result);
    else report.errors.push(result);
  }
  const first = usable[0];
  if (!first) return report;
  for (const start of [...first.readings.keys()].reverse()) {
    if (usable.every((u) => u.readings.has(start))) {
      report.start = start;
      for (const { venue, market, readings } of usable) {
        const reading = readings.get(start);
        if (reading) report.rows.push({ venue, market, close: reading.close, rmi: reading.rmi });
      }
      return report;
    }
  }
  for (const { venue } of usable)
    report.errors.push({ venue, message: "No common closed candle after warm-up" });
  return report;
}
