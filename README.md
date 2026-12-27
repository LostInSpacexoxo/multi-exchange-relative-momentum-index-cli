# multi-exchange-relative-momentum-index-cli

Compare the relative momentum index (RMI) on the same closed candle across ten venues. Version 0.1.0 provides a CLI and a typed ESM library. Both use public market data without credentials. There are no account or order operations.

## Install and run

Use Node.js 22.14 or newer and npm. From the repository root, build and run the CLI directly.

```sh
npm ci
npm run build
node dist/cli.js --help
node dist/cli.js
node dist/cli.js --asset ETH --interval 15m --venues coinbase,kraken --momentum 5 --smoothing 14 --json
```

The last two commands read live public markets. To install the built package in a local project, pack it from the checkout and install the tarball.

```sh
npm pack
mkdir -p .scratch/example
cd .scratch/example
npm init -y
npm install ../../multi-exchange-relative-momentum-index-cli-0.1.0.tgz
npx --no-install multi-exchange-relative-momentum-index-cli --venues coinbase,binance
```

| Option | Default | Meaning |
| --- | --- | --- |
| `--asset` | `BTC` | Base asset symbol, for example `ETH`. Listings vary by venue. |
| `--interval` | `1h` | Choose `1m`, `5m`, `15m` or `1h`. |
| `--venues` | All ten | Comma-separated venue IDs from the SDK table below. |
| `--momentum` | `5` | Positive integer lag in candles. |
| `--smoothing` | `14` | Positive integer Wilder period. |
| `--json` | Off | Emit one report with full-precision values, errors and a shared Unix millisecond `start`. |

The table shows UTC candle start, local market symbols, closes and RMI rounded to two decimals. Coinbase and Kraken use USD spot markets. Hyperliquid uses a perpetual contract. The other seven use USDT spot markets. Differences in quote currency and contract type can affect comparisons.

### Reproduce an offline run

From the checkout after building, run the following command. This is actual CLI output with synthetic responses intercepted below the ten real SDKs. The fixtures use identical prices to check each parser. Coinbase is one closed candle behind, so the comparison uses the preceding hour for everyone.

```sh
node --import ./test/preload.mjs dist/cli.js
```

```text
BTC 1h  RMI(5, 14)  Candle start 2026-01-01T22:00:00.000Z
Venue        Market    Close    RMI
gateio       BTC_USDT    122  74.64
kucoin       BTC-USDT    122  74.64
coinbase     BTC-USD     122  74.64
hyperliquid  BTC-PERP    122  74.64
kraken       XBTUSD      122  74.64
htx          btcusdt     122  74.64
binance      BTCUSDT     122  74.64
bybit        BTCUSDT     122  74.64
okx          BTC-USDT    122  74.64
bitget       BTCUSDT     122  74.64
```

## Calculation and alignment

For each close at index `t`, use the close `m` bars earlier. With smoothing period `s`, compute

```text
momentum[t] = close[t] - close[t - m]
up[t]       = max(momentum[t], 0)
down[t]     = max(-momentum[t], 0)
```

Seed each average with the arithmetic mean of its first `s` components, including zeros. The first RMI needs `m + s` consecutive closed candles, or 19 by default. For subsequent candles use Wilder smoothing on each side.

```text
avgUp   = (previousAvgUp   * (s - 1) + up[t])   / s
avgDown = (previousAvgDown * (s - 1) + down[t]) / s
RMI     = 100 - 100 / (1 + avgUp / avgDown)
```

If only average down is zero, RMI is 100. If only average up is zero, RMI is 0. When both are zero, this implementation returns 50.

The comparison captures one clock before fetching. It considers the last 200 closed UTC buckets, so the two periods must sum to at most 200. It converts venue timestamps to milliseconds, excludes open or unconfirmed bars, discards invalid prices and off-grid times, then sorts oldest first. Identical duplicates collapse. Conflicting closes for a bucket fail that venue. A missing bucket restarts warm-up and smoothing. The tool never fills missing prices.

The report uses the latest timestamp with a warmed-up RMI on every usable venue. Check the timestamp, since delays or gaps can move it back. A failed request or insufficient history leaves an error for that venue. If usable histories have no common reading, the report has no rows and a null start. The CLI exits with 0 for success, 1 for any venue or alignment failure and 2 for invalid arguments. In table mode errors go to standard error.

## ESM library

Run this offline example from the installed project or the built checkout.

```sh
node --input-type=module -e 'import { calculateRmi } from "multi-exchange-relative-momentum-index-cli"; console.log(calculateRmi([10,12,14,10,14,13], {momentum:2, smoothing:3}).map(n=>n.toFixed(2)).join(" "));'
```

```text
66.67 80.95
```

`calculateRmi(closes, options)` takes consecutive oldest-first closes and returns an array starting at input index `momentum + smoothing - 1`. It returns an empty array before warm-up. For timestamped data, `closedReadings(candles, { intervalMs, now, momentum, smoothing })` takes `{ start, close }` objects and returns `{ start, close, rmi }` readings. All times are in milliseconds. Both functions default to periods 5 and 14.

For a live comparison, call the same function as the CLI.

```js
import { compareVenues } from "multi-exchange-relative-momentum-index-cli";

const report = await compareVenues({
  asset: "BTC",
  venues: ["coinbase", "kraken"],
  interval: "1h",
});
if (report.start !== null) {
  console.log(new Date(report.start).toISOString());
  console.table(report.rows);
}
for (const error of report.errors) console.error(error.venue, error.message);
```

## SDKs

This project uses the Siebly SDKs because their typed REST clients make the different request shapes easy to use. The clients handle request serialization and any required signing. These public candle calls need no signing credentials. The CLI leaves SDK broker and referral settings intact.

| Venue ID | npm | GitHub |
| --- | --- | --- |
| gateio | [gateio-api](https://www.npmjs.com/package/gateio-api) | [sieblyio/gateio-api](https://github.com/sieblyio/gateio-api) |
| kucoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [sieblyio/kucoin-api](https://github.com/sieblyio/kucoin-api) |
| coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [sieblyio/coinbase-api](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [sieblyio/hyperliquid-api](https://github.com/sieblyio/hyperliquid-api) |
| kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [sieblyio/kraken-api](https://github.com/sieblyio/kraken-api) |
| htx | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [sieblyio/htx-api](https://github.com/sieblyio/htx-api) |
| binance | [binance](https://www.npmjs.com/package/binance) | [sieblyio/binance](https://github.com/sieblyio/binance) |
| bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [sieblyio/bybit-api](https://github.com/sieblyio/bybit-api) |
| okx | [okx-api](https://www.npmjs.com/package/okx-api) | [sieblyio/okx-api](https://github.com/sieblyio/okx-api) |
| bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [sieblyio/bitget-api](https://github.com/sieblyio/bitget-api) |

## Verification

Run from the checkout. The offline suite blocks external HTTP and mocks venue responses at the transport layer. Package verification needs npm registry access and `tar`. It scans the archive for unexpected files, common secret patterns and private paths, then tests a production-dependency install in a temporary project under the checkout.

```sh
npm run typecheck
npm run build
npm run lint
npm test
npm run verify:package
```

`npm run test:live` skips by default. Where production market-data reads are permitted, the following opt-in command queries all ten public venues, prints PASS or FAIL per venue and exits nonzero on any failure.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

## License

[MIT](LICENSE)
