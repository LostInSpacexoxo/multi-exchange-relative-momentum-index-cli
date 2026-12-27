import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(...args) {
  return spawnSync(process.execPath, ["--import", "./test/preload.mjs", "dist/cli.js", ...args], {
    encoding: "utf8",
  });
}

test("CLI prints one timestamp and aligned table", () => {
  const { status, stdout, stderr } = run();
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-01-01T22:00:00.000Z/);
  assert.match(stdout, /coinbase\s+BTC-USD\s+122\s+\d+\.\d{2}/);
  assert.match(stdout, /bitget/);
  assert.equal(stderr, "");
});

test("CLI emits parseable JSON for selected markets and periods", () => {
  const { status, stdout, stderr } = run(
    "--venues",
    "coinbase,kraken",
    "--momentum",
    "2",
    "--smoothing",
    "3",
    "--json",
  );
  assert.equal(status, 0, stderr);
  const result = JSON.parse(stdout);
  assert.equal(result.momentum, 2);
  assert.equal(result.smoothing, 3);
  assert.deepEqual(
    result.rows.map((r) => r.venue),
    ["coinbase", "kraken"],
  );
  assert.equal(result.rows[0].rmi, 100);
});

test("CLI rejects bad arguments and returns a failing status on partial data", () => {
  const invalid = run("--smoothing", "0");
  assert.equal(invalid.status, 2);
  assert.match(invalid.stderr, /positive integer/);
  const partial = run("--asset", "ETH", "--venues", "coinbase,binance", "--json");
  assert.equal(partial.status, 1);
  const report = JSON.parse(partial.stdout);
  assert.equal(report.rows.length, 1);
  assert.equal(report.errors[0].venue, "coinbase");
});

test("live command is disabled by default", () => {
  const { status, stdout } = spawnSync(process.execPath, ["scripts/live.mjs"], {
    encoding: "utf8",
    env: { ...process.env, RUN_LIVE_TESTS: "" },
  });
  assert.equal(status, 0);
  assert.match(stdout, /SKIP/);
});
