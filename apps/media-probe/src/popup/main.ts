import type { Snapshot } from "../probe";
import { injectionResult } from "./injection";
import { renderTable } from "./table";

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

async function refresh(): Promise<void> {
  let snapshot: Snapshot | null | undefined;
  try {
    snapshot = await inPage(() => window.mediaProbe?.snapshot() ?? null);
  } catch {
    snapshot = undefined;
  }

  if (!snapshot) {
    showStatus(
      snapshot === null
        ? "The probe isn't running in this tab. Reload the page."
        : "Open a YouTube tab to see its recordings.",
    );
    $("summary").replaceChildren();
    $("recent").replaceChildren();
    $("total").textContent = "";
    return;
  }

  showStatus(
    snapshot.lateInstall
      ? "The probe started late here: reload the tab so it sees YouTube's media-key handlers."
      : null,
  );
  $("total").textContent = `${snapshot.total} events`;
  $<HTMLInputElement>("scenario").value = snapshot.tags.join(", ");
  $("summary").replaceChildren(renderTable(snapshot.summary));
  $("recent").replaceChildren(renderTable(snapshot.recent));
}

$("scenario-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const label = $<HTMLInputElement>("scenario").value;
  void inPage((value: string) => window.mediaProbe?.mark(value), label).then(refresh);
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
