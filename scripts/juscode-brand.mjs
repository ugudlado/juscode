#!/usr/bin/env node
// juscode: rebrands a checkout as JusCode just before a build: "T3 Code" text, the JC mark and icons.
// Source stays upstream's so daily rebases do not conflict. `restore` undoes it. Translations are
// keyed by a hash of the English text, so the catalogs are re-keyed with `gt generate` (offline).
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";

const root = NodePath.resolve(import.meta.dirname, "..");
const STATE = NodePath.join(root, ".juscode-brand-applied");
const FROM = "T3 Code";
const TO = "JusCode";

// Files whose "T3 Code" is data, not copy: old profile names, the shim marker, Windows process names.
const KEEP = new Set([
  "apps/desktop/src/app/DesktopLegacyLocalStorage.ts",
  "apps/desktop/src/app/DesktopUserData.ts",
  "apps/desktop/src/app/DesktopCliShim.ts",
  "apps/desktop/resources/installer.nsh",
]);
const TEXT_PATHS = [
  "apps/server/src",
  "apps/web/src",
  "apps/web/index.html",
  "apps/desktop/src",
  "apps/desktop/resources",
  "apps/desktop/scripts",
  "apps/mobile/src",
  "apps/mobile/app.config.ts",
  "packages",
  "scripts/npm-launcher",
];
const SKIP =
  /(\.test\.|\.spec\.|__tests__|\/test\/|testkit|fixtures|\/translations\/|\.md$|\/schema\/|\.graphql$)/;
const TEXT_EXT = /\.(ts|tsx|mts|mjs|cjs|js|json|html|svg|xml|plist|desktop|sh)$/;

const T3_PATH =
  "M33.4509 93V47.56H15.5309V37H64.3309V47.56H46.4109V93H33.4509ZM86.7253 93.96C82.832 93.96 78.9653 93.4533 75.1253 92.44C71.2853 91.3733 68.032 89.88 65.3653 87.96L70.4053 78.04C72.5386 79.5867 75.0186 80.8133 77.8453 81.72C80.672 82.6267 83.5253 83.08 86.4053 83.08C89.6586 83.08 92.2186 82.44 94.0853 81.16C95.952 79.88 96.8853 78.12 96.8853 75.88C96.8853 73.7467 96.0586 72.0667 94.4053 70.84C92.752 69.6133 90.0853 69 86.4053 69H80.4853V60.44L96.0853 42.76L97.5253 47.4H68.1653V37H107.365V45.4L91.8453 63.08L85.2853 59.32H89.0453C95.9253 59.32 101.125 60.8667 104.645 63.96C108.165 67.0533 109.925 71.0267 109.925 75.88C109.925 79.0267 109.099 81.9867 107.445 84.76C105.792 87.48 103.259 89.6933 99.8453 91.4C96.432 93.1067 92.0586 93.96 86.7253 93.96Z";
const JC_PATH = /<path d="([^"]+)"/.exec(
  NodeFS.readFileSync(NodePath.join(root, "branding/juscode/src/mark.svg"), "utf8"),
)[1];
// Exact edits for the wordmark components; a miss is reported, not fatal.
const EDITS = [
  [
    "apps/web/src/components/T3Wordmark.tsx",
    'viewBox="15.5309 37 94.3941 56.96"',
    'viewBox="15.8895 37 96.221 56"',
  ],
  [
    "apps/mobile/src/components/T3Wordmark.tsx",
    'viewBox="15.5309 37 94.3941 56.96"',
    'viewBox="15.8895 37 96.221 56"',
  ],
  ["apps/mobile/src/components/T3Wordmark.tsx", "94.3941 / 56.96", "96.221 / 56"],
  [
    "apps/mobile/src/components/T3Wordmark.tsx",
    'accessibilityLabel="T3"',
    'accessibilityLabel="JC"',
  ],
  ["apps/web/src/components/sidebar/SidebarChrome.tsx", 'aria-label="T3"', 'aria-label="JC"'],
  ["apps/web/src/components/sidebar/SidebarChrome.tsx", '{"Code"}', '{"JusCode"}'],
  [
    "apps/mobile/src/components/CompactBrandTitle.tsx",
    'WORDMARK_SUFFIX = "Code"',
    'WORDMARK_SUFFIX = "JusCode"',
  ],
];

const I18N_APPS = {
  "apps/web": ["node_modules/.bin/gt", "generate"],
  "apps/mobile": ["node_modules/.bin/gt", "generate"],
  "apps/desktop": [process.execPath, "scripts/i18n-generate.mjs"],
};

const git = (...args) =>
  NodeChildProcess.execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 });
const read = (rel) => NodeFS.readFileSync(NodePath.join(root, rel), "utf8");
const write = (rel, text) => NodeFS.writeFileSync(NodePath.join(root, rel), text);
const brand = (text) => text.replaceAll(FROM, TO);

