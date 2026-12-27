if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP live reads (set RUN_LIVE_TESTS=1 to enable)");
} else {
  const { compareVenues, venues } = await import("../dist/index.js");
  const { start, rows, errors } = await compareVenues();
  for (const venue of venues) {
    const row = rows.find((r) => r.venue === venue);
    if (row && start !== null && start + 3600000 <= Date.now() && row.rmi >= 0 && row.rmi <= 100) {
      console.log(
        `PASS ${venue} ${row.market} ${new Date(start).toISOString()} RMI ${row.rmi.toFixed(2)}`,
      );
    } else {
      const error = errors.find((e) => e.venue === venue);
      console.log(`FAIL ${venue} ${error?.message ?? "Invalid reading"}`);
      process.exitCode = 1;
    }
  }
}
