import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  pullRequestImageGallery,
  pullRequestMediaUri,
  resolvePullRequestImageUri,
} from "./pullRequestMediaSource";

// juscode: PR media on mobile loads only from GitHub and your own tailnet, however it is drawn.
const location = { environmentId: EnvironmentId.make("test"), cwd: "/repo" };
const tracker = "https://tracker.example/pixel.png";
const github = "https://github.com/user-attachments/assets/abc-123";

describe("juscode: mobile PR media hosts", () => {
  it("never resolves a native image from another host, even when the server would sign it", async () => {
    const refresh = async () => "https://signed.example/pixel.png";
    await expect(resolvePullRequestImageUri(tracker, location, true, refresh)).rejects.toThrow(
      "blocked",
    );
    await expect(resolvePullRequestImageUri(tracker, null, true, refresh)).rejects.toThrow(
      "blocked",
    );
    expect(await resolvePullRequestImageUri(github, location, true, refresh)).toBe(
      "https://signed.example/pixel.png",
    );
  });

  it("keeps other hosts out of the gallery and out of direct loads", () => {
    expect(
      pullRequestImageGallery(`![a](${tracker}) ![b](${github})`, location, null),
    ).toHaveLength(1);
    expect(pullRequestMediaUri(tracker, false, { _tag: "Loading" })).toEqual({
      uri: null,
      proxied: false,
      unavailable: true,
    });
  });
});
