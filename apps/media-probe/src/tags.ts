import type { Verdict } from "@vpa/media-intent";

/** The scenarios to record (see the README), offered as tags. */
export const TAG_PRESETS = [
  "click",
  "space / k",
  "media key",
  "os media panel",
  "headset button",
  "unplug headphones",
  "console pause",
  "prompt",
  "ad / video end",
  "other tab audio",
] as const;

/** The group of events recorded without a tag (only events from before tags existed). */
export const UNTAGGED = "(untagged)";

/** Trimmed, lowercased, without empty tags or repeats, in their first order. */
export function normalizeTags(tags: Iterable<string>): string[] {
  const seen = new Set<string>();
  for (const tag of tags) {
    const clean = tag.trim().replace(/\s+/g, " ").toLowerCase();
    if (clean) seen.add(clean);
  }
  return [...seen];
}

/** What a preset tag's events should get, from the README's scenario table. */
export interface Expectation {
  verdicts: readonly Verdict[];
  /** The event types it applies to: for a scenario that only pauses, a play is something else. */
  events: readonly ("play" | "pause")[];
}

const BOTH = ["play", "pause"] as const;

/**
 * Expected verdicts per preset. Presets the README marks `?` (unplug
 * headphones, another tab's audio) and typed-in tags have none.
 */
export const EXPECTATIONS: Readonly<Record<string, Expectation>> = {
  click: { verdicts: ["user-input"], events: BOTH },
  "space / k": { verdicts: ["user-input"], events: BOTH },
  "media key": { verdicts: ["media-session"], events: BOTH },
  "os media panel": { verdicts: ["media-session"], events: BOTH },
  "headset button": { verdicts: ["media-session"], events: BOTH },
  "console pause": { verdicts: ["console"], events: ["pause"] },
  prompt: { verdicts: ["page-script"], events: ["pause"] },
  "ad / video end": { verdicts: ["page-script", "native"], events: BOTH },
};

/** The expectation for `tag`'s `type` events, if there is one. */
export function expectationFor(tag: string, type: "play" | "pause"): Expectation | null {
  const expectation = EXPECTATIONS[tag];
  return expectation?.events.includes(type) ? expectation : null;
}
