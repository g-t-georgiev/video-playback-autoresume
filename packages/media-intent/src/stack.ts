/** Who started a call, judged from its stack trace. */
export type CallOrigin = "page-script" | "console" | "extension" | "unknown";

export interface CallSite {
  origin: CallOrigin;
  /** Frames, innermost first, with the tracker's own frames removed. */
  frames: string[];
  /** Scripts on the stack (`host/path`), innermost first, without repeats. */
  scripts: string[];
}

/**
 * The tracker's own frames: its wrappers are named `mediaIntent*`, so they can
 * be dropped wherever the script is loaded from.
 */
const OWN_FRAME = /mediaIntent|MediaIntentTracker/;

/**
 * Frames of code typed or pasted in DevTools, or run by automation:
 * - Chromium: `<anonymous>` as the location (not a function name such as
 *   `Object.<anonymous> (https://…)`),
 * - Firefox: `debugger eval code`,
 * - Safari: its console evaluator,
 * - Playwright/Puppeteer `evaluate()`,
 * - WebKit/Gecko frames with no location at all (`@`, `global code@`,
 *   `evaluate@`): code with no source URL, which is what the console and
 *   automation run. Page scripts, inline ones too, always carry a URL. Native
 *   frames (`eval@[native code]`) do have one.
 */
const CONSOLE_FRAME =
  /(?:^|\()<anonymous>(?::\d+)*\)?$|debugger eval code|evaluateWithScopeExtension|_evaluateOn|__(?:playwright|puppeteer)_evaluation_script__|^[^@]*@$/;

const EXTENSION_URL = /(?:chrome|moz|safari-web)-extension:\/\/[^\s)]+|userscript\.html[^\s)]*/i;
const PAGE_URL = /https?:\/\/[^\s)]+/;

/** Splits `Error().stack` into frame lines (V8 `at …`, Gecko/WebKit `fn@url`). */
export function parseFrames(stack: string | undefined): string[] {
  if (!stack) return [];

  return stack
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !/^\w*Error\b/.test(line))
    .map((line) => line.replace(/^at /, ""));
}

/** Script `host/path` of a frame, without query, line and column. */
function scriptOf(frame: string): string | null {
  const url = EXTENSION_URL.exec(frame)?.[0] ?? PAGE_URL.exec(frame)?.[0];
  if (!url) return null;

  try {
    const { host, pathname } = new URL(url.replace(/(?::\d+){1,2}$/, ""));
    return `${host}${pathname}`;
  } catch {
    return url;
  }
}

function originOf(frame: string): CallOrigin {
  if (CONSOLE_FRAME.test(frame)) return "console";
  if (EXTENSION_URL.test(frame)) return "extension";
  if (PAGE_URL.test(frame)) return "page-script";
  return "unknown";
}

/**
 * Judges who started a call from the stack captured inside a tracker wrapper.
 * The outermost known frame decides: page code running a console command is
 * the console's call, an extension calling YouTube's player API the
 * extension's. Async hops (timers, promises) cut the stack, so a call
 * scheduled from the console can look like page script: the raw frames are
 * kept for that reason.
 */
export function classifyStack(stack: string | undefined): CallSite {
  const frames = parseFrames(stack).filter((frame) => !OWN_FRAME.test(frame));
  const scripts = [...new Set(frames.map(scriptOf).filter((s): s is string => s !== null))];

  let origin: CallOrigin = "unknown";
  for (let i = frames.length - 1; i >= 0 && origin === "unknown"; i--) {
    origin = originOf(frames[i]!);
  }

  return { origin, frames, scripts };
}
