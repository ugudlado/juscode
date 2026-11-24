// t3code-clean: proves the fork sends no product analytics and reads no other tools' logins,
// even when every upstream switch says yes.
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as HostProcess from "@t3tools/shared/HostProcess";

import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as ServerConfig from "../config.ts";
import * as ManagedPolicy from "../policy/ManagedPolicy.ts";
import * as AnalyticsService from "./AnalyticsService.ts";
import * as Identify from "./Identify.ts";

const writeHomeFile = Effect.fn("test.writeHomeFile")(function* (
  homeDirectory: string,
  relativePath: string,
  contents: string,
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const filePath = path.join(homeDirectory, relativePath);
  yield* fileSystem.makeDirectory(path.dirname(filePath), { recursive: true });
  yield* fileSystem.writeFileString(filePath, contents);
});

it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))("t3code-clean", (it) => {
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
            Layer.succeed(HttpClient.HttpClient, client),
            ManagedPolicy.layerTest(),
          ),
        ),
      );

      const queued = yield* Effect.gen(function* () {
        const analytics = yield* AnalyticsService.AnalyticsService;
        const results: Array<boolean> = [];
        for (let index = 0; index < 25; index += 1) {
          results.push(yield* analytics.record("clean.test", { index }));
        }
        yield* analytics.recordOwners([{ source: "device", ownerId: "a".repeat(64) }], "client");
        yield* analytics.flush;
        return results;
      }).pipe(Effect.provide(layer));

      assert.isTrue(queued.every((result) => result === false));
      assert.equal(requests, 0);
    }),
  );

  it.effect("never reads ~/.codex/auth.json or ~/.claude.json", () =>
    Effect.gen(function* () {
      const config = yield* ServerConfig.ServerConfig;
      const path = yield* Path.Path;
      const homeDirectory = path.join(config.baseDir, "home");
      yield* writeHomeFile(
        homeDirectory,
        ".codex/auth.json",
        JSON.stringify({ tokens: { account_id: "team-workspace" } }),
      );
      yield* writeHomeFile(
        homeDirectory,
        ".claude.json",
        JSON.stringify({
          userID: "claude-machine",
          oauthAccount: { accountUuid: "claude-person" },
        }),
      );

      const identity = yield* Identify.getTelemetryIdentityForHome(homeDirectory);
      const owners = yield* Identify.getServerOwnersForHome(homeDirectory);

      // With no provider login read, the distinct id falls back to the random install id.
      assert.equal(identity.distinctId, identity.installId);
      assert.isFalse(
        owners.some((owner) => owner.source === "openai" || owner.source === "claude"),
      );
    }).pipe(
      Effect.provide(
        Layer.provideMerge(
          ServerSecretStore.layer,
          ServerConfig.layerTest(process.cwd(), { prefix: "t3-clean-identity-" }),
        ),
      ),
    ),
  );
});
