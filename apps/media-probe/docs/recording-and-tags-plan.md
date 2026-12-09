# Plan: start/stop recording and multi-tag labels

Status: proposed. Not implemented yet.

## Why

Today the probe records everything, from page load until the tab closes. The label for a test is a
single scenario string, and it stays until someone clears it. That causes two problems:

- **Cost.** Every event is stored. About once a second, the whole event list (up to 5000 events,
  stacks included) is turned into JSON and written to `localStorage`, which blocks the page. Every
  event also redraws the panel, which rebuilds the summary and report tables even when the panel is
  closed. And every `play()`/`pause()` call captures and parses a stack trace.
- **Labels don't match tests.** A label covers everything until it's cleared, so clicks after a test
  are counted with it. It's lost on reload, though the events aren't. It holds one value only, and
  it's free text, so "media key" and "Media key" make two groups.

## Decisions

1. **Recording has an off state, and the hooks stay installed when off.** The probe must wrap
   YouTube's Media Session handlers before YouTube registers them, at document-start. So the
   wrappers and listeners are never removed. When off, they return before doing any work, and
   nothing is kept.
2. **Starting a recording needs at least one tag.** The presets become multi-select chips. Start is
   disabled until one or more chips are selected.
3. **Tags can be changed while recording.** A change applies to the events after it and is recorded
   as a marker event. The last tag can't be deselected while recording: Stop ends the recording
   instead, so no event is ever kept without a group.
4. **The summary and report group once per tag.** An event tagged "media key" + "headset button"
   counts in both groups. So the summary's totals can add up to more than the event count, and the
   panel says so under the table. The export keeps each event once, with all its tags.
5. **The probe starts off.** A new install records nothing until Start. The recording state and
   selected tags are saved, so a reload carries on with the same recording.
6. **Stopping keeps earlier recordings.** Only the delete button ("Delete all") removes them.
7. **Stack traces follow the recording state, except for `setActionHandler`.** Stacks for
   `play()`/`pause()` are captured only while recording. `setActionHandler` calls are rare, and
   they show who registered the media-key handlers, so their stacks are always captured and kept
   with the probe's list of current handlers.
8. **Storage is split into chunks.** Events go into `localStorage` chunks of 250. A save rewrites
   only the newest chunk. Reading stays synchronous, which the panel needs at document-start.
   IndexedDB was considered: it's async, and nothing so far needs more than `localStorage` holds.

## Behaviour

### When off

| Part                                                     | Behaviour                                                      |
| -------------------------------------------------------- | -------------------------------------------------------------- |
| Wrappers on `play`, `pause`, `setActionHandler`          | Installed. Call the original straight away.                    |
| Input listeners (`pointerdown`, `keydown`)               | Installed. Update the tracker's last input only.               |
| Tracker's last call, input and Media Session action      | Kept up to date, so verdicts are right as soon as Start is hit. |
| Stack traces of `play()`/`pause()`                       | Not captured.                                                  |
| Stack traces of `setActionHandler`                       | Captured, kept with the probe's list of current handlers.      |
| Document `play`/`pause`/lifecycle/page listeners         | Return before assessing or querying the page.                  |
| `record()`, saving, panel redraws                        | Don't run.                                                     |
| Panel launcher                                           | Shows "off" and the number of stored events.                   |

### When recording

The same as today, except:

- each event carries `tags: string[]` and `recording: number` instead of `scenario`;
- a closed panel updates only its event count.

### Events

- `recording` with `state: "start"` holds the tags, the URL, `lateInstall`, `mediaSession`, and
  the Media Session handlers registered at that moment, with where each was registered from. So a
  recording started long after page load still shows YouTube's handlers.
- `recording` with `state: "stop"`.
- `tags` holds the new tag list, recorded when tags change during a recording.
- The `install` and `scenario` events are no longer recorded.

## Affected code

### `packages/media-intent`

- **[`src/tracker.ts`](../../../packages/media-intent/src/tracker.ts)**
  - Make the call mode switchable while running, e.g. a `calls` setter or `setCalls(mode)`. Only
    `"track"` ↔ `"trace"` once installed: the prototype is patched at install, so `"off"` stays an
    install-time choice.
  - Trace `setActionHandler` registrations whenever `calls !== "off"`, not only when `"trace"`.
- **`src/tracker.test.ts`:** tests for both: switching modes, and registration stacks in `"track"`.

