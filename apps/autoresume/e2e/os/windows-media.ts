import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const SCRIPT = fileURLToPath(new URL("./windows-media.ps1", import.meta.url));

export interface MediaSessionInfo {
  app: string;
  title: string;
  status: "Closed" | "Opened" | "Changing" | "Stopped" | "Playing" | "Paused";
}

async function windowsMedia(action: string, title?: string): Promise<string> {
  const args = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SCRIPT, "-Action", action];
  if (title !== undefined) args.push("-Title", title);
  const { stdout } = await run("powershell.exe", args, { windowsHide: true });
  return stdout.trim();
}

/**
 * Windows' own media controls (System Media Transport Controls): what the
 * media flyout, the keyboard media keys and headset buttons go through before
 * the browser runs the page's Media Session handler.
 */
export const windowsMediaControls = {
  async sessions(): Promise<MediaSessionInfo[]> {
    const json = await windowsMedia("sessions");
    return json ? (JSON.parse(json) as MediaSessionInfo[]) : [];
  },

  /** The session that media keys go to. */
  async current(): Promise<MediaSessionInfo | null> {
    const json = await windowsMedia("current");
    return json ? (JSON.parse(json) as MediaSessionInfo | null) : null;
  },

  /** Pauses the session titled `title`, as the flyout's pause button or a headset button does. */
  pause: (title: string) => windowsMedia("pause", title).then(() => undefined),

  play: (title: string) => windowsMedia("play", title).then(() => undefined),

  /** Presses the keyboard Play/Pause media key, system-wide. */
  pressPlayPauseKey: () => windowsMedia("key").then(() => undefined),
};
