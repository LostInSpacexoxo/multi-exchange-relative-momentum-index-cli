import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const scratch = resolve(".scratch");
mkdirSync(scratch, { recursive: true });
const dir = mkdtempSync(join(scratch, "package-"));
function run(command, args, cwd = dir) {
  return execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: dir },
  });
}

const forbidden = [
  /\/(?:home|Users|workspace|root|tmp|private|var\/folders)\//i,
  /[A-Z]:[\\/]+Users[\\/]/i,
  /-----BEGIN [\w ]*PRIVATE KEY-----/,
  /\b(?:gh[pousr]_|github_pat_|npm_|sk-|AKIA)[a-zA-Z0-9_-]{16,}/,
  /(?:api[_-]?key|secret|password|token|passphrase)["']?\s*[:=]\s*["']?[^\s"']{6,}/i,
  /https?:\/\/[^/\s]+:[^/\s]+@/i,
];

try {
  const [pkg] = JSON.parse(
    run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", dir], process.cwd()),
  );
  const tarball = join(dir, pkg.filename);
  for (const { path } of pkg.files) {
    assert.match(
      path,
      /^(?:package\.json|LICENSE|README\.md|dist\/(?:cli|venues|rmi|index)\.(?:js|d\.ts))$/,
    );
    const contents = run("tar", ["-xOzf", tarball, `package/${path}`]);
    assert.ok(
      !forbidden.some((pattern) => pattern.test(contents)),
      `Possible secret or private path in ${path}`,
    );
  }
  console.log(`PASS packed and scanned ${pkg.files.length} files`);
  writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, type: "module" }));
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--omit=dev", tarball]);
  run("npm", ["ls", "--omit=dev", "--all"]);
  // Restrict module reads to this install, even though the checkout is an ancestor.
  const permissions = ["--permission", `--allow-fs-read=${dir}`];
  const bin = join(dir, "node_modules", ".bin", pkg.name);
  assert.match(run(process.execPath, [...permissions, bin, "--help"]), /Usage:/);
  assert.equal(run(bin, ["--version"]).trim(), pkg.version);
  run(process.execPath, [
    ...permissions,
    "--input-type=module",
    "-e",
    `
    import assert from "node:assert/strict";
    import { calculateRmi, venues } from "${pkg.name}";
    assert.equal(venues.length, 10);
    assert.deepEqual(calculateRmi(Array(19).fill(10)), [50]);
  `,
  ]);
  console.log(`PASS isolated install, CLI and ESM import for ${pkg.name}@${pkg.version}`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
