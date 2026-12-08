import { describe, expect, it } from "vite-plus/test";
import type { MediaEvent, ProbeEvent } from "./events";
import { reportRows, summaryRows } from "./report";

const context = {
  session: "s",
  at: "2026-12-08T10:00:00.000Z",
  t: 0,
  visibility: "visible",
  focused: true,
} as const;

const media = (
  type: "play" | "pause",
  scenario: string | null,
  verdict: MediaEvent["verdict"],
  active = false,
): MediaEvent => ({
  ...context,
  scenario,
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
  { ...context, scenario: null, activation: null, kind: "scenario" },
  media("pause", "click", "user-input", true),
  media("pause", "click", "user-input", true),
  media("pause", "click", "page-script"),
  media("play", "click", "user-input", true),
  media("pause", null, "native"),
];

describe("summaryRows", () => {
  it("counts verdicts and active user activation per scenario and event", () => {
    expect(summaryRows(events)).toEqual([
      {
        scenario: "click",
        event: "pause",
        total: 3,
        "activation active": 2,
        "user-input": 2,
        "page-script": 1,
      },
      { scenario: "click", event: "play", total: 1, "activation active": 1, "user-input": 1 },
      { scenario: "(none)", event: "pause", total: 1, "activation active": 0, native: 1 },
    ]);
  });
});

describe("reportRows", () => {
  it("lists only play/pause events with their evidence", () => {
    const rows = reportRows(events);

    expect(rows).toHaveLength(5);
    expect(rows[0]).toEqual({
      at: "10:00:00.000",
      scenario: "click",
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
