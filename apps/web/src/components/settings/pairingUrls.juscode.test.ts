// juscode: pairing links go to your own server, never upstream's hosted app.
import { describe, expect, it } from "vite-plus/test";

import { resolveAdvertisedEndpointPairingUrl } from "./ConnectionsSettings.logic";
import { resolveHostedPairingUrl } from "./pairingUrls";

describe("juscode pairing links", () => {
  it("never builds an app.t3.codes link, even for a Tailscale HTTPS endpoint", () => {
    const endpoint = "https://box.tail1234.ts.net:8446";
    expect(resolveHostedPairingUrl(endpoint, "secret")).toBeNull();
    const url = resolveAdvertisedEndpointPairingUrl(
      {
        httpBaseUrl: endpoint,
        compatibility: { hostedHttpsApp: "compatible" },
      } as Parameters<typeof resolveAdvertisedEndpointPairingUrl>[0],
      "secret",
    );
    expect(new URL(url).origin).toBe(endpoint);
    expect(url).not.toContain("t3.codes");
  });
});
