# Relative momentum index v0.1.0

## Goal

Provide a keyless ESM library and CLI to compare closed-candle RMI across Gate.io, KuCoin, Coinbase, Hyperliquid, Kraken, HTX, Binance, Bybit, OKX and Bitget.

## Decisions

- Call the ten public Siebly REST clients directly with their defaults for broker parameters. Default to hourly BTC markets and expose the actual market used at each venue. Use USD spot on Coinbase and Kraken, perpetuals on Hyperliquid and USDT spot elsewhere.
- Capture one clock before requesting data. Compare up to 200 closed buckets at 1m, 5m, 15m or 1h. Normalize timestamps to UTC bucket starts, sort, deduplicate and discard unfinished bars. Reset on gaps. Compare at the latest closed bucket with enough consecutive history on every usable venue. Show errors for failed venues and fail explicitly if no common reading exists.
- Seed Wilder averages with the arithmetic means of the first 14 positive and negative momentum components using a five-bar lag. Both periods are configurable. Return 50 for flat prices and 100 for gains with no losses.
- Publish types, a text table and JSON. Keep the tool read-only.

## Acceptance criteria

The first reading needs lag plus smoothing consecutive closes. Every compared row refers to the same bucket. Newest-first and sparse inputs, including Coinbase public responses, work without filling gaps. The package installs in isolation with a runnable binary and importable library.

## Test plan

Exercise known numerical sequences, ordering, gaps, boundaries and alignment. Intercept transport under the real SDKs in offline tests. Run typecheck, lint, build, tests and a tarball scan and isolated install. Provide an opt-in live check with per-venue results for environments allowing production reads. This build's standing rules prohibit production API calls.
