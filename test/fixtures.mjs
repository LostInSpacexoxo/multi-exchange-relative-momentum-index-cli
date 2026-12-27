import nock from "nock";

nock.disableNetConnect();
export const hour = 3600000;
export const boundary = Date.UTC(2026, 0, 2);
export const now = boundary + 500;
export function candles(count = 24) {
  return Array.from({ length: count + 1 }, (_, i) => {
    const start = boundary - (count - i) * hour;
    const close = String(i === count ? 1 : 100 + i + (i % 2) * 10);
    return { start, seconds: String(start / 1000), close };
  });
}
function get(host, path, body, query = true) {
  return nock(`https://${host}`).get(path).query(query).reply(200, body);
}

export function coinbase(rows) {
  return get(
    "api.coinbase.com",
    "/api/v3/brokerage/market/products/BTC-USD/candles",
    {
      candles: rows
        .map(({ seconds, close }) => ({
          start: seconds,
          open: "88",
          low: "70",
          high: "150",
          close,
          volume: "12",
        }))
        .reverse(),
    },
    {
      start: String((boundary - 200 * hour) / 1000),
      end: String(boundary / 1000),
      granularity: "ONE_HOUR",
      limit: "201",
    },
  );
}

export function allMarkets() {
  const rows = candles();
  const tuples = rows.map(({ start, close }) => [
    String(start),
    "88",
    "150",
    "70",
    close,
    "12",
    "45",
  ]);
  const reverse = [...tuples].reverse();
  get(
    "api.gateio.ws",
    "/api/v4/spot/candlesticks",
    rows.map(({ seconds, close }) => [seconds, "45", close, "150", "70", "88", "12", "true"]),
  );
  get("api.kucoin.com", "/api/v1/market/candles", {
    code: "200000",
    data: rows
      .map(({ seconds, close }) => [seconds, "88", close, "150", "70", "12", "45"])
      .reverse(),
  });
  // Coinbase has neither the open bucket nor the latest closed one.
  coinbase(rows.slice(0, -2));
  const hyper = nock("https://api.hyperliquid.xyz");
  hyper
    .post("/info", { type: "allPerpMetas" })
    .reply(200, [{ universe: [{ name: "BTC", szDecimals: 5 }] }]);
  hyper.post("/info", { type: "spotMeta" }).reply(200, { tokens: [], universe: [] });
  hyper.post("/info", { type: "perpDexs" }).reply(200, [null]);
  hyper
    .post("/info", {
      type: "candleSnapshot",
      req: { coin: "BTC", interval: "1h", startTime: boundary - 200 * hour, endTime: boundary },
    })
    .reply(
      200,
      rows.map(({ start, close }) => ({ t: start, T: start + hour - 1, c: close })),
    );
  get("api.kraken.com", "/0/public/OHLC", {
    error: [],
    result: {
      last: boundary / 1000,
      XXBTZUSD: rows.map(({ seconds, close }) => [
        Number(seconds),
        "88",
        "150",
        "70",
        close,
        "100",
        "12",
        5,
      ]),
    },
  });
  get("api-aws.huobi.pro", "/market/history/kline", {
    status: "ok",
    data: rows
      .map(({ seconds, close }) => ({ id: Number(seconds), close: Number(close) }))
      .reverse(),
  });
  get(
    "api.binance.com",
    "/api/v3/klines",
    tuples.map(([start, ...prices]) => [
      Number(start),
      ...prices.slice(0, 5),
      Number(start) + hour - 1,
      "45",
      5,
      "2",
      "1",
      "0",
    ]),
  );
  get("api.bybit.com", "/v5/market/kline", {
    retCode: 0,
    retMsg: "OK",
    result: { category: "spot", symbol: "BTCUSDT", list: reverse },
  });
  get("www.okx.com", "/api/v5/market/candles", {
    code: "0",
    msg: "",
    data: reverse.map((row) => [...row, "45", "1"]),
  });
  get("api.bitget.com", "/api/v2/spot/market/candles", {
    code: "00000",
    msg: "success",
    data: tuples.map((row) => [...row, "45"]),
  });
}
