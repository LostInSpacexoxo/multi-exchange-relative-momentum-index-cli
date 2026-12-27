#!/usr/bin/env node
import { parseArgs } from "node:util";
import { compareVenues, venues, type Interval, type Venue, type Report } from "./index.js";

const help = `Usage: multi-exchange-relative-momentum-index-cli [options]

Compare RMI on public candles at the latest shared closed bucket.

  --asset SYMBOL       Base asset (BTC)
  --interval PERIOD    1m, 5m, 15m or 1h (1h)
  --momentum N         Lag in bars (5)
  --smoothing N        Wilder smoothing period (14)
  --venues LIST        Comma-separated subset, defaults to all
  --json               Print the report as JSON
  -h, --help           Show this help
  -v, --version        Show package version

Venues: ${venues.join(", ")}`;

function printTable(report: Report) {
  if (report.start !== null) {
    const { asset, interval, momentum, smoothing, start } = report;
    console.log(
      `${asset} ${interval}  RMI(${momentum}, ${smoothing})  Candle start ${new Date(start).toISOString()}`,
    );
    const table = [
      ["Venue", "Market", "Close", "RMI"],
      ...report.rows.map((r) => [r.venue, r.market, String(r.close), r.rmi.toFixed(2)]),
    ];
    const widths = table[0]?.map((_, i) => Math.max(...table.map((row) => row[i]?.length ?? 0)));
    for (const row of table) {
      console.log(
        row
          .map((s, i) => (i < 2 ? s.padEnd(widths?.[i] ?? 0) : s.padStart(widths?.[i] ?? 0)))
          .join("  "),
      );
    }
  }
  for (const { venue, message } of report.errors) console.error(`${venue}: ${message}`);
}

async function main() {
  const { values } = parseArgs({
    options: {
      asset: { type: "string" },
      interval: { type: "string" },
      venues: { type: "string" },
      momentum: { type: "string" },
      smoothing: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  });
  if (values.help) return console.log(help);
  if (values.version) return console.log("0.1.0");
  const report = await compareVenues({
    asset: values.asset?.toUpperCase(),
    interval: values.interval as Interval | undefined,
    venues: values.venues?.split(",").map((v) => v.trim().toLowerCase() as Venue),
    momentum: values.momentum === undefined ? undefined : Number(values.momentum),
    smoothing: values.smoothing === undefined ? undefined : Number(values.smoothing),
  });
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else printTable(report);
  if (report.errors.length) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
