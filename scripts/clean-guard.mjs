#!/usr/bin/env node
// juscode guard: gates keep their values and are still used, every patch survives a rebase, and
// no new telemetry sink, login-file read or network host appears. `--update` accepts reviewed ones.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const { execFileSync } = NodeChildProcess;
const { existsSync, readFileSync, writeFileSync } = NodeFS;

const ALLOWLIST = "scripts/clean-guard.allowlist.json";
const HOSTS = "scripts/clean-guard.hosts.json";
const DEPS = "scripts/clean-guard.deps.json";
// Hosts in shipped source; a new one is a possible new destination and needs a look.
const HOST_PATTERN = /\b(?:https?|wss?):\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi;
const PLACEHOLDER_HOST = /(^|\.)(example\.(com|org|net)|invalid|test|localhost)$/;

const GATES = {
  ANALYTICS_ENABLED: "false",
  RELAY_TRACING_ENABLED: "false",
  MOBILE_CRASH_REPORTS_ENABLED: "false",
  CLOUD_CONNECT_ENABLED: "false",
  DESKTOP_AUTO_UPDATE_ENABLED: "false",
  MODEL_MANIFEST_FETCH_ENABLED: "false",
  REMOTE_FAVICON_PROXY_ENABLED: "false",
  SITE_FAVICONS_ENABLED: "false",
  UPSTREAM_TRIAGE_ENABLED: "false",
  NPM_RELEASE_LOOKUP_ENABLED: "false",
  UPSTREAM_HOSTED_APP_ENABLED: "false",
  PROVIDER_UPDATE_CHECK_ENABLED: "false",
  SPEECH_CLEANUP_MODEL_DOWNLOAD_ENABLED: "false",
  GITHUB_STAR_PROMPT_ENABLED: "false",
  UPSTREAM_TASK_CACHE_ENABLED: "false",
  STORE_PROMPTS_ENABLED: "false",
  SPEECH_RUNTIME_AUTO_DOWNLOAD_ENABLED: "false",
  RELEASE_REPOSITORY: '"ugudlado/juscode"',
};

// File -> number of `juscode:` markers it must keep.
const PATCHES = {
  "apps/server/src/telemetry/AnalyticsService.ts": 1,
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
  "apps/server/src/cloud/hasCloudPublicConfig.ts": 1,
  "apps/desktop/src/app/DesktopClerk.ts": 1,
  "apps/mobile/src/features/cloud/CloudAuthProvider.tsx": 1,
  "scripts/build-desktop-artifact.ts": 1,
  "packages/client-runtime/src/environmentAccess.ts": 1,
  "apps/web/src/hostedPairing.ts": 1,
  "packages/shared/src/connectAuth.ts": 1,
  "packages/shared/src/providerAuthReturnUrl.ts": 1,
  "apps/server/src/auth/ServerSecretStore.ts": 1,
  "apps/server/src/server.ts": 1,
  "apps/server/src/cloud/npmRelease.ts": 1,
  "packages/provider-core/src/server/maintenanceResolver.ts": 1,
  "packages/provider-muse/src/server/maintenance.ts": 1,
  "packages/client-runtime/src/work-log/toolPresentation.ts": 1,
  "apps/mobile/src/features/pull-requests/pullRequestMediaSource.ts": 4,
  "scripts/install.ps1": 2,
  "apps/web/src/components/pullRequest/PullRequestMarkdown.tsx": 2,
  "apps/server/src/assets/AssetAccess.ts": 1,
  "apps/server/src/provider/ProviderRegistry.ts": 1,
  "apps/server/src/provider/Drivers/CodexManagedProvider.ts": 1,
  "apps/server/src/provider/providerInstallation.ts": 1,
  "apps/server/src/provider/AntigravityInstallation.ts": 1,
  "apps/server/src/provider/Drivers/AntigravityDriver.ts": 1,
  "apps/server/src/speech/cleanup/CleanupTagger.ts": 1,
  "apps/server/src/speech/LocalSpeechSynthesis.ts": 2,
  "apps/web/src/components/GitHubStarPrompt.tsx": 1,
  "vite.config.ts": 1,
  "packages/client-runtime/src/appStore.ts": 2,
  "apps/mobile/src/features/app-store/storeUpdate.ts": 1,
  "apps/mobile/src/features/settings/SettingsAboutRouteScreen.tsx": 1,
  "apps/mobile-nitro/src/features/settings/AboutScreens.tsx": 1,
  "apps/web/src/components/desktopUpdate.logic.ts": 1,
  "packages/client-runtime/src/appCommit.ts": 1,
};

