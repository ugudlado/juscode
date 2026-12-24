// juscode: the fork's gates stay off however the environment is set.
import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as CleanBuild from "./cleanBuild.ts";
import { DEFAULT_HOSTED_APP_URL } from "./connectAuth.ts";
import { faviconUrlForOrigin, toolActivityFaviconUrl } from "./favicon.ts";
import { buildNewThreadLink } from "./promptLinks.ts";
import { providerAuthReturnUrl } from "./providerAuthReturnUrl.ts";
import { hostedThreadLink } from "./threadLinks.ts";
import { classifyMarkdownImageSource } from "./markdownLinks.ts";
import { isRelayTracingEnabled } from "./otelEnvironment.ts";
import * as RelayTracing from "./relayTracing.ts";

describe("juscode gates", () => {
  it("keeps every call home off", () => {
    assert.isFalse(CleanBuild.ANALYTICS_ENABLED);
    assert.isFalse(CleanBuild.RELAY_TRACING_ENABLED);
    assert.isFalse(CleanBuild.MOBILE_CRASH_REPORTS_ENABLED);
    assert.isFalse(CleanBuild.CLOUD_CONNECT_ENABLED);
    assert.isFalse(CleanBuild.DESKTOP_AUTO_UPDATE_ENABLED);
    assert.isFalse(CleanBuild.MODEL_MANIFEST_FETCH_ENABLED);
    assert.isFalse(CleanBuild.REMOTE_FAVICON_PROXY_ENABLED);
    assert.isFalse(CleanBuild.SITE_FAVICONS_ENABLED);
    assert.isFalse(CleanBuild.UPSTREAM_TRIAGE_ENABLED);
    assert.isFalse(CleanBuild.NPM_RELEASE_LOOKUP_ENABLED);
    assert.isFalse(CleanBuild.PROVIDER_UPDATE_CHECK_ENABLED);
    assert.isFalse(CleanBuild.SPEECH_CLEANUP_MODEL_DOWNLOAD_ENABLED);
    assert.isFalse(CleanBuild.GITHUB_STAR_PROMPT_ENABLED);
    assert.isFalse(CleanBuild.UPSTREAM_TASK_CACHE_ENABLED);
    assert.isFalse(CleanBuild.STORE_PROMPTS_ENABLED);
    assert.isFalse(CleanBuild.SPEECH_RUNTIME_AUTO_DOWNLOAD_ENABLED);
    assert.isFalse(
      CleanBuild.isAllowedRemoteImageUrl(
        "https://www.google.com/s2/favicons?domain=railway.com&sz=64",
      ),
    );
    assert.isFalse(CleanBuild.UPSTREAM_HOSTED_APP_ENABLED);
  });

  it("points browser links at your own server, never app.t3.codes", () => {
    assert.equal(DEFAULT_HOSTED_APP_URL, CleanBuild.APP_URL);
    assert.match(CleanBuild.APP_URL, /^https:\/\/[^/]+\.ts\.net(:\d+)?$/);
    const ref = { environmentId: "env", threadId: "thread" } as Parameters<
      typeof hostedThreadLink
    >[0];
    assert.isTrue(hostedThreadLink(ref).startsWith(`${CleanBuild.APP_URL}/threads/`));
    assert.isTrue(buildNewThreadLink({ prompt: "hi" }).startsWith(`${CleanBuild.APP_URL}/new`));
    assert.isUndefined(providerAuthReturnUrl("https://app.t3.codes/welcome"));
  });

  it("asks no third party for favicons", () => {
    assert.isNull(faviconUrlForOrigin("https://example.com/page"));
    assert.isNull(toolActivityFaviconUrl({ pageUrl: "https://example.com/page" }, "light"));
    assert.isNull(
      toolActivityFaviconUrl(
        { pageUrl: "https://example.com", faviconUrl: "https://example.com/icon.png" },
        "dark",
      ),
    );
  });

  it("loads remote markdown images only from GitHub and your own tailnet", () => {
    const tag = (src: string) => classifyMarkdownImageSource(src)._tag;
    assert.equal(tag("https://tracker.example.com/pixel.gif"), "Blocked");
    assert.equal(tag("//tracker.example.com/pixel.gif"), "Blocked");
    assert.equal(tag("https://github.com.evil.example/x.png"), "Blocked");
    assert.equal(tag("https://user-images.githubusercontent.com/1/a.png"), "Direct");
    assert.equal(tag("https://github.com/o/r/assets/1"), "Direct");
    assert.equal(tag("https://box.tail4397c5.ts.net/shot.png"), "Direct");
    assert.equal(tag("https://funnel.tail1234.ts.net/pixel.png"), "Blocked");
    assert.equal(tag("data:image/png;base64,AAAA"), "Direct");
  });

  it("reports relay tracing off even when the environment asks for it", () => {
    assert.isFalse(
      isRelayTracingEnabled({
        T3CODE_TELEMETRY_ENABLED: "true",
        T3CODE_OTEL_SDK_DISABLED: "false",
        OTEL_SDK_DISABLED: "false",
      }),
    );
  });

  it.effect("builds no relay tracer even with an exporter configured", () => {
    let requests = 0;
    const client = HttpClient.make((request) => {
      requests += 1;
      return Effect.succeed(
        HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })),
      );
    });
    const relayLayer = RelayTracing.layer(
      { tracesUrl: "http://localhost/v1/traces", tracesDataset: "d", tracesToken: "t" },
      {
        serviceName: "test",
        serviceVersion: "0",
        serviceInstanceId: "i",
        runtime: "node",
        client: "web",
      },
    ).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client)));
    return Effect.gen(function* () {
      const tracer = yield* RelayTracing.RelayClientTracer;
      assert.isTrue(Option.isNone(tracer));
      assert.equal(requests, 0);
    }).pipe(Effect.provide(relayLayer));
  });
});