function generateSource(app) {
  const appDir = NodePath.join(root, app);
  const config = JSON.parse(NodeFS.readFileSync(NodePath.join(appDir, "gt.config.json"), "utf8"));
  const tmp = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "juscode-brand-"));
  try {
    const tmpConfig = NodePath.join(tmp, "gt.config.json");
    NodeFS.writeFileSync(
      tmpConfig,
      JSON.stringify({ ...config, locales: [], files: { gt: { output: `${tmp}/[locale].json` } } }),
    );
    const [command, ...args] = I18N_APPS[app];
    const run = NodeChildProcess.spawnSync(command, [...args, "--config", tmpConfig], {
      cwd: appDir,
      encoding: "utf8",
    });
    if (run.status !== 0) throw new Error(`${app}: gt generate failed\n${run.stdout}${run.stderr}`);
    const catalog = JSON.parse(
      NodeFS.readFileSync(NodePath.join(tmp, `${config.defaultLocale}.json`), "utf8"),
    );
    return { config, catalog };
  } finally {
    NodeFS.rmSync(tmp, { recursive: true, force: true });
  }
}

// Old key -> new key. Same scan, same order; checked entry by entry against the branded text.
function rekeyMap(before, after) {
  const oldEntries = Object.entries(before);
  const newEntries = Object.entries(after);
  const map = new Map();
  if (oldEntries.length === newEntries.length) {
    oldEntries.forEach(([oldKey, text], i) => {
      const [newKey, newText] = newEntries[i];
      if (brand(JSON.stringify(text)) === JSON.stringify(newText)) map.set(oldKey, newKey);
    });
  }
  if (map.size === oldEntries.length) return map;
  // Fall back to matching by text where the branded text is unique.
  const byText = new Map();
  for (const [key, text] of newEntries) {
    const json = JSON.stringify(text);
    byText.set(json, byText.has(json) ? null : key);
  }
  for (const [oldKey, text] of oldEntries) {
    if (map.has(oldKey)) continue;
    const key = byText.get(brand(JSON.stringify(text)));
    if (key) map.set(oldKey, key);
  }
  return map;
}

function apply() {
  // A build that died mid-way leaves the marker; start from upstream's files again.
  restore();
  const touched = new Set();

  const before = {};
  const i18nApps = Object.keys(I18N_APPS).filter((app) =>
    NodeFS.existsSync(NodePath.join(root, app, "node_modules")),
  );
  for (const app of i18nApps) before[app] = generateSource(app);

  const files = git("ls-files", "-z", "--", ...TEXT_PATHS)
    .split("\0")
    .filter((f) => f && TEXT_EXT.test(f) && !SKIP.test(f) && !KEEP.has(f));
  let replaced = 0;
  for (const file of files) {
    const text = read(file);
    let next = text.includes(FROM) ? brand(text) : text;
    if (next.includes(T3_PATH)) next = next.replaceAll(T3_PATH, JC_PATH);
    if (next !== text) {
      write(file, next);
      touched.add(file);
      replaced += 1;
    }
  }
  for (const [file, from, to] of EDITS) {
    const text = read(file);
    if (!text.includes(from)) {
      console.warn(`juscode-brand: ${file} no longer has ${JSON.stringify(from)}`);
      continue;
    }
    write(file, text.replaceAll(from, to));
    touched.add(file);
  }

  const iconsDir = NodePath.join(root, "branding/juscode/files");
  for (const rel of NodeFS.readdirSync(iconsDir, { recursive: true })) {
    const src = NodePath.join(iconsDir, rel);
    if (!NodeFS.statSync(src).isFile()) continue;
    NodeFS.copyFileSync(src, NodePath.join(root, rel));
    touched.add(rel);
  }

  for (const app of i18nApps) {
    const { config, catalog: after } = generateSource(app);
    const map = rekeyMap(before[app].catalog, after);
    const dir = NodePath.join(app, NodePath.dirname(config.files.gt.output));
    for (const locale of [config.defaultLocale, ...config.locales]) {
      const rel = NodePath.join(dir, `${locale}.json`);
      const catalog = JSON.parse(read(rel));
      const out = {};
      for (const [key, value] of Object.entries(catalog)) {
        out[map.get(key) ?? key] = JSON.parse(brand(JSON.stringify(value)));
      }
      write(rel, `${JSON.stringify(out, null, 2)}\n`);
      touched.add(rel);
    }
    const lost = Object.keys(before[app].catalog).length - map.size;
    console.log(
      `juscode-brand: ${app} re-keyed ${map.size} messages${lost ? `, ${lost} fall back to English` : ""}`,
    );
  }

  NodeFS.writeFileSync(STATE, `${[...touched].sort().join("\n")}\n`);
  console.log(`juscode-brand: rebranded ${replaced} files, ${touched.size} paths in all`);
}

function restore() {
  if (!NodeFS.existsSync(STATE)) return;
  const paths = NodeFS.readFileSync(STATE, "utf8").split("\n").filter(Boolean);
  for (let i = 0; i < paths.length; i += 200) git("checkout", "--", ...paths.slice(i, i + 200));
  NodeFS.rmSync(STATE);
  console.log(`juscode-brand: restored ${paths.length} paths`);
}

const command = process.argv[2];
if (command === "apply") apply();
else if (command === "restore") restore();
else {
  console.error("usage: juscode-brand.mjs apply|restore");
  process.exit(2);
}
