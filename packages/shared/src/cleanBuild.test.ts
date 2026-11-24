// t3code-clean: relay traces stay off however the environment is set.
import { assert, describe, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";

import * as CleanBuild from "./cleanBuild.ts";
import { isRelayTracingEnabled } from "./otelEnvironment.ts";
import * as RelayTracing from "./relayTracing.ts";

describe("t3code-clean gates", () => {
  it("keeps every call home off", () => {
    assert.isFalse(CleanBuild.ANALYTICS_ENABLED);
    assert.isFalse(CleanBuild.PROVIDER_IDENTITY_LOOKUP_ENABLED);
    assert.isFalse(CleanBuild.RELAY_TRACING_ENABLED);
    assert.isFalse(CleanBuild.MOBILE_CRASH_REPORTS_ENABLED);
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

  it.effect("builds no relay tracer even with an exporter configured", () =>
    Effect.gen(function* () {
      let requests = 0;
      const client = HttpClient.make((request) => {
        requests += 1;
        return Effect.succeed(
          HttpClientResponse.fromWeb(request, new Response(null, { status: 200 })),
        );
      });
      const tracer = yield* Effect.gen(function* () {
        return yield* RelayTracing.RelayClientTracer;
      }).pipe(
        Effect.provide(
          RelayTracing.layer(
            { tracesUrl: "http://localhost/v1/traces", tracesDataset: "d", tracesToken: "t" },
            {
              serviceName: "test",
              serviceVersion: "0",
              serviceInstanceId: "i",
              runtime: "node",
              client: "web",
            },
          ).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, client))),
        ),
      );
      assert.isTrue(Option.isNone(tracer));
      assert.equal(requests, 0);
    }),
  );
});
