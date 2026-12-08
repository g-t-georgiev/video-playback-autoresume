/** DOM selectors for the YouTube player elements the script interacts with. */
export const Selectors = {
  /**
   * The confirm button of the "Video paused. Continue watching?" dialog. Matched
   * by structure rather than by its label, which YouTube translates; the
   * English label stays as a fallback in case the structure changes.
   */
  ConfirmButton: [
    "yt-confirm-dialog-renderer #confirm-button button",
    'ytd-popup-container button[aria-label="Yes"]',
  ].join(", "),
  PlayButton: "button.ytp-play-button",
  PlayerWrapper: ".html5-video-player",
  /** Muted previews that play while hovering thumbnails; never resume those. */
  InlinePreview: "#inline-preview-player, ytd-video-preview",
  /** Where the in-player toggle button goes, next to captions and settings. */
  PlayerRightControls: ".ytp-right-controls",
} as const;

export const Timings = {
  /** Delay before resuming after a pause that wasn't initiated by the user. */
  resumeDelayMs: 500,
  /** How long to wait for the confirm dialog button before giving up. */
  confirmButtonTimeoutMs: 2000,
  /** A pause this soon after a Space key press or a click in the player is user-initiated. */
  userInputWindowMs: 250,
  /** How long a resume notification stays on screen. */
  toastMs: 4000,
} as const;

/** Hosts where the script is allowed to run. Local hosts are used by the dev demo. */
export function isSupportedHost(hostname: string = location.hostname): boolean {
  return (
    hostname === "youtube.com" ||
    hostname.endsWith(".youtube.com") ||
    hostname === "localhost" ||
    hostname === "127.0.0.1"
  );
}
