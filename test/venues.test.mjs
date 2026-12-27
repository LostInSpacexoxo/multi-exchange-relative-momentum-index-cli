import assert from "node:assert/strict";
import test, { afterEach } from "node:test";
import nock from "nock";
import { allMarkets, boundary, candles, coinbase, hour, now } from "./fixtures.mjs";
import { compareVenues, venues, calculateRmi } from "../dist/index.js";

afterEach(() => nock.cleanAll());

test("all ten SDKs align to Coinbase's newest available closed bucket", async (t) => {
  t.mock.method(Date, "now", () => now);
  allMarkets();
  const report = await compareVenues();
  assert.deepEqual(report.errors, []);
  assert.deepEqual(nock.pendingMocks(), []);
  assert.equal(venues.length, 10);
  assert.deepEqual(
    report.rows.map((r) => r.venue),
    venues,
  );
  assert.equal(report.start, boundary - 2 * hour);
  const expected = calculateRmi(
    candles()
      .slice(0, -2)
      .map((row) => Number(row.close)),
  ).at(-1);
  for (const row of report.rows) {
    assert.equal(row.close, 122, row.venue);
    assert.equal(row.rmi, expected, row.venue);
  }
});

test("Coinbase filters the open bar, deduplicates and restarts after a gap", async (t) => {
  t.mock.method(Date, "now", () => now);
  const rows = candles();
  rows.splice(4, 1);
  coinbase([...rows, rows[8]]);
  const report = await compareVenues({ venues: ["coinbase", "binance"] });
  assert.equal(report.errors.length, 1);
  assert.equal(report.errors[0].venue, "binance");
  assert.equal(report.start, boundary - hour);
  assert.equal(
    report.rows[0].rmi,
    calculateRmi(rows.slice(4, -1).map((row) => Number(row.close)))[0],
  );
});

test("unconfirmed and insufficient history are reported per venue", async (t) => {
  t.mock.method(Date, "now", () => now);
  coinbase(candles(18));
  nock("https://www.okx.com")
    .get("/api/v5/market/candles")
    .query(true)
    .reply(200, {
      code: "0",
      msg: "",
      data: candles(19).map(({ start, close }) => [
        String(start),
        "1",
        "2",
        "3",
        close,
        "4",
        "5",
        "6",
        "0",
      ]),
    });
  const result = await compareVenues({ venues: ["okx", "coinbase"] });
  assert.equal(result.start, null);
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 2);
  for (const error of result.errors) assert.match(error.message, /19 consecutive/);
});

test("no common warm bucket never mixes timestamps", async (t) => {
  t.mock.method(Date, "now", () => now);
  coinbase(candles(19));
  nock("https://api.binance.com")
    .get("/api/v3/klines")
    .query(true)
    .reply(
      200,
      candles(40)
        .slice(0, 19)
        .map(({ start, close }) => [start, "1", "2", "3", close]),
    );
  const result = await compareVenues({ venues: ["binance", "coinbase"] });
  assert.equal(result.start, null);
  assert.equal(result.rows.length, 0);
  assert.equal(result.errors.length, 2);
  assert.match(result.errors[0].message, /common/);
});

test("rejects invalid requests before SDK calls", async () => {
  for (const args of [
    { venues: [] },
    { venues: ["kraken", "kraken"] },
    { venues: ["unknown"] },
    { asset: "BTC-USD" },
    { interval: "2s" },
    { smoothing: 200 },
  ]) {
    await assert.rejects(compareVenues(args), RangeError);
  }
});

test("supports a different asset, interval, and custom periods on public candles", async (t) => {
  t.mock.method(Date, "now", () => now);
  const step = 5 * 60000;
  nock("https://api.gateio.ws")
    .get("/api/v4/spot/candlesticks")
    .query({ currency_pair: "ETH_USDT", interval: "5m", limit: "201" })
    .reply(
      200,
      [10, 20, 15, 12].map((close, i) => [
        String((boundary - (4 - i) * step) / 1000),
        "9",
        String(close),
        "21",
        "1",
        "5",
        "3",
        i !== 3,
      ]),
    );
  const report = await compareVenues({
    asset: "ETH",
    interval: "5m",
    momentum: 1,
    smoothing: 2,
    venues: ["gateio"],
  });
  assert.deepEqual(report.errors, []);
  assert.equal(report.start, boundary - 2 * step);
  assert.equal(report.rows[0].market, "ETH_USDT");
  assert.ok(Math.abs(report.rows[0].rmi - 200 / 3) < 1e-10);
});
