/** DOM selectors for the YouTube player elements the script interacts with. */
export const Selectors = {
  Video: "video",
  ConfirmButton: 'button[aria-label="Yes"]',
  PlayButton: "button.ytp-play-button",
  PlayerWrapper: ".html5-video-player",
} as const;

export const Timings = {
  /** Delay before resuming after a pause that wasn't initiated by the user. */
  resumeDelayMs: 500,
  /** Polling interval while waiting for the confirm dialog button. */
  pollIntervalMs: 50,
  /** How long to wait for the confirm dialog button before giving up. */
  confirmButtonTimeoutMs: 2000,
  /** A pause this soon after a Space key press or a click in the player is user-initiated. */
  userInputWindowMs: 250,
} as const;

/** Hosts where the script is allowed to run. Local hosts are used by the dev demo. */
export function isSupportedHost(hostname: string = location.hostname): boolean {
  return hostname.includes("youtube") || hostname === "localhost" || hostname === "127.0.0.1";
}
