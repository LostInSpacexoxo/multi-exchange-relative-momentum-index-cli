import assert from "node:assert/strict";
import test from "node:test";
import { calculateRmi, closedReadings } from "../dist/rmi.js";

test("seed uses lagged momentum including zeros and then Wilder smoothing", () => {
  // Lag 2 gives +4, -2, 0, +3. Seed is (4/3, 2/3), then (17/9, 4/9).
  const result = calculateRmi([10, 12, 14, 10, 14, 13], { momentum: 2, smoothing: 3 });
  assert.equal(result.length, 2);
  assert.ok(Math.abs(result[0] - (100 * 4) / 6) < 1e-10);
  assert.ok(Math.abs(result[1] - (100 * 17) / 21) < 1e-10);
});

test("default warm-up and zero cases", () => {
  const up = Array.from({ length: 19 }, (_, i) => i + 1);
  assert.deepEqual(calculateRmi(up.slice(1)), []);
  assert.deepEqual(calculateRmi(up), [100]);
  assert.deepEqual(calculateRmi(up.reverse()), [0]);
  assert.deepEqual(calculateRmi(up.fill(3)), [50]);
});

test("rejects invalid periods and non-finite prices", () => {
  for (const n of [0, -1, 1.1, Infinity, NaN]) {
    assert.throws(() => calculateRmi([], { momentum: n }), /momentum/);
    assert.throws(() => calculateRmi([], { smoothing: n }), /smoothing/);
  }
  assert.throws(() => calculateRmi([1, NaN]), /close/);
});

const options = { intervalMs: 1000, now: 7000, momentum: 1, smoothing: 2 };
test("sorts, deduplicates, resets on gaps and includes the exact close boundary", () => {
  const candles = [8, 7, 6, 6, 5, 4, 2, 1, 0].map((i) => ({ start: i * 1000, close: i + 1 }));
  assert.deepEqual(closedReadings(candles, options), [
    { start: 2000, close: 3, rmi: 100 },
    { start: 6000, close: 7, rmi: 100 },
  ]);
  assert.equal(closedReadings(candles, { ...options, now: 6999 }).length, 1);
});

test("invalid candles cannot fill gaps and conflicting duplicates fail", () => {
  const rows = [0, 1, 2].map((i) => ({ start: i * 1000, close: i + 1 }));
  for (const bad of [
    { start: 1001, close: 2 },
    { start: 1000, close: NaN },
    { start: 1000, close: 0 },
  ]) {
    assert.deepEqual(closedReadings([rows[0], bad, rows[2]], options), []);
  }
  assert.throws(() => closedReadings([...rows, { start: 1000, close: 4 }], options), /conflicting/);
});
