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
