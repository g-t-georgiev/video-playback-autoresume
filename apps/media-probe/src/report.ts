import { isMediaEvent, type ProbeEvent } from "./events";

export type Row = Record<string, string | number | boolean | null>;

/** One row per play/pause event: what happened, the verdict and its evidence. */
export function reportRows(events: readonly ProbeEvent[]): Row[] {
  return events.filter(isMediaEvent).map((e) => ({
    at: e.at.slice(11, 23),
    scenario: e.scenario,
    event: e.type,
    media: e.media,
    verdict: e.verdict,
    activation: e.activation?.active ?? null,
    "session ms": e.evidence.mediaSessionAgoMs,
    "input ms": e.evidence.inputAgoMs,
    call: e.evidence.callOrigin,
    prompt: e.prompt,
    page: `${e.visibility}${e.focused ? "" : ", unfocused"}`,
  }));
}

/**
 * Per scenario and event type: how many there were, the verdicts they got, and
 * how often `userActivation` was active, to compare it with the verdicts.
 */
export function summaryRows(events: readonly ProbeEvent[]): Row[] {
  const rows = new Map<string, Row & { total: number; "activation active": number }>();

  for (const e of events.filter(isMediaEvent)) {
    const key = `${e.scenario ?? "(none)"} / ${e.type}`;
    let row = rows.get(key);
    if (!row) {
      row = { scenario: e.scenario ?? "(none)", event: e.type, total: 0, "activation active": 0 };
      rows.set(key, row);
    }
    row.total++;
    row[e.verdict] = Number(row[e.verdict] ?? 0) + 1;
    if (e.activation?.active) row["activation active"]++;
  }

  return [...rows.values()];
}