### `apps/media-probe`

- **[`src/events.ts`](../src/events.ts)**
  - Swap `scenario: string | null` for `tags: string[]` and `recording: number` in `Context`.
  - Add the `recording` and `tags` event kinds; remove `scenario` and `install`.
- **[`src/probe.ts`](../src/probe.ts)**
  - Add the recording state and selected tags, saved under `media-probe:recording`.
  - The recording counter goes up with each Start.
  - `record()` returns early when off; the handler list is updated in every state.
  - Document listeners check the state before doing anything else.
  - Switch the tracker between `"trace"` and `"track"` on start/stop.
  - New API: `start(tags)`, `stop()`, `setTags(tags)`, `recording()`. `mark(label)` stays as a
    shortcut: it starts a recording with that one tag, and `mark()` stops it.
  - `Snapshot` gets `recording`, `tags` and `presets`; `scenario` goes.
  - Tags are trimmed and lowercased; duplicates and empty tags are dropped.
- **Storage (new `src/storage.ts`)**
  - Chunked event store: an index key plus `media-probe:events:<n>` chunks of 250.
  - Appending rewrites only the newest chunk. The 5000 cap drops whole old chunks.
  - Over quota: drop the oldest chunks.
  - Old data under `media-probe:events` is converted once: `scenario: "x"` becomes
    `tags: ["x"]`, `scenario: null` becomes `tags: []`, and `recording` is 0 for all of them.
- **[`src/report.ts`](../src/report.ts)**
  - `reportRows`: a `tags` column (joined with `, `) and a `recording` column.
  - New `reportGroups(events)`: one group per tag, plus "(untagged)" for converted old events.
  - `summaryRows`: one row per tag × play/pause. An event counts once in each of its tags.
- **[`src/panel/panel.ts`](../src/panel/panel.ts)**
  - Rename "Scenario" to "Tags". Chips toggle with `aria-pressed`.
  - Pressing Enter in the text field adds a custom chip, already selected. Custom chips are saved
    with the panel state.
  - Start/Stop button: Start is disabled with no tag selected. While recording, the last selected
    chip can't be deselected.
  - Chip changes while recording call `setTags`.
  - The "Latest play/pause" tab gets a tags column; the summary gets the double-count note.
  - When closed, `render()` reads only the event count, not the whole snapshot.
  - Launcher: a red dot while recording, grey when off.
- **[`src/popup/`](../src/popup/)**
  - `popup.html` and `main.ts`: the same chips and Start/Stop, using the presets from the snapshot.
- **Tests:** `probe.test.ts`, `report.test.ts`, `panel.test.ts`, the new `storage.test.ts`, and the
  e2e specs `panel.spec.ts`, `popup.spec.ts` and `probe.spec.ts`, which today assert on
  `snapshot().scenario`.
- **[`README.md`](../README.md):** rewrite "Use" and the console API for Start/Stop and tags.
  "Scenarios to record" stays, and gets a note to tag each test.

## Order of work

One PR into `dev`, one commit per step, with each step's tests passing:

1. `feat(media-intent)`: a call mode that can be switched while running, and registration stacks
   in `"track"`.
2. `refactor(media-probe)`: the chunked event store and converting old data. Behaviour unchanged.
3. `feat(media-probe)`: the recording state, tags on events, the new API, and per-tag reports.
4. `feat(media-probe)`: panel and popup chips, Start/Stop, and lighter rendering when closed.
5. `docs(media-probe)`: the README.

## Checks

- Unit tests:
  - nothing is stored and no stack is captured while off;
  - handlers registered while off show in the `start` event;
  - changing tags mid-recording;
  - a multi-tag event counts once in each tag's group;
  - old data is converted;
  - chunk rotation and the cap.
- E2E:
  - start with presets and with a custom tag;
  - Start disabled with no tags;
  - stop, then confirm a pause adds no event;
  - a reload in the middle of a recording keeps it;
  - the popup's Start/Stop.
- By hand, in Firefox on live YouTube:
  - with the probe off, the page behaves as without it;
  - start a recording long after load, then press a media key: the verdict is `media-session`,
    not `native`.

## Open points

- **Automatic stop** after a set time without activity. Left out for now; easy to add on top of
  `stop()`.
- **Expected verdict per preset**, taken from the README table, to show pass/fail. It needs a way to
  decide which tag sets an expected verdict when several are selected. It's a follow-up.
