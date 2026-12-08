import { afterEach, describe, expect, it } from "vite-plus/test";
import { isPlayerVideo, isYouTubeHost } from "./index";
import { createFakeVideo, createPlayerDom, showConfirmDialog } from "./testing";

afterEach(() => {
  document.body.replaceChildren();
});

describe("isPlayerVideo", () => {
  it("accepts the video inside a player", () => {
    const { video } = createPlayerDom();
    expect(isPlayerVideo(video)).toBe(true);
  });

  it("rejects thumbnail previews, stray videos and other targets", () => {
    const preview = document.createElement("div");
    preview.id = "inline-preview-player";
    preview.className = "html5-video-player";
    const previewVideo = createFakeVideo();
    preview.append(previewVideo);
    document.body.append(preview);

    expect(isPlayerVideo(previewVideo)).toBe(false);
    expect(isPlayerVideo(document.createElement("video"))).toBe(false);
    expect(isPlayerVideo(document.body)).toBe(false);
    expect(isPlayerVideo(null)).toBe(false);
  });
});

describe("isYouTubeHost", () => {
  it.each(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com"])(
    "accepts %s",
    (host) => expect(isYouTubeHost(host)).toBe(true),
  );

  it.each(["notyoutube.com", "youtube.com.evil.test", "localhost", "youtu.be"])(
    "rejects %s",
    (host) => expect(isYouTubeHost(host)).toBe(false),
  );
});

describe("showConfirmDialog", () => {
  it("builds a dialog the confirm selector finds, removed on click", async () => {
    const { Selectors } = await import("./selectors");
    const yes = showConfirmDialog({ label: "Ja" });

    expect(document.querySelector(Selectors.ConfirmButton)).toBe(yes);
    yes.click();
    expect(yes.isConnected).toBe(false);
  });
});
