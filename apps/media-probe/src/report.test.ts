import { describe, expect, it } from "vite-plus/test";
import { upgradeEvent, type MediaEvent, type ProbeEvent } from "./events";
import { reportGroups, reportRows, summaryRows } from "./report";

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
        "activation active": 2,
        "user-input": 2,
        "page-script": 1,
      },
      { tag: "media key", event: "pause", total: 1, "activation active": 1, "user-input": 1 },
      { tag: "click", event: "play", total: 1, "activation active": 1, "user-input": 1 },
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
