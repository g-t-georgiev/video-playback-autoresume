import type { Snapshot } from "../probe";
import { injectionResult } from "./injection";
import { renderTable } from "./table";
import { AutoStopSelect } from "../auto-stop";
import { TagChips } from "../tag-chips";

/** The few extension APIs the popup needs (`browser` in Firefox and Safari, `chrome` in Chromium). */
interface ExtensionApi {
  tabs: {
    query(query: { active: true; currentWindow: true }): Promise<{ id?: number; url?: string }[]>;
  };
  scripting: {
    executeScript<A extends unknown[], R>(injection: {
      target: { tabId: number };
      world: "MAIN";
      func: (...args: A) => R;
      args?: A;
    }): Promise<unknown[]>;
  };
}

const scope = globalThis as { browser?: ExtensionApi; chrome?: ExtensionApi };
const api = (scope.browser ?? scope.chrome)!;

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E;
const status = $("status");

function showStatus(message: string | null): void {
  status.hidden = message === null;
  status.textContent = message ?? "";
}

/**
 * Runs `func` in the active tab's page world, where the probe lives. It's
 * serialized and sent over, so it can only use its arguments and the page.
 */
async function inPage<A extends unknown[], R>(
  func: (...args: A) => R,
  ...args: A
): Promise<R | undefined> {
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined) return undefined;

  const [injection] = await api.scripting.executeScript({
    target: { tabId: tab.id },
    world: "MAIN",
    func,
    args,
  });
  return injectionResult<R>(injection);
}

/** The page's last snapshot, for the buttons. */
let current: Snapshot | null = null;

function setTags(tags: string[]): void {
  void inPage((tags: string[]) => window.mediaProbe?.setTags(tags), tags).then(refresh);
}

const chips = new TagChips(setTags);
$("chips").replaceWith(chips.element);

const autoStop = new AutoStopSelect((minutes) => {
  void inPage((minutes: number | null) => window.mediaProbe?.setAutoStop(minutes), minutes).then(
    refresh,
  );
});
$("auto-stop").replaceWith(autoStop.element);

async function refresh(): Promise<void> {
  let snapshot: Snapshot | null | undefined;
  try {
    snapshot = await inPage(() => window.mediaProbe?.snapshot() ?? null);
  } catch {
    snapshot = undefined;
  }

  if (!snapshot) {
    current = null;
    showStatus(
      snapshot === null
        ? "The probe isn't running in this tab. Reload the page."
        : "Open a YouTube tab to see its recordings.",
    );
    $("summary").replaceChildren();
    $("recent").replaceChildren();
    $("total").textContent = "";
    $<HTMLButtonElement>("record").disabled = true;
    return;
  }

  showStatus(
    snapshot.lateInstall
      ? "The probe started late here: reload the tab so it sees YouTube's media-key handlers."
      : null,
  );
  $("total").textContent = `${snapshot.total} events`;
  current = snapshot;
  const recordingState = $("recording-state");
  recordingState.textContent = snapshot.recording
    ? `Recording #${snapshot.recordingId}`
    : "Not recording";
  recordingState.dataset.recording = String(snapshot.recording);
  const record = $<HTMLButtonElement>("record");
  record.textContent = snapshot.recording ? "Stop" : "Start";
  record.disabled = !snapshot.recording && snapshot.tags.length === 0;
  record.title = record.disabled ? "Select at least one tag to start" : "";
  chips.update(snapshot);
  autoStop.update(snapshot.autoStopMinutes);
  $("summary").replaceChildren(renderTable(snapshot.summary));
  $("recent").replaceChildren(renderTable(snapshot.recent));
}

$("record").addEventListener("click", () => {
  if (!current) return;
  void inPage((tags: string[]) => {
    const probe = window.mediaProbe;
    if (probe?.isRecording()) probe.stop();
    else probe?.start(tags);
  }, current.tags).then(refresh);
});

$("tag-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $<HTMLInputElement>("new-tag");
  if (!current || !input.value.trim()) return;
  setTags([...current.tags, input.value]);
  input.value = "";
});

$("refresh").addEventListener("click", () => void refresh());

$("export").addEventListener("click", async () => {
  const json = await inPage(() => window.mediaProbe?.exportJson() ?? null);
  if (!json) return;

  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  link.download = `media-probe-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  link.click();
});

$("clear").addEventListener("click", async () => {
  if (!confirm("Delete every recorded event for this site?")) return;
  await inPage(() => window.mediaProbe?.clear());
  await refresh();
});

void refresh();
