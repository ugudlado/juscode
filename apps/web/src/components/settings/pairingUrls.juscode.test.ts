// juscode: pairing links go to your own server, never upstream's hosted app.
import { describe, expect, it } from "vite-plus/test";

import {
  resolveAdvertisedEndpointPairingUrl,
  resolveHostedPairingUrl,
} from "@t3tools/client-runtime/environment-access";

const HOSTED_APP_URL = "https://app.t3.codes";

describe("juscode pairing links", () => {
  it("never builds an app.t3.codes link, even for a Tailscale HTTPS endpoint", () => {
    const endpoint = "https://box.tail1234.ts.net:8446";
    expect(resolveHostedPairingUrl(endpoint, "secret", HOSTED_APP_URL)).toBeNull();
    const url = resolveAdvertisedEndpointPairingUrl(
      {
        httpBaseUrl: endpoint,
        compatibility: { hostedHttpsApp: "compatible" },
      } as Parameters<typeof resolveAdvertisedEndpointPairingUrl>[0],
      "secret",
      HOSTED_APP_URL,
    );
    expect(new URL(url).origin).toBe(endpoint);
    expect(url).not.toContain("t3.codes");
  });
});
