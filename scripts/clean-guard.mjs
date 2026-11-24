#!/usr/bin/env node
// juscode guard: gates keep their values, every patch survives a rebase, and no new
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
  CLOUD_CONNECT_ENABLED: "false",
  DESKTOP_AUTO_UPDATE_ENABLED: "false",
  MODEL_MANIFEST_FETCH_ENABLED: "false",
  REMOTE_FAVICON_PROXY_ENABLED: "false",
  SITE_FAVICONS_ENABLED: "false",
  UPSTREAM_TRIAGE_ENABLED: "false",
  NPM_RELEASE_LOOKUP_ENABLED: "false",
  RELEASE_REPOSITORY: '"ugudlado/juscode"',
};

// File -> number of `juscode:` markers it must keep.
const PATCHES = {
  "apps/server/src/telemetry/AnalyticsService.ts": 1,
  "apps/server/src/telemetry/Identify.ts": 1,
  "packages/shared/src/relayTracing.ts": 1,
  "packages/shared/src/otelEnvironment.ts": 1,
  "packages/shared/src/cliRelease.ts": 1,
  "apps/mobile/src/features/observability/observe.ts": 1,
  "apps/mobile/app.config.ts": 3,
  "scripts/install.sh": 1,
  "apps/server/src/provider/ModelManifest.ts": 1,
  "packages/shared/src/favicon.ts": 2,
  "packages/shared/src/markdownLinks.ts": 1,
  "apps/server/src/environment/ServerEnvironment.ts": 1,
  "apps/server/src/cloud/publicConfig.ts": 1,
  "apps/desktop/src/app/DesktopClerk.ts": 1,
  "apps/mobile/src/features/cloud/CloudAuthProvider.tsx": 1,
  "scripts/build-desktop-artifact.ts": 1,
};

const SINKS = {
  posthog: /posthog/gi,
  "ingest.t3.codes": /ingest\.t3\.codes/gi,
  axiom: /axiom\.co|x-axiom-dataset/gi,
  sentry: /@sentry\/|sentry\.io|sentry_dsn|\bsentry\.init\b/gi,
  "other-sdk":
    /mixpanel|@segment\/|@amplitude\/|amplitude\.com|statsig|datadoghq|dd-trace|bugsnag|logrocket|hotjar|fullstory/gi,
  "expo-ota": /u\.expo\.dev/gi,
  "t3-cloud": /relay\.t3\.codes|clerk\.t3\.codes/gi,
  "favicon-proxy": /google\.com\/s2\/favicons|icons\.duckduckgo\.com|favicone\.com/gi,
  "upstream-raw": /raw\.githubusercontent\.com\/pingdotgg/gi,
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
  const found = (text.match(/juscode:/g) ?? []).length;
  if (found < expected)
    problems.push(`${file}: expected ${expected} juscode patch(es), found ${found}`);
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
  console.error("Review each one. Gate new calls home in place with a `juscode:` comment,");
  console.error(
    "then run `node scripts/clean-guard.mjs --update` only for references that are safe.",
  );
  process.exit(1);
}
console.log("clean-guard: ok");
