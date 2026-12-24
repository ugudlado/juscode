// juscode: proves T3 Connect, upstream's model manifest, CLI update checks, the speech cleanup
// model download, the read-aloud runtime download and the mobile store prompts stay off whatever
// is configured.
import * as NodeServices from "@effect/platform-node/NodeServices";
import { assert, describe, it } from "@effect/vitest";
import * as ConfigProvider from "effect/ConfigProvider";
import * as Effect from "effect/Effect";
import * as Exit from "effect/Exit";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Layer from "effect/Layer";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Stream from "effect/Stream";
import { vi } from "vite-plus/test";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import {
  makeProviderMaintenanceCapabilities,
  resolveLatestProviderVersion,
} from "@t3tools/provider-core/server/maintenanceResolver";
import * as ProviderLatestVersions from "@t3tools/provider-core/server/ProviderLatestVersions";
import { latestMuseVersion } from "../../../../packages/provider-muse/src/server/maintenance.ts";
import {
  createReviewPrompt,
  fetchAppStoreUpdate,
} from "../../../../packages/client-runtime/src/appStore.ts";

import * as ServerConfig from "../config.ts";
import * as ServerSettings from "../serverSettings.ts";
import * as ModelManifest from "../provider/ModelManifest.ts";
import { relayUrlConfig } from "../cloud/publicConfig.ts";
import * as AntigravityInstallation from "../provider/AntigravityInstallation.ts";
import * as SpeechCleanupTagger from "../speech/cleanup/CleanupTagger.ts";
import * as LocalSpeechSynthesis from "../speech/LocalSpeechSynthesis.ts";
import * as SpeechModelStore from "../speech/SpeechModelStore.ts";
import * as HostProcess from "@t3tools/shared/HostProcess";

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

  it.effect("never asks Antigravity's release channel for a newer managed runtime", () => {
    let requests = 0;
    const client = HttpClient.make((request) => {
      requests += 1;
      return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json({})));
    });
    const manifest = Effect.succeed(ModelManifest.BUNDLED_MODEL_MANIFEST);
    return Effect.gen(function* () {
      const installation = yield* AntigravityInstallation.AntigravityInstallation;
      assert.isTrue(installation.supported);
      yield* installation.checkForUpdate;
      assert.equal(requests, 0);
    }).pipe(
      Effect.provide(
        AntigravityInstallation.AntigravityInstallation.layer.pipe(
          Layer.provideMerge(
            ServerConfig.layerTest(process.cwd(), { prefix: "juscode-antigravity" }),
          ),
          Layer.provideMerge(ServerSettings.layerTest({ enableProviderUpdateChecks: true })),
          Layer.provideMerge(
            Layer.succeed(ModelManifest.ModelManifest, {
              current: manifest,
              refresh: manifest,
              forceRefresh: manifest,
              refreshOnDemand: manifest,
              refreshInBackground: Effect.void,
            }),
          ),
          Layer.provideMerge(Layer.succeed(HttpClient.HttpClient, client)),
          Layer.provideMerge(
            Layer.succeed(
              SecureRandom.SecureRandom,
              SecureRandom.make((size) => new Uint8Array(size).fill(7)),
            ),
          ),
          Layer.provideMerge(NodeServices.layer),
        ),
      ),
      Effect.provideService(HostProcess.Platform, "linux"),
      Effect.provideService(HostProcess.Architecture, "x64"),
    );
  });

  it.effect("never downloads the speech cleanup model on its own", () => {
    let requests = 0;
    const client = HttpClient.make((request) => {
      requests += 1;
      return Effect.succeed(HttpClientResponse.fromWeb(request, new Response(null)));
    });
    return Effect.gen(function* () {
      const tagger = yield* SpeechCleanupTagger.SpeechCleanupTagger;
      const cleaned = yield* tagger.clean({ text: "um hello", asr: "parakeet", terms: [] });
      assert.isUndefined(cleaned);
      for (let i = 0; i < 20; i += 1) yield* Effect.yieldNow;
      assert.equal(requests, 0);
    }).pipe(
      Effect.scoped,
      Effect.provide(
        SpeechCleanupTagger.layer.pipe(
          Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "juscode-speech" })),
          Layer.provideMerge(Layer.succeed(HttpClient.HttpClient, client)),
          Layer.provideMerge(NodeServices.layer),
        ),
      ),
    );
  });

  it.effect("never downloads a new read-aloud runtime on playback", () => {
    const downloads: Array<string> = [];
    return Effect.gen(function* () {
      const service = yield* LocalSpeechSynthesis.LocalSpeechSynthesis;
      const { models } = yield* service.catalog;
      assert.equal(
        models.find((model) => model.id === "kokoro-82m")?.install?.state,
        "downloadable",
      );
      const error = yield* service
        .stream({ model: "kokoro-82m", text: "Hello", voice: "", speed: 1, language: "en" })
        .pipe(Stream.runDrain, Effect.flip);
      assert.equal(error.reason, "missing-model");
      assert.deepEqual(downloads, []);
    }).pipe(
      Effect.provide(
        LocalSpeechSynthesis.layer.pipe(
          Layer.provide(
            Layer.succeed(
              SpeechModelStore.SpeechModelStore,
              SpeechModelStore.SpeechModelStore.of({
                // The voice's weights are installed; the runtime of the new release is not.
                isReady: (file) => Effect.succeed(file.id !== "pingdotgg/audio.cpp"),
                installedPath: (file) =>
                  Effect.succeed(file.id === "pingdotgg/audio.cpp" ? undefined : "/models/x"),
                download: (file) => Effect.sync(() => (downloads.push(file.filename), "/unused")),
                link: () => Effect.succeed([]),
                linkedFrom: () => Effect.undefined,
                remove: () => Effect.void,
              }),
            ),
          ),
          Layer.provideMerge(ServerConfig.layerTest(process.cwd(), { prefix: "juscode-voice" })),
          Layer.provideMerge(
            Layer.succeed(
              SecureRandom.SecureRandom,
              SecureRandom.make((size) => new Uint8Array(size).fill(7)),
            ),
          ),
          Layer.provideMerge(NodeServices.layer),
        ),
      ),
      Effect.provideService(HostProcess.Platform, "darwin"),
      Effect.provideService(HostProcess.Architecture, "arm64"),
    );
  });

  it("never asks a store for a newer mobile release or for a rating", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      const update = await fetchAppStoreUpdate({
        bundleId: "com.ugudlado.juscode",
        appVersion: "0.0.1",
        osVersion: "18.0",
      });
      assert.isNull(update);
      assert.equal(fetchSpy.mock.calls.length, 0);
    } finally {
      fetchSpy.mockRestore();
    }

    vi.useFakeTimers();
    try {
      let asked = 0;
      const prompt = createReviewPrompt({
        load: () => ({
          startedAt: 0,
          finishedRunIds: Array.from({ length: 20 }, (_, index) => `run-${index}`),
          askedAt: null,
        }),
        save: () => undefined,
        requestReview: async () => {
          asked += 1;
        },
      });
      prompt.threadShown({ runId: "run-new", status: "completed" });
      prompt.threadListShown();
      vi.advanceTimersByTime(60_000);
      assert.equal(asked, 0);
    } finally {
      vi.useRealTimers();
    }
  });
});
