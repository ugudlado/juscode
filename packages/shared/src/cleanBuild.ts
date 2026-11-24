// t3code-clean: each gate is ANDed into upstream's own switch at its entry point, so no
// env var, setting, policy or build value can turn it back on. scripts/clean-guard.mjs
// checks these values and fails on new calls home.

/** Product analytics (PostHog through ingest.t3.codes). */
export const ANALYTICS_ENABLED = false;

/** Reading ~/.codex/auth.json and ~/.claude.json to tie accounts to an install. */
export const PROVIDER_IDENTITY_LOOKUP_ENABLED = false;

/** Relay connection traces sent to Axiom from the server, web, desktop and mobile clients. */
export const RELAY_TRACING_ENABLED = false;

/** Mobile crash reports and startup timings (expo-observe through the relay to Axiom). */
export const MOBILE_CRASH_REPORTS_ENABLED = false;

/**
 * Where `t3 update` and the CLI installer look for releases. Upstream's releases are
 * not clean, so this points at the fork. A private fork needs GH_TOKEN for `t3 update`.
 */
export const RELEASE_REPOSITORY = "ugudlado/t3code-clean";
