#!/usr/bin/env node
// t3code-clean guard: gates keep their values, every patch survives a rebase, and no new
// telemetry sink, tracking SDK or login-file read appears. `--update` accepts reviewed ones.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";

const { execFileSync } = NodeChildProcess;
const { readFileSync, writeFileSync } = NodeFS;

const ALLOWLIST = "scripts/clean-guard.allowlist.json";

const GATES = {
  ANALYTICS_ENABLED: "false",
  PROVIDER_IDENTITY_LOOKUP_ENABLED: "false",
  RELAY_TRACING_ENABLED: "false",
  MOBILE_CRASH_REPORTS_ENABLED: "false",
  RELEASE_REPOSITORY: '"ugudlado/t3code-clean"',
};

// File -> number of `t3code-clean:` markers it must keep.
const PATCHES = {
  "apps/server/src/telemetry/AnalyticsService.ts": 1,
  "apps/server/src/telemetry/Identify.ts": 1,
  "packages/shared/src/relayTracing.ts": 1,
  "packages/shared/src/otelEnvironment.ts": 1,
  "packages/shared/src/cliRelease.ts": 1,
  "apps/mobile/src/features/observability/observe.ts": 1,
  "apps/mobile/app.config.ts": 1,
  "scripts/install.sh": 1,
};

const SINKS = {
  posthog: /posthog/gi,
  "ingest.t3.codes": /ingest\.t3\.codes/gi,
  axiom: /axiom\.co|x-axiom-dataset/gi,
  sentry: /@sentry\/|sentry\.io|sentry_dsn|\bsentry\.init\b/gi,
  "other-sdk":
    /mixpanel|@segment\/|@amplitude\/|amplitude\.com|statsig|datadoghq|dd-trace|bugsnag|logrocket|hotjar|fullstory/gi,
  "expo-ota": /u\.expo\.dev/gi,
  "login-file": /\.claude\.json|auth\.json/gi,
};

const SCAN = [
  "apps/server/src",
  "apps/web/src",
  "apps/desktop/src",
  "apps/mobile/src",
  "apps/mobile/app.config.ts",
  "packages",
  "apps/server/package.json",
  "apps/web/package.json",
  "apps/desktop/package.json",
  "apps/mobile/package.json",
];
const SKIP =
  /\.test\.tsx?$|\/__tests__\/|\/testkit\/|\/fixtures\/|\/i18n\/translations\/|\.md$|\.snap$/;

const problems = [];

const cleanBuild = readFileSync("packages/shared/src/cleanBuild.ts", "utf8");
for (const [name, value] of Object.entries(GATES)) {
  const match = cleanBuild.match(new RegExp(`export const ${name} = (.+);`));
  if (!match || match[1].trim() !== value) {
    problems.push(`gate ${name} must be ${value}, found ${match ? match[1] : "nothing"}`);
  }
}

for (const [file, expected] of Object.entries(PATCHES)) {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    problems.push(`patched file is gone: ${file}`);
    continue;
  }
  const found = (text.match(/t3code-clean:/g) ?? []).length;
  if (found < expected)
    problems.push(`${file}: expected ${expected} t3code-clean patch(es), found ${found}`);
}

const files = execFileSync("git", ["ls-files", "--", ...SCAN], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && !SKIP.test(file));
const counts = {};
for (const file of files) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    continue;
  }
  for (const [sink, pattern] of Object.entries(SINKS)) {
    const found = (text.match(pattern) ?? []).length;
    if (found > 0) (counts[file] ??= {})[sink] = found;
  }
}

if (process.argv.includes("--update")) {
  const sorted = Object.fromEntries(
    Object.keys(counts)
      .sort()
      .map((file) => [file, counts[file]]),
  );
  writeFileSync(ALLOWLIST, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`clean-guard: wrote ${ALLOWLIST} (${Object.keys(sorted).length} files)`);
} else {
  const allowed = JSON.parse(readFileSync(ALLOWLIST, "utf8"));
  for (const file of new Set([...Object.keys(counts), ...Object.keys(allowed)])) {
    for (const sink of Object.keys(SINKS)) {
      const now = counts[file]?.[sink] ?? 0;
      const was = allowed[file]?.[sink] ?? 0;
      if (now > was) problems.push(`new ${sink} reference: ${file} (${was} -> ${now})`);
      else if (now < was)
        console.log(`clean-guard: note: ${sink} in ${file} dropped ${was} -> ${now}`);
    }
  }
}

if (problems.length > 0) {
  console.error("clean-guard: FAILED");
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error("Review each one. Gate new calls home in place with a `t3code-clean:` comment,");
  console.error(
    "then run `node scripts/clean-guard.mjs --update` only for references that are safe.",
  );
  process.exit(1);
}
console.log("clean-guard: ok");
