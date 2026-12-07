import { vi, type Mock } from "vite-plus/test";

/** `play`/`pause` are mock properties (not methods), so asserting on them is `this`-safe. */
export type FakeVideo = Omit<HTMLVideoElement, "play" | "pause"> & {
  play: Mock<() => Promise<void>>;
  pause: Mock<() => void>;
};

/**
 * A `<video>` whose `paused` state and `play`/`pause` methods behave like a
 * real media element, synchronously dispatching `play`/`pause` events.
 */
export function createFakeVideo({ paused = false } = {}): FakeVideo {
  const video = document.createElement("video") as FakeVideo;
  let isPaused = paused;

  Object.defineProperty(video, "paused", { get: () => isPaused, configurable: true });

  video.play = vi.fn(async () => {
    if (!isPaused) return;
    isPaused = false;
    video.dispatchEvent(new Event("play"));
  });
  video.pause = vi.fn(() => {
    if (isPaused) return;
    isPaused = true;
    video.dispatchEvent(new Event("pause"));
  });

  return video;
}

/** Builds the YouTube player DOM the script queries, around a fake video. */
export function createPlayerDom(video: FakeVideo = createFakeVideo()) {
  const wrapper = document.createElement("div");
  wrapper.className = "html5-video-player";
  wrapper.tabIndex = 0;

  const container = document.createElement("div");
  container.tabIndex = -1;
  container.append(video);

  const playButton = document.createElement("button");
  playButton.className = "ytp-play-button";

  wrapper.append(container, playButton);
  document.body.append(wrapper);

  return { wrapper, container, playButton, video };
}

/** Adds the "Continue watching?" dialog; returns its Yes button. */
export function showConfirmDialog(): HTMLButtonElement {
  const yes = document.createElement("button");
  yes.setAttribute("aria-label", "Yes");
  yes.addEventListener("click", () => yes.remove());
  document.body.append(yes);
  return yes;
}
