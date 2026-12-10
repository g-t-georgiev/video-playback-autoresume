import { isMediaEvent, type MediaEvent, type ProbeEvent } from "./events";
import { expectationFor, UNTAGGED } from "./tags";

export type Row = Record<string, string | number | boolean | null>;

/** A tag and its play/pause rows. */
export interface ReportGroup {
  tag: string;
  rows: Row[];
}

/** The groups an event counts in: each of its tags, or `(untagged)`. */
const groupsOf = (event: ProbeEvent): string[] => (event.tags.length ? event.tags : [UNTAGGED]);

function reportRow(e: MediaEvent): Row {
  return {
    at: e.at.slice(11, 23),
    tags: e.tags.join(", "),
    recording: e.recording,
    event: e.type,
    media: e.media,
    verdict: e.verdict,
    activation: e.activation?.active ?? null,
    "session ms": e.evidence.mediaSessionAgoMs,
    "input ms": e.evidence.inputAgoMs,
    call: e.evidence.callOrigin,
    prompt: e.prompt,
    page: `${e.visibility}${e.focused ? "" : ", unfocused"}`,
  };
}

/** One row per play/pause event: what happened, the verdict and its evidence. */
export function reportRows(events: readonly ProbeEvent[]): Row[] {
  return events.filter(isMediaEvent).map(reportRow);
}

/**
 * The play/pause rows per tag, in the order the tags first appear. An event
 * with several tags is in each of their groups.
 */
export function reportGroups(events: readonly ProbeEvent[]): ReportGroup[] {
  const groups = new Map<string, Row[]>();
  for (const e of events.filter(isMediaEvent)) {
    const row = reportRow(e);
    for (const tag of groupsOf(e)) {
      let rows = groups.get(tag);
      if (!rows) groups.set(tag, (rows = []));
      const expected = expectationFor(tag, e.type);
      rows.push(
        expected
          ? { ...row, "as expected": expected.verdicts.includes(e.verdict) ? "yes" : "no" }
          : row,
      );
    }
  }
  return [...groups].map(([tag, rows]) => ({ tag, rows }));
}

/**
 * Per tag and event type: how many there were, the verdicts they got, and how
 * often `userActivation` was active, to compare it with the verdicts. An event
 * with several tags counts once in each, so the totals can add up to more
 * than the number of events. Tags with an expected verdict (see `EXPECTATIONS`)
 * also get it, and how many events got it.
 */
export function summaryRows(events: readonly ProbeEvent[]): Row[] {
  type SummaryRow = Row & { total: number; "activation active": number; "as expected"?: number };
  const rows = new Map<string, SummaryRow>();

  for (const e of events.filter(isMediaEvent)) {
    for (const tag of groupsOf(e)) {
      const key = `${tag} / ${e.type}`;
      let row = rows.get(key);
      if (!row) {
        const expected = expectationFor(tag, e.type);
        row = expected
          ? {
              tag,
              event: e.type,
              total: 0,
              expected: expected.verdicts.join(" / "),
              "as expected": 0,
              "activation active": 0,
            }
          : { tag, event: e.type, total: 0, "activation active": 0 };
        rows.set(key, row);
      }
      row.total++;
      if (
        row["as expected"] !== undefined &&
        expectationFor(tag, e.type)?.verdicts.includes(e.verdict)
      ) {
        row["as expected"]++;
      }
      row[e.verdict] = Number(row[e.verdict] ?? 0) + 1;
      if (e.activation?.active) row["activation active"]++;
    }
  }

  return [...rows.values()];
}
