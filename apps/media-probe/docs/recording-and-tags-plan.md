# Plan: start/stop recording and multi-tag labels

Status: implemented on `feat/media-probe-recording-tags`, follow-ups included. Where the code differs from this plan,
see [Changes during implementation](#changes-during-implementation).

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

These were agreed in the discussion.

1. **Recording has an off state, and the hooks stay installed when off.** The probe must wrap
   YouTube's Media Session handlers before YouTube registers them, at document-start. So the
   wrappers and listeners are never removed. When off, they return before doing any work, and
   nothing is kept.
2. **Starting a recording needs at least one tag.** The presets become multi-select chips. Start is
   disabled until one or more chips are selected.
3. **Tags can be changed while recording.** A change applies to the events after it.
4. **The summary and report group once per tag.** An event tagged "media key" + "headset button"
   counts in both groups. The export keeps each event once, with all its tags.
5. **The tags a recording started with are locked until Stop.** Their chips are grayed out and
   disabled, so they can't be toggled off. Other tags can still be added during the recording.

## Inferred decisions

These weren't discussed. They were chosen while writing the plan, to fill gaps or follow from the
decisions above. Each can be changed in review.

### Recording

1. **The probe starts off.** A new install records nothing until Start. This follows from decision
   2: without a selected tag there's nothing to start with.
2. **The recording state and selected tags survive reloads.** They're saved, so a reload in the
   middle of a test carries on with the same recording. Today the label is lost on reload while
   the events stay.
3. **Tags added during a recording can be toggled off again**; only the starting tags are locked
   (decision 5). Since Start needs at least one tag, every kept event belongs to a group. The probe
   enforces the lock too, so `setTags()` from the console can't drop a starting tag.
4. **Changing tags records a `tags` marker event**, so the export shows where the tag set changed.
5. **Stopping keeps earlier recordings.** Only the delete button ("Delete all") removes them.
6. **Each Start increases a recording number** stored on every event, so repeats of the same tags
   can be told apart.

### Tags

7. **Tags are trimmed and lowercased; duplicates and empty tags are dropped.** So "Media key" and
   "media key" are one tag.
8. **Custom tags are chips.** Pressing Enter in the text field adds a chip that is already
   selected, and custom chips are saved with the panel state for next time.
9. **The summary says that multi-tag events count in each of their tags**, in a note under the
   table, because its totals can add up to more than the event count.
10. **Old events with no tag are grouped as "(untagged)".** That covers stored data from before
    this change whose scenario was empty.
11. **The popup gets the same chips and Start/Stop as the panel**, and reads the presets from the
    page's snapshot, so the list lives in one place.

### Events and API

12. **The `install` and `scenario` events are no longer recorded.** `install` would happen while
    off, so it wouldn't be kept. Its details (URL, late install, Media Session support) move to the
    `recording` start event. `scenario` is replaced by `recording` and `tags`.
13. **The start event lists the Media Session handlers registered at that moment**, with where each
    was registered from, so a recording started long after page load still shows YouTube's
    handlers.
14. **`mark()` stays in the console API** as a shortcut: `mark(label)` starts a recording with that
    one tag, and `mark()` stops it. Existing habits and notes keep working.

### Performance

15. **Stack traces follow the recording state, except for `setActionHandler`.** Stacks for
    `play()`/`pause()` are captured only while recording. `setActionHandler` calls are rare, and
    they show who registered the media-key handlers, so their stacks are always captured and kept
    with the probe's list of current handlers.
16. **The tracker's call mode switches only between `"track"` and `"trace"` once installed.** The
    prototype is patched at install, so `"off"` stays an install-time choice.
17. **Storage is split into chunks of 250 events in `localStorage`.** A save rewrites only the
    newest chunk. Reading stays synchronous, which the panel needs at document-start. IndexedDB was
    considered: it's async, and nothing so far needs more than `localStorage` holds. The chunk size
    is a guess and can be tuned.
18. **Old stored data is converted once**: `scenario: "x"` becomes `tags: ["x"]`, `scenario: null`
    becomes `tags: []`, and `recording` is 0 for all of them. The alternative was deleting it.
19. **A closed panel only updates its event count**, instead of rebuilding the summary and report.

### Panel

20. **"Scenario" is renamed "Tags"** in the panel.
21. **The launcher shows a red dot while recording and a grey one when off.**

## Behaviour

### When off

| Part                                                | Behaviour                                                       |
| --------------------------------------------------- | --------------------------------------------------------------- |
| Wrappers on `play`, `pause`, `setActionHandler`     | Installed. Call the original straight away.                     |
| Input listeners (`pointerdown`, `keydown`)          | Installed. Update the tracker's last input only.                |
| Tracker's last call, input and Media Session action | Kept up to date, so verdicts are right as soon as Start is hit. |
| Stack traces of `play()`/`pause()`                  | Not captured.                                                   |
| Stack traces of `setActionHandler`                  | Captured, kept with the probe's list of current handlers.       |
| Document `play`/`pause`/lifecycle/page listeners    | Return before assessing or querying the page.                   |
| `record()`, saving, panel redraws                   | Don't run.                                                      |
| Panel launcher                                      | Shows "off" and the number of stored events.                    |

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
  - `setTags()` always keeps the tags the recording started with.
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
  - Start/Stop button: Start is disabled with no tag selected. While recording, the chips of the
    starting tags are grayed out and disabled (`aria-disabled`, with a title saying why).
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

## Changes during implementation

- **Custom tags are kept in the probe's recording state**, not the panel's, so the panel and the
  popup offer the same ones (inferred decision 8). They're added with an **Add** button next to the
  field, as well as Enter. There's no way to forget one yet.
- **The selected tags live in the probe too.** Clicking chips while not recording sets the tags
  for the next recording (`setTags` works in both states), and the tags stay selected after Stop,
  so the same test can be recorded again with one click.
- **A page loaded during a recording records a `recording` event with `state: "resume"`**, with
  the same details as `start`, since a new page load has a new session and new handlers.
- **The panel section is called "Recording"**, not "Tags" (inferred decision 20): it holds the
  state, Start/Stop, the chips and the field.
- **Locked chips use `aria-disabled`**, not `disabled`, so they stay focusable and show why on
  hover. Playwright won't click such an element, so the e2e test dispatches the click.
- **Two small API additions:** `isRecording()`, and `total()`, which the collapsed panel reads
  instead of building a snapshot.
- **Unit tests give each probe its own in-memory `Storage`** (`src/memory-storage.ts`): probes from
  earlier tests keep their `document` listeners, and would otherwise write into the next test's
  storage.

## Follow-ups (implemented)

These were open points; they're now part of the branch.

### Automatic stop

- **Opt-in, off by default.** The "Continue watching?" scenario needs a recording left running for
  hours, so stopping on its own by default would lose it.
- **Stops after a chosen time without activity**: 5, 15 or 60 minutes, picked next to Start/Stop
  in the panel and popup, or `start(tags, { autoStopMinutes })` from the console.
- **Activity** is any play/pause, input, Media Session action or `play()`/`pause()` call. Page
  events (focus, visibility) and tag changes don't count.
- **The stop event says why**: `reason: "auto"` (after `idleMinutes`), or `"user"`.
- **The setting is kept** with the recording state, and the timer starts again on a reload during
  a recording.

### Expected verdict per preset

- **Each preset tag has the verdicts the README expects** (e.g. `media key` → `media-session`,
  `ad / video end` → `page-script` or `native`). Presets the README marks `?` (unplug headphones,
  another tab's audio) and custom tags have none.
- **Judged per tag, which settles several tags at once**: grouping is already per tag, so each
  tag's row is judged by its own expectation. An event tagged `click` + `media key` with a
  `media-session` verdict passes for `media key` and fails for `click`.
- **Summary:** `expected` and `as expected` (how many of the row's events got an expected verdict)
  for tags that have an expectation.
- **Report:** each row in a tag's group gets `as expected` (`yes`/`no`), when the tag has one.

## Open points

- **Deselecting the last tag to stop.** Instead of locking the starting tags, toggling off the
  last selected tag could stop the recording, which amounts to the same thing as Stop. The lock
  was chosen for now; worth revisiting after using it.
- **Checks by hand** in Firefox on live YouTube (see [Checks](#checks)).
