// juscode: each gate is ANDed into upstream's own switch at its entry point, so no
// env var, setting, policy or build value can turn it back on. scripts/clean-guard.mjs
// checks these values and fails on new calls home.

/** Product analytics (PostHog through ingest.t3.codes). */
export const ANALYTICS_ENABLED = false;

/** Relay connection traces sent to Axiom from the server, web, desktop and mobile clients. */
export const RELAY_TRACING_ENABLED = false;

/** Mobile crash reports and startup timings (expo-observe through the relay to Axiom). */
export const MOBILE_CRASH_REPORTS_ENABLED = false;

/**
 * Where `t3 update` and the CLI installer look for releases. Upstream's releases are
 * not clean, so this points at the fork. A private fork needs GH_TOKEN for `t3 update`.
 */
export const RELEASE_REPOSITORY = "ugudlado/juscode";

/** T3 Connect: the relay at *.t3.codes, Clerk sign-in and push through the relay. */
export const CLOUD_CONNECT_ENABLED = false;

/**
 * Upstream's hosted web app at app.t3.codes. Off, pairing links name the server being paired
 * (`https://<server>/pair#token=`), and the server's own web app never acts as the hosted one.
 */
export const UPSTREAM_HOSTED_APP_ENABLED = false;

/**
 * Where links that open the app in a browser point (shared threads, prompt links): your own
 * server on the tailnet, in place of app.t3.codes.
 */
export const APP_URL = "https://vmi3254961.tail4397c5.ts.net:8446";

/** Desktop electron-updater feeds, including one a managed policy adds. */
export const DESKTOP_AUTO_UPDATE_ENABLED = false;

/**
 * The toast asking for a star on upstream's GitHub repo, which first asks GitHub with your account
 * whether you starred it. Off, the app never checks or asks.
 */
export const GITHUB_STAR_PROMPT_ENABLED = false;

/**
 * The mobile app's store prompts: an hourly check for a newer release (Google Play's in-app update
 * API on Android, Apple's iTunes lookup on iOS) and the ask for a store rating. JusCode is in
 * neither store, and each check tells the store the app is in use. Off, the app never asks.
 */
export const STORE_PROMPTS_ENABLED = false;

/** Upstream's remote build cache (t3-task-cache.pinglabs.workers.dev), which gets build inputs. */
export const UPSTREAM_TASK_CACHE_ENABLED = false;

/** Upstream's model-manifest.json on raw.githubusercontent.com; the bundled copy is used. */
export const MODEL_MANIFEST_FETCH_ENABLED = false;

/** Google's favicon proxy, which would see every domain linked in chat. */
export const REMOTE_FAVICON_PROXY_ENABLED = false;

/** Fetching /favicon.ico from each site an agent searched or fetched. */
export const SITE_FAVICONS_ENABLED = false;

/** `t3 triage` and in-app triage: clones upstream, follows its playbook, files issues there. */
export const UPSTREAM_TRIAGE_ENABLED = false;

/** Looking up upstream's `t3` npm releases for the update-track dialog. */
export const NPM_RELEASE_LOOKUP_ENABLED = false;

/**
 * Whether the server asks npm, pnpm, bun, mise, Homebrew or Chocolatey for the newest version
 * of an agent CLI (Codex, Claude, pi...). Each check reaches that package registry, so it is off;
 * updating a CLI from settings still works, it just doesn't say an update is available.
 */
export const PROVIDER_UPDATE_CHECK_ENABLED = false;

/**
 * The speech cleanup tagger (27 MB from github.com/anomalyco/hex), which upstream downloads
 * unprompted on the first English dictation. Off, dictation keeps word-list filler removal.
 */
export const SPEECH_CLEANUP_MODEL_DOWNLOAD_ENABLED = false;

/**
 * Read-aloud's native runtime and eSpeak data (github.com/pingdotgg/audio.cpp), which upstream
 * downloads unprompted on the first playback after an update bumps the runtime. Off, the voice
 * shows as downloadable in Settings → Voice until you download it again there.
 */
export const SPEECH_RUNTIME_AUTO_DOWNLOAD_ENABLED = false;

/**
 * Remote http(s) images and videos in chat and PR markdown, PR media the server fetches, and tool
 * and connector logos load only from these hosts and their subdomains, plus your own tailnet (the
 * one `APP_URL` is on; any other *.ts.net name can be a public Funnel). Others act like tracking
 * pixels and are blocked.
 */
const REMOTE_IMAGE_HOSTS: ReadonlyArray<string> = [
  "github.com",
  "githubusercontent.com",
  new URL(APP_URL).hostname.split(".").slice(1).join("."),
];

export function isAllowedRemoteImageUrl(source: string): boolean {
  try {
    const host = new URL(source.startsWith("//") ? `https:${source}` : source).hostname;
    return REMOTE_IMAGE_HOSTS.some((allowed) => host === allowed || host.endsWith(`.${allowed}`));
  } catch {
    return false;
  }
}