// File -> [call, the only form it may take]. These stop calls home whose URLs are built in code, out of the host
// scan's sight.
const REQUIRED_CALLS = {
  // @betteroffice/fonts loads Office preview fonts from cdn.jsdelivr.net unless this is set.
  "apps/web/src/components/files/office/fonts.ts": [
    "configureFontCdn(",
    "configureFontCdn({ baseUrl: false });",
  ],
};

const UPDATE_CHECK_TRIGGER = /\.(?:checkForUpdate|refreshLatestVersionSource)\b/;
const REMOTE_MEDIA_SRC = /<(?:MediaVideoPlayer|video|audio|img)\b[^>]*\bsrc=\{segment\.url\}/;

const SINKS = {
  posthog: /posthog/gi,
  "ingest.t3.codes": /ingest\.t3\.codes/gi,
  axiom: /axiom\.co|x-axiom-dataset/gi,
  sentry: /@sentry\/|sentry\.io|sentry_dsn|\bsentry\.init\b/gi,
  "other-sdk":
    /mixpanel|@segment\/|@amplitude\/|amplitude\.com|statsig|datadoghq|dd-trace|bugsnag|logrocket|hotjar|fullstory/gi,
  "expo-ota": /u\.expo\.dev/gi,
  "t3-cloud": /relay\.t3\.codes|clerk\.t3\.codes/gi,
  "favicon-proxy":
    /google\.com\/s2\/favicons|gstatic\.com\/faviconV2|icons\.duckduckgo\.com|favicone\.com/gi,
  "upstream-raw": /raw\.githubusercontent\.com\/pingdotgg/gi,
  "upstream-repo": /pingdotgg\/t3code/gi,
  // Upstream's other repos (audio.cpp ships read-aloud's native runtime).
  "upstream-org": /pingdotgg\/(?!t3code)[a-z0-9._-]+/gi,
  "login-file":
    /\.claude\.json|auth\.json|opencode\.db|credentials\.json|\.git-credentials|\.netrc|find-(?:generic|internet)-password|keytar/gi,
  // Hosts already accepted once still get a per-file count: a new call site to one needs a look.
  "npm-registry": /registry\.npmjs\.org/gi,
  "github-api": /api\.github\.com/gi,
  "google-storage": /storage\.googleapis\.com/gi,
  huggingface: /huggingface\.co/gi,
  "t3-hosts": /\bt3\.codes\b|\bt3\.sh\b/gi,
  // A new caller of read-aloud's runtime fetch needs a look at SPEECH_RUNTIME_AUTO_DOWNLOAD_ENABLED.
  "speech-runtime-fetch": /\bensureRuntime\(/g,
  // Requests whose URL is built in code carry no host literal; count the calls instead.
  "http-call":
    /\bHttpClientRequest\.(?:get|post|put|patch|del|head|options|make)\(|\b(?:HttpClient|client)\.(?:get|post|put|patch|del|head|execute)\(|\bfetch\(|\bnew (?:WebSocket|EventSource)\(|\.sendBeacon\(/g,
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
  "apps/mobile-nitro/src",
  "scripts",
  "infra/task-cache",
  "vite.config.ts",
  ".task-cache.json",
];
const SKIP =
  /\.test\.tsx?$|\/__tests__\/|\/testkit\/|\/fixtures\/|\/i18n\/translations\/|\.md$|\.snap$|\.story\.tsx?$|\/stories\/|^scripts\/clean-guard\./;
// Dependencies of what the fork ships. A new package is a new place a call home can hide.
const DEP_MANIFESTS =
  /^(package\.json|scripts\/package\.json|apps\/(server|web|desktop|mobile)\/package\.json|apps\/mobile\/modules\/[^/]+\/package\.json|packages\/[^/]+\/package\.json)$/;
const DEP_FIELDS = ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"];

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

for (const [file, [call, required]] of Object.entries(REQUIRED_CALLS)) {
  let lines = [];
  try {
    lines = readFileSync(file, "utf8").split("\n");
  } catch {}
  const calls = lines.filter((line) => line.includes(call));
  if (calls.length !== 1 || calls[0].trim() !== required) {
    problems.push(
      `${file} must have exactly one \`${call}\` call, a line of its own: \`${required}\``,
    );
  }
}

// apps/mobile-nitro has no gates; it stays safe only while no fork build script builds it.
for (const file of execFileSync(
  "git",
  ["ls-files", "--", "scripts/clean-*", ":!scripts/clean-guard.*"],
  {
    encoding: "utf8",
  },
)
  .split("\n")
  .filter(Boolean)) {
  if (readFileSync(file, "utf8").includes("mobile-nitro"))
    problems.push(`${file} names apps/mobile-nitro, which has no juscode gates`);
}

// vite.config.ts gates the cache URL; installed, upstream's task cache also hooks every vp run.
const home = NodeOS.homedir();
for (const path of [
  ".config/t3-task-cache",
  ".local/share/t3-task-cache",
  ".config/vite-plus/run-hook.json",
]) {
  if (existsSync(NodePath.join(home, path)))
    problems.push(`~/${path} exists: upstream's remote task cache is installed (uninstall it)`);
}

const deps = new Set();
for (const file of execFileSync(
  "git",
  ["ls-files", "--", "package.json", "scripts/package.json", "apps", "packages"],
  { encoding: "utf8" },
)
  .split("\n")
  .filter((file) => DEP_MANIFESTS.test(file))) {
  const manifest = JSON.parse(readFileSync(file, "utf8"));
  for (const field of DEP_FIELDS)
    for (const [name, spec] of Object.entries(manifest[field] ?? {}))
      if (!String(spec).startsWith("workspace:")) deps.add(name);
}

const files = execFileSync("git", ["ls-files", "--", ...SCAN], { encoding: "utf8" })
  .split("\n")
  .filter((file) => file && !SKIP.test(file));
const counts = {};
const hosts = new Set();
const sources = [];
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
  for (const match of text.matchAll(HOST_PATTERN)) {
    const host = match[1].toLowerCase();
    if (!PLACEHOLDER_HOST.test(host)) hosts.add(host);
  }
  // Media whose src comes from PR or issue text has no host literal for the host scan to see.
  if (
    file.startsWith("apps/web/src/") &&
    REMOTE_MEDIA_SRC.test(text) &&
    !text.includes("isAllowedRemoteImageUrl")
  ) {
    problems.push(`${file}: remote media src without an isAllowedRemoteImageUrl check`);
  }
  // Upstream keeps adding update-check triggers beside the gated resolver (brew update, managed installs).
  if (
    /^(apps\/server\/src|packages\/[^/]+\/src\/server)\//.test(file) &&
    UPDATE_CHECK_TRIGGER.test(text) &&
    !text.includes("PROVIDER_UPDATE_CHECK_ENABLED")
  ) {
    problems.push(`${file}: runs an update check without PROVIDER_UPDATE_CHECK_ENABLED`);
  }
  if (file !== "packages/shared/src/cleanBuild.ts") sources.push(text);
}

// A gate nobody imports any more protects nothing, even if its value is right.
for (const name of Object.keys(GATES)) {
  if (!sources.some((text) => new RegExp(`\\b${name}\\b`).test(text))) {
    problems.push(`gate ${name} is no longer used outside cleanBuild.ts`);
  }
}

if (process.argv.includes("--update")) {
  const sorted = Object.fromEntries(
    Object.keys(counts)
      .sort()
      .map((file) => [file, counts[file]]),
  );
  writeFileSync(ALLOWLIST, `${JSON.stringify(sorted, null, 2)}\n`);
  writeFileSync(HOSTS, `${JSON.stringify([...hosts].sort(), null, 2)}\n`);
  writeFileSync(DEPS, `${JSON.stringify([...deps].sort(), null, 2)}\n`);
  console.log(`clean-guard: wrote ${ALLOWLIST} (${Object.keys(sorted).length} files)`);
  console.log(`clean-guard: wrote ${HOSTS} (${hosts.size} hosts)`);
  console.log(`clean-guard: wrote ${DEPS} (${deps.size} packages)`);
} else {
  const knownHosts = new Set(JSON.parse(readFileSync(HOSTS, "utf8")));
  for (const host of [...hosts].sort()) {
    if (!knownHosts.has(host)) problems.push(`new network host: ${host}`);
  }
  const knownDeps = new Set(existsSync(DEPS) ? JSON.parse(readFileSync(DEPS, "utf8")) : []);
  for (const dep of [...deps].sort()) {
    if (!knownDeps.has(dep)) problems.push(`new dependency: ${dep}`);
  }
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
