// juscode: a PR video loads only from an allowed host; any other host gets a link, not a player.
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";

import { PullRequestMarkdown, PullRequestMarkdownContext } from "./PullRequestMarkdown";

// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- GTProvider renders nothing under renderToStaticMarkup, and browser tests cannot run on the Mac.
vi.mock("gt-react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("gt-react")>()),
  useGT: () => String.raw,
  T: ({ children }: { children: ReactNode }) => children,
  Var: ({ children }: { children: ReactNode }) => children,
}));
// oxlint-disable-next-line t3code/no-mock-soup-in-tests -- the text around the video is not under test.
vi.mock("../ChatMarkdown", () => ({ default: () => null }));
// MediaVideoPlayer compares the video origin with the page origin while rendering.
vi.stubGlobal("window", { location: { origin: "http://localhost:3773" } });

function renderBody(video: string) {
  return renderToStaticMarkup(
    <PullRequestMarkdownContext
      value={{ extensions: {}, lineBreaks: false, threadRef: null, repository: null }}
    >
      <PullRequestMarkdown
        text={`intro\n\n${video}\n`}
        cwd="/repo"
        environmentId={EnvironmentId.make("local")}
      />
    </PullRequestMarkdownContext>,
  );
}

it("shows a video from a host the user did not allow as a link, not a player", () => {
  const html = renderBody("https://tracker.example.com/pixel.mp4");
  expect(html).toContain('href="https://tracker.example.com/pixel.mp4"');
  expect(html).not.toContain("<video");
});

it("plays a video from an allowed host", () => {
  const html = renderBody("https://box.tail4397c5.ts.net/demo.mp4");
  expect(html).toMatch(/<video [^>]*src="https:\/\/box\.tail4397c5\.ts\.net\/demo\.mp4"/);
});

it("shows a video another tailnet serves as a link", () => {
  const html = renderBody("https://funnel.tail1234.ts.net/pixel.mp4");
  expect(html).not.toContain("<video");
});

it("shows TanStack Source media as a link instead of fetching it through the server", () => {
  const url = "https://source.tanstack.com/o/r/assets/demo.mp4";
  const html = renderBody(url);
  expect(html).toContain(`href="${url}"`);
  expect(html).not.toContain("<video");
});
