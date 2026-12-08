import { isYouTubeHost } from "@vpa/youtube";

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

/** Hosts where the script is allowed to run: YouTube, plus local hosts for the dev demo. */
export function isSupportedHost(hostname: string = location.hostname): boolean {
  return isYouTubeHost(hostname) || hostname === "localhost" || hostname === "127.0.0.1";
}
