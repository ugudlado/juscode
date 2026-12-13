// juscode: proves T3 Connect, upstream's model manifest and CLI update checks stay off whatever
// is configured.
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import { vi } from "vite-plus/test";
import { ProviderDriverKind } from "@t3tools/contracts";
import {
  makeProviderMaintenanceCapabilities,
  resolveLatestProviderVersion,
} from "@t3tools/provider-core/server/maintenanceResolver";
import * as ProviderLatestVersions from "@t3tools/provider-core/server/ProviderLatestVersions";
import { latestMuseVersion } from "../../../../packages/provider-muse/src/server/maintenance.ts";

import * as ServerConfig from "../config.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as ModelManifest from "../provider/ModelManifest.ts";
import { relayUrlConfig } from "../cloud/publicConfig.ts";

const CLOUD_ENV = {
  T3CODE_RELAY_URL: "https://relay.example.com",
  T3CODE_CLERK_PUBLISHABLE_KEY: "pk_live_Y2xlcmsuZXhhbXBsZS5jb20k",
  T3CODE_CLERK_CLI_OAUTH_CLIENT_ID: "client_test",
};

describe("juscode network gates", () => {
  it("keeps T3 Connect off with every cloud setting present", async () => {
    const saved = { ...process.env };
    Object.assign(process.env, CLOUD_ENV);
    try {
      vi.resetModules();
      const publicConfig = await import("../cloud/publicConfig.ts");
      assert.isFalse(publicConfig.hasCloudPublicConfig);
    } finally {
      process.env = saved;
    }
  });

  it.effect("accepts no relay URL from the environment", () =>
    Effect.gen(function* () {
      const exit = yield* Effect.exit(relayUrlConfig);
      assert.isTrue(Exit.isFailure(exit));
    }).pipe(Effect.provide(ConfigProvider.layer(ConfigProvider.fromUnknown(CLOUD_ENV)))),
  );

  it.effect("never fetches upstream's model manifest, even with update checks on", () => {
    let requests = 0;
    const client = HttpClient.make((request) => {
      requests += 1;
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({ version: 1 })));
    });
    return Effect.gen(function* () {
      const service = yield* ModelManifest.make;
      const refreshed = yield* service.refresh;
      assert.deepStrictEqual(refreshed, ModelManifest.BUNDLED_MODEL_MANIFEST);
      assert.equal(requests, 0);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        ServerConfig.layerTest(process.cwd(), { prefix: "juscode-model-manifest" }).pipe(
          Layer.provideMerge(NodeServices.layer),
          Layer.provideMerge(ServerSettings.layerTest({ enableProviderUpdateChecks: true })),
          Layer.provideMerge(Layer.succeed(HttpClient.HttpClient, client)),
        ),
      ),
    );
  });

  it.effect("never looks up the newest agent CLI version, from a registry or a vendor", () => {
    let requests = 0;
    let lookups = 0;
    const client = HttpClient.make((request) => {
      requests += 1;
      return Effect.succeed(
        HttpClientResponse.fromWeb(request, Response.json({ version: "9.9.9" })),
      );
    });
    const base = {
      provider: ProviderDriverKind.make("codex"),
      packageName: "@openai/codex",
      updateExecutable: "yarn",
      updateArgs: ["global", "add", "@openai/codex@latest"],
      updateLockKey: "yarn-global",
    };
    return Effect.gen(function* () {
      // A yarn or volta install falls through to the npm registry; a native one asks the vendor.
      const viaRegistry = yield* resolveLatestProviderVersion(
        makeProviderMaintenanceCapabilities(base),
      );
      const viaVendor = yield* resolveLatestProviderVersion({
        ...makeProviderMaintenanceCapabilities(base),
        lookupLatestVersion: Effect.sync(() => {
          lookups += 1;
          return "9.9.9";
        }),
      });
      assert.isNull(viaRegistry);
      assert.isNull(viaVendor);
      assert.equal(requests, 0);
      assert.equal(lookups, 0);
    }).pipe(
      Effect.provide(ProviderLatestVersions.layer),
      Effect.provideService(HttpClient.HttpClient, client),
    );
  });

  it.effect("never asks Meta's release channel for the newest Muse version", () => {
    let requests = 0;
    const client = HttpClient.make((request) => {
      requests += 1;
      return Effect.succeed(
        HttpClientResponse.fromWeb(request, Response.json({ version: "9.9.9" })),
      );
    });
    return Effect.gen(function* () {
      assert.isNull(yield* latestMuseVersion({ MUSE_CHANNEL: "muse-stable" }));
      assert.isNull(yield* latestMuseVersion({}, { fresh: true }));
      assert.equal(requests, 0);
    }).pipe(
      Effect.provide(ProviderLatestVersions.layer),
      Effect.provideService(HttpClient.HttpClient, client),
    );
  });
});
