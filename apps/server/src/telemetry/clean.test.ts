// juscode: proves the fork sends no product analytics, even when every upstream switch says yes.
// Login files (~/.codex/auth.json, ~/.claude.json) are covered by clean-guard's login-file counts.
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as HostProcess from "@t3tools/shared/HostProcess";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ServerConfig from "../config.ts";
import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import * as AnalyticsService from "./AnalyticsService.ts";

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("juscode", (it) => {
  it.effect("records and sends nothing even with telemetry turned on everywhere", () =>
    Effect.gen(function* () {
      let requests = 0;
      const client = HttpClient.make((request) => {
        requests += 1;
        return Effect.succeed(
          HttpClientResponse.fromWeb(request, new Response(null, { status: 204 })),
        );
      });
      const layer = AnalyticsService.layer.pipe(
        Layer.provideMerge(
          ServerConfig.ServerConfig.layerTest(process.cwd(), { prefix: "t3-clean-analytics-" }),
        ),
        Layer.provide(
          ConfigProvider.layer(
            ConfigProvider.fromUnknown({
              T3CODE_TELEMETRY_ENABLED: true,
              T3CODE_POSTHOG_KEY: "phc_test_key",
              T3CODE_POSTHOG_HOST: "http://localhost",
            }),
          ),
        ),
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(HostProcess.Platform, "darwin"),
            Layer.succeed(HostProcess.Architecture, "arm64"),
            // Upstream's tiers read the host environment: these ask for the most it sends.
            Layer.succeed(HostProcess.Environment, {
              T3CODE_TELEMETRY_ENABLED: "true",
              T3CODE_TELEMETRY_TIER: "full",
            }),
            Layer.succeed(HttpClient.HttpClient, client),
            ManagedPolicy.layerTest(),
          ),
        ),
      );

      const queued = yield* Effect.gen(function* () {
        const analytics = yield* AnalyticsService.AnalyticsService;
        yield* Effect.result(analytics.setTier({ tier: "full" }));
        assert.equal((yield* analytics.status).effectiveTier, "off");
        const results: Array<boolean> = [];
        for (let index = 0; index < 25; index += 1) {
          results.push(yield* analytics.record("clean.test", { index }));
        }
        results.push(
          yield* analytics.recordError({
            runtime: "server",
            source: "clean.test",
            errorTag: "Boom",
          }),
        );
        yield* analytics.recordOwners([{ source: "device", ownerId: "a".repeat(64) }], "client");
        yield* analytics.flush;
        return results;
      }).pipe(Effect.provide(layer));

      assert.isTrue(queued.every((result) => result === false));
      assert.equal(requests, 0);
    }),
  );

  it.effect("ignores a T3 Connect link left over from upstream", () =>
    Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const config = yield* ServerConfig.ServerConfig;
      const secrets = yield* ServerSecretStore.ServerSecretStore;
      yield* fileSystem.makeDirectory(config.secretsDir, { recursive: true });
      // What an upstream build leaves behind after `t3 connect`.
      for (const name of ServerSecretStore.CONNECT_ONLY_SECRETS) {
        yield* fileSystem.writeFileString(path.join(config.secretsDir, `${name}.bin`), "true");
      }
      for (const name of ServerSecretStore.CONNECT_ONLY_SECRETS) {
        assert.isTrue(Option.isNone(yield* secrets.get(name)), name);
      }
      yield* secrets.set("cloud-relay-url", new TextEncoder().encode("https://relay.example"));
      assert.strictEqual(
        yield* fileSystem.readFileString(path.join(config.secretsDir, "cloud-relay-url.bin")),
        "true",
      );
      // Other secrets are untouched.
      yield* secrets.set("session-signing-key", new Uint8Array([1, 2, 3]));
      assert.isTrue(Option.isSome(yield* secrets.get("session-signing-key")));
    }).pipe(
      Effect.provide(
        ServerSecretStore.layer.pipe(
          Layer.provideMerge(
            ServerConfig.ServerConfig.layerTest(process.cwd(), { prefix: "t3-clean-connect-" }),
          ),
        ),
      ),
    ),
  );
});
