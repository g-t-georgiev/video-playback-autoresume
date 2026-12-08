import { vi, type Mock } from "vite-plus/test";

/** `play`/`pause` are mock properties (not methods), so asserting on them is `this`-safe. */
export type FakeVideo = Omit<HTMLVideoElement, "play" | "pause"> & {
  play: Mock<() => Promise<void>>;
  pause: Mock<() => void>;
  /** Plays to the end, like a real element: `ended` turns true, then `pause` and `ended` fire. */
  finish: () => void;
};

/**
 * A `<video>` whose `paused` state and `play`/`pause` methods behave like a
 * real media element, synchronously dispatching `play`/`pause` events.
 */
export function createFakeVideo({ paused = false } = {}): FakeVideo {
  const video = document.createElement("video") as FakeVideo;
  let isPaused = paused;
  let isEnded = false;

  Object.defineProperty(video, "paused", { get: () => isPaused, configurable: true });
  Object.defineProperty(video, "ended", { get: () => isEnded, configurable: true });

  video.play = vi.fn(async () => {
    if (!isPaused) return;
    // Playing an ended video starts it over.
    isEnded = false;
    isPaused = false;
    video.dispatchEvent(new Event("play"));
  });
  video.pause = vi.fn(() => {
    if (isPaused) return;
    isPaused = true;
    video.dispatchEvent(new Event("pause"));
  });
  video.finish = () => {
    if (isPaused) return;
    isEnded = true;
    isPaused = true;
    video.dispatchEvent(new Event("pause"));
    video.dispatchEvent(new Event("ended"));
  };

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

/**
 * Adds the "Continue watching?" dialog with YouTube's structure; returns its
 * confirm button. `label` is the button's translated text ("Yes" in English).
 *
 * `state` is the Polymer dialog's: `open`, `opening` (open but not rendered
 * yet, as in a hidden page, which runs no animation frames) or `closed` (kept
 * in the DOM, hidden).
 */
export function showConfirmDialog({
  label = "Yes",
  parent = document.body,
  state = "open",
}: {
  label?: string;
  parent?: Element;
  state?: "open" | "opening" | "closed";
} = {}): HTMLButtonElement {
  const popup = document.createElement("ytd-popup-container");
  const paperDialog = document.createElement("tp-yt-paper-dialog");
  paperDialog.setAttribute("role", "dialog");
  if (state !== "open") paperDialog.style.display = "none";
  if (state === "closed") paperDialog.setAttribute("aria-hidden", "true");
  const dialog = document.createElement("yt-confirm-dialog-renderer");
  const confirm = document.createElement("yt-button-renderer");
  confirm.id = "confirm-button";

  const yes = document.createElement("button");
  yes.textContent = label;
  yes.setAttribute("aria-label", label);
  yes.addEventListener("click", () => popup.remove());

  confirm.append(yes);
  dialog.append(confirm);
  paperDialog.append(dialog);
  popup.append(paperDialog);
  parent.append(popup);
  return yes;
}
