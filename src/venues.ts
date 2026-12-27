import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV2 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import type { Candle } from "./rmi.js";

export const venues = [
  "gateio",
  "kucoin",
  "coinbase",
  "hyperliquid",
  "kraken",
  "htx",
  "binance",
  "bybit",
  "okx",
  "bitget",
] as const;
export type Venue = (typeof venues)[number];
export const minutes = { "1m": 1, "5m": 5, "15m": 15, "1h": 60 } as const;
export type Interval = keyof typeof minutes;
const coinbaseInterval = {
  "1m": "ONE_MINUTE",
  "5m": "FIVE_MINUTE",
  "15m": "FIFTEEN_MINUTE",
  "1h": "ONE_HOUR",
} as const;
export const history = 200;
const limit = history + 1; // Some endpoints also return the current bucket.
const network = { timeout: 15000 };

function candle(time: unknown, price: unknown, unit = 1): Candle {
  return { start: Number(time) * unit, close: Number(price) };
}

export async function fetchMarket(
  venue: Venue,
  asset: string,
  interval: Interval,
  end: number,
): Promise<{ market: string; candles: Candle[] }> {
  const start = end - history * minutes[interval] * 60000;
  const symbol = `${asset}USDT`;
  const pair = `${asset}-USDT`;
  const granularity = interval === "1h" ? "1h" : (`${minutes[interval]}min` as const);
  switch (venue) {
    case "gateio": {
      const market = `${asset}_USDT`;
      const data = await new Gate({}, network).getSpotCandles({
        currency_pair: market,
        interval,
        limit,
      });
      return {
        market,
        candles: data
          .filter((row) => String(row[7]) !== "false")
          .map((row) => candle(row[0], row[2], 1000)),
      };
    }
    case "kucoin": {
      const { data } = await new Kucoin({}, network).getKlines({
        symbol: pair,
        type: granularity === "1h" ? "1hour" : granularity,
        startAt: start / 1000,
        endAt: end / 1000,
      });
      return { market: pair, candles: data.map((row) => candle(row[0], row[2], 1000)) };
    }
    case "coinbase": {
      const market = `${asset}-USD`;
      const { candles } = await new Coinbase({}, network).getPublicProductCandles({
        product_id: market,
        granularity: coinbaseInterval[interval],
        start: String(start / 1000),
        end: String(end / 1000),
        limit,
      });
      return { market, candles: candles.map((row) => candle(row.start, row.close, 1000)) };
    }
    case "hyperliquid": {
      const data = await new Hyperliquid({}, network).getCandles({
        coin: asset,
        interval,
        startTime: start,
        endTime: end,
      });
      return { market: `${asset}-PERP`, candles: data.map((row) => candle(row.t, row.c)) };
    }
    case "kraken": {
      const market = `${asset === "BTC" ? "XBT" : asset}USD`;
      const { result } = await new Kraken({}, network).getCandles({
        pair: market,
        interval: minutes[interval],
        since: start / 1000,
      });
      // Kraken can canonicalize the requested pair name and adds a numeric "last" cursor.
      const data = Object.values(result).find(Array.isArray);
      if (!data) throw new Error("Missing OHLC rows");
      return { market, candles: data.map((row) => candle(row[0], row[4], 1000)) };
    }
    case "htx": {
      const market = symbol.toLowerCase();
      const { data } = await new Htx({}, network).getKlines({
        symbol: market,
        period: interval === "1h" ? "60min" : granularity,
        size: limit,
      });
      return { market, candles: data.map((row) => candle(row.id, row.close, 1000)) };
    }
    case "binance": {
      const data = await new Binance({ disableTimeSync: true }, network).getKlines({
        symbol,
        interval,
        limit,
      });
      return { market: symbol, candles: data.map((row) => candle(row[0], row[4])) };
    }
    case "bybit": {
      const { result } = await new Bybit({}, network).getKline({
        category: "spot",
        symbol,
        interval: `${minutes[interval]}`,
        limit,
      });
      return { market: symbol, candles: result.list.map((row) => candle(row[0], row[4])) };
    }
    case "okx": {
      const data = await new Okx({}, network).getCandles({
        instId: pair,
        bar: interval === "1h" ? "1H" : interval,
        limit: String(limit),
      });
      return {
        market: pair,
        candles: data.filter((row) => String(row[8]) === "1").map((row) => candle(row[0], row[4])),
      };
    }
    case "bitget": {
      const { data } = await new Bitget({}, network).getSpotCandles({
        symbol,
        granularity,
        limit: String(limit),
      });
      return { market: symbol, candles: data.map((row) => candle(row[0], row[4])) };
    }
  }
}
