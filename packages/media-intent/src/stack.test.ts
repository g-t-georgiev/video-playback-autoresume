import { describe, expect, it } from "vite-plus/test";
import { classifyStack, parseFrames } from "./stack";

const BASE_JS = "https://www.youtube.com/s/player/0123abcd/player_ias.vflset/en_US/base.js";
const PROBE = "chrome-extension://dhdgffkkebhmkfjojejmpbldmpobfkfo/userscript.html?name=probe";

/** The tracker's own frames, as they top every captured stack. */
const chromeProbeFrames = [
  "Error",
  `    at mediaIntentCaptureStack (${PROBE}:177:20)`,
  `    at #mediaIntentSite (${PROBE}:190:15)`,
  `    at HTMLVideoElement.mediaIntentPause (${PROBE}:211:4)`,
];

describe("classifyStack", () => {
  it("drops the tracker's frames, wherever it's loaded from", () => {
    const { frames } = classifyStack(
      [...chromeProbeFrames, `    at g.pauseVideo (${BASE_JS}:10:20)`].join("\n"),
    );

    expect(frames).toEqual([`g.pauseVideo (${BASE_JS}:10:20)`]);
  });

  it("attributes YouTube's own calls to page script (Chromium)", () => {
    const site = classifyStack(
      [
        ...chromeProbeFrames,
        `    at g.pauseVideo (${BASE_JS}:1234:56)`,
        `    at HTMLButtonElement.<anonymous> (${BASE_JS}:999:1)`,
      ].join("\n"),
    );

    expect(site.origin).toBe("page-script");
    expect(site.scripts).toEqual([
      "www.youtube.com/s/player/0123abcd/player_ias.vflset/en_US/base.js",
    ]);
  });

  it("attributes code run in the Chromium console, even through YouTube's API", () => {
    const site = classifyStack(
      [
        ...chromeProbeFrames,
        `    at g.pauseVideo (${BASE_JS}:1234:56)`,
        "    at <anonymous>:1:14",
      ].join("\n"),
    );

    expect(site.origin).toBe("console");
  });

  it("attributes code run in the Firefox console", () => {
    const site = classifyStack(
      [
        "mediaIntentCaptureStack@moz-extension://1234/probe.user.js:177:20",
        "mediaIntentPause@moz-extension://1234/probe.user.js:211:4",
        "@debugger eval code:1:30",
      ].join("\n"),
    );

    expect(site.origin).toBe("console");
  });

  it("attributes YouTube's calls in Firefox and Safari", () => {
    expect(classifyStack(`mediaIntentPause@x\npauseVideo@${BASE_JS}:1:2`).origin).toBe(
      "page-script",
    );
  });

  it("attributes code run in the Safari console", () => {
    const site = classifyStack(
      ["mediaIntentPause@", "global code@", "evaluateWithScopeExtension@[native code]", "@"].join(
        "\n",
      ),
    );

    expect(site.origin).toBe("console");
  });

  it("attributes calls from another extension", () => {
    const site = classifyStack(
      [...chromeProbeFrames, "    at resume (chrome-extension://abcdef/content.js:12:3)"].join(
        "\n",
      ),
    );

    expect(site.origin).toBe("extension");
    expect(site.scripts).toEqual(["abcdef/content.js"]);
  });

  it("attributes Playwright's evaluate() like the console", () => {
    expect(classifyStack("Error\n    at eval (__playwright_evaluation_script__:3:7)").origin).toBe(
      "console",
    );
  });

  it("attributes Playwright's evaluate() in WebKit, whose frames have no location", () => {
    // As captured in Playwright's WebKit: the page's function, then the evaluate() frames.
    const viaPage = ["mediaIntentPause@", "pageCapture@about:blank:2:63", "@", "evaluate@", "@"];
    const direct = ["mediaIntentPause@", "eval code@", "eval@[native code]", "evaluate@", "@"];

    expect(classifyStack(viaPage.join("\n")).origin).toBe("console");
    expect(classifyStack(direct.join("\n")).origin).toBe("console");
  });

  it("attributes a WebKit timer the page set to page script", () => {
    // An anonymous timer callback has an empty name, but a location.
    const frames = ["mediaIntentPause@", `pauseVideo@${BASE_JS}:2:63`, `@${BASE_JS}:3:70`];

    expect(classifyStack(frames.join("\n")).origin).toBe("page-script");
  });

  it("attributes a URL-less frame inside page script to the page", () => {
    // Page code calling eval(): the outermost frame, the page's, decides.
    const frames = ["mediaIntentPause@", "eval code@", "eval@[native code]", `run@${BASE_JS}:1:2`];
    const site = classifyStack(frames.join("\n"));

    expect(site.origin).toBe("page-script");
  });

  it("is unknown without any frame to go by", () => {
    expect(classifyStack(undefined)).toEqual({ origin: "unknown", frames: [], scripts: [] });
  });
});

describe("parseFrames", () => {
  it("drops the message line and V8's `at` prefix", () => {
    expect(parseFrames("TypeError: x\n    at f (a.js:1:1)\n\n    at g (b.js:2:2)")).toEqual([
      "f (a.js:1:1)",
      "g (b.js:2:2)",
    ]);
  });
});
