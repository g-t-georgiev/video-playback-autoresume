import { describe, expect, it } from "vite-plus/test";
import { upgradeEvent, type MediaEvent, type ProbeEvent } from "./events";
import { reportGroups, reportRows, summaryRows } from "./report";
import { expectationFor } from "./tags";

const context = {
  session: "s",
  at: "2026-12-08T10:00:00.000Z",
  t: 0,
  recording: 1,
  visibility: "visible",
  focused: true,
} as const;

const media = (
  type: "play" | "pause",
  tags: string[],
  verdict: MediaEvent["verdict"],
  active = false,
): MediaEvent => ({
  ...context,
  tags,
  activation: { active, hasBeenActive: true },
  kind: "media",
  type,
  media: 1,
  player: true,
  prompt: false,
  activeElement: "-",
  playbackState: null,
  verdict,
  userIntent: verdict === "user-input",
  evidence: { mediaSessionAgoMs: null, inputAgoMs: 40, callOrigin: "page-script" },
  lastAction: null,
  lastInput: "pointerdown",
});

const events: ProbeEvent[] = [
  { ...context, tags: ["click"], activation: null, kind: "tags" },
  media("pause", ["click"], "user-input", true),
  media("pause", ["click", "media key"], "user-input", true),
  media("pause", ["click"], "page-script"),
  media("play", ["click"], "user-input", true),
  media("pause", [], "native"),
];

describe("summaryRows", () => {
  it("counts verdicts and active user activation per tag and event, once in each tag", () => {
    expect(summaryRows(events)).toEqual([
      {
        tag: "click",
        event: "pause",
        total: 3,
        expected: "user-input",
        "as expected": 2,
        "activation active": 2,
        "user-input": 2,
        "page-script": 1,
      },
      {
        tag: "media key",
        event: "pause",
        total: 1,
        expected: "media-session",
        "as expected": 0,
        "activation active": 1,
        "user-input": 1,
      },
      {
        tag: "click",
        event: "play",
        total: 1,
        expected: "user-input",
        "as expected": 1,
        "activation active": 1,
        "user-input": 1,
      },
      { tag: "(untagged)", event: "pause", total: 1, "activation active": 0, native: 1 },
    ]);
  });
});

describe("reportRows", () => {
  it("lists only play/pause events with their evidence", () => {
    const rows = reportRows(events);

    expect(rows).toHaveLength(5);
    expect(rows[1]).toEqual({
      at: "10:00:00.000",
      tags: "click, media key",
      recording: 1,
      event: "pause",
      media: 1,
      verdict: "user-input",
      activation: true,
      "session ms": null,
      "input ms": 40,
      call: "page-script",
      prompt: false,
      page: "visible",
    });
  });
});

describe("reportGroups", () => {
  it("puts each play/pause in the group of each of its tags", () => {
    const groups = reportGroups(events);

    expect(groups.map(({ tag, rows }) => [tag, rows.length])).toEqual([
      ["click", 4],
      ["media key", 1],
      ["(untagged)", 1],
    ]);
    expect(groups[1]?.rows[0]).toMatchObject({ tags: "click, media key" });
  });

  it("judges each group's rows by that tag's expected verdict", () => {
    const [click, mediaKey, untagged] = reportGroups(events);

    // The same event: as expected for `click`, not for `media key`.
    expect(click?.rows[1]).toMatchObject({ verdict: "user-input", "as expected": "yes" });
    expect(mediaKey?.rows[0]).toMatchObject({ verdict: "user-input", "as expected": "no" });
    expect(click?.rows[2]).toMatchObject({ verdict: "page-script", "as expected": "no" });
    expect(untagged?.rows[0]).not.toHaveProperty("as expected");
  });
});

describe("upgradeEvent", () => {
  it("turns an old scenario into the only tag, in recording 0", () => {
    const old = {
      ...context,
      recording: undefined,
      scenario: "media key",
    } as unknown as ProbeEvent;
    const unlabeled = { ...context, recording: undefined, scenario: null } as unknown as ProbeEvent;

    expect(upgradeEvent(old)).toMatchObject({ tags: ["media key"], recording: 0 });
    expect(old).not.toHaveProperty("scenario");
    expect(upgradeEvent(unlabeled)).toMatchObject({ tags: [], recording: 0 });
  });
});

describe("expectationFor", () => {
  it("knows the README's expected verdicts for presets, per event type", () => {
    expect(expectationFor("media key", "play")?.verdicts).toEqual(["media-session"]);
    expect(expectationFor("prompt", "pause")?.verdicts).toEqual(["page-script"]);
    // The prompt pauses; a play after it is something else.
    expect(expectationFor("prompt", "play")).toBeNull();
    expect(expectationFor("unplug headphones", "pause")).toBeNull();
    expect(expectationFor("my own test", "pause")).toBeNull();
  });
});
