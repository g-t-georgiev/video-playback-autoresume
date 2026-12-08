import { describe, expect, it } from "vite-plus/test";
import { isUserIntent, judge, type Evidence } from "./verdict";

const none: Evidence = { mediaSessionAgoMs: null, inputAgoMs: null, callOrigin: null };

describe("judge", () => {
  it("prefers a recent Media Session action (media keys, OS panel)", () => {
    expect(judge({ mediaSessionAgoMs: 30, inputAgoMs: 10, callOrigin: "page-script" })).toBe(
      "media-session",
    );
  });

  it("falls back to recent trusted input", () => {
    expect(judge({ ...none, inputAgoMs: 40, callOrigin: "page-script" })).toBe("user-input");
  });

  it("ignores evidence older than the window", () => {
    expect(judge({ mediaSessionAgoMs: 5_000, inputAgoMs: 1_500, callOrigin: "page-script" })).toBe(
      "page-script",
    );
    expect(judge({ ...none, inputAgoMs: 1_500 }, 2_000)).toBe("user-input");
  });

  it("uses the caller without input", () => {
    expect(judge({ ...none, callOrigin: "console" })).toBe("console");
  });

  it("is native without any JS call", () => {
    expect(judge(none)).toBe("native");
  });
});

describe("isUserIntent", () => {
  it("counts media keys, input and the console as the user's", () => {
    expect(["media-session", "user-input", "console"].every((v) => isUserIntent(v as never))).toBe(
      true,
    );
    expect(isUserIntent("page-script")).toBe(false);
    expect(isUserIntent("native")).toBe(false);
  });
});
