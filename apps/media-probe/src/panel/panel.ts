import { isPlayerVideo, isPromptOpen, Selectors } from "@vpa/youtube";
import { renderTable } from "../popup/table";
import type { MediaProbe } from "../probe";
import { AutoStopSelect } from "../auto-stop";
import { TagChips } from "../tag-chips";
import { PANEL_CSS } from "./styles";

/** Marks the panel's host, so the tracker can leave out input on it (see `isProbeUi`). */
const UI_ATTRIBUTE = "data-media-probe-ui";
export const PANEL_STATE_KEY = "media-probe:panel";
/** At most this often the panel redraws while events pour in, in ms. */
const RENDER_THROTTLE_MS = 250;
export const MULTI_TAG_NOTE = "An event with several tags counts once in each of them.";

type Tab = "latest" | "summary";

interface PanelState {
  open: boolean;
  tab: Tab;
}

/** Whether `event` happened on the probe's own UI: clicks and typing there aren't the user's playback. */
export function isProbeUi(event: Event): boolean {
  return event
    .composedPath()
    .some((node) => node instanceof Element && node.hasAttribute(UI_ATTRIBUTE));
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> & { dataset?: Record<string, string> } = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const { dataset, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (dataset) Object.assign(node.dataset, dataset);
  node.append(...children);
  return node;
}

/**
 * The probe's in-page panel: what the console API does, with buttons. It sits
 * in a corner of the page (any build: extension, userscript, Brave scriptlet),
 * collapsed to a small launcher until opened, and redraws as events come in.
 */
export class ProbePanel {
  readonly host = element("div", { id: "media-probe-panel" });
  readonly #root = this.host.attachShadow({ mode: "open" });
  readonly #state: PanelState;
  #renderTimer: ReturnType<typeof setTimeout> | undefined;
  readonly #unsubscribe: () => void;

  readonly #launcherDot = element("span", { className: "dot" });
  readonly #launcher = element(
    "button",
    { className: "launcher", type: "button", title: "Open the media probe" },
    this.#launcherDot,
    "Media probe",
  );
  readonly #launcherCount = element("span", { className: "count" });
  readonly #panel = element("section", { className: "panel" });
  readonly #count = element("span", { className: "count" });
  readonly #status = element("p", { className: "status" });
  readonly #now = element("dl", { className: "now" });
  readonly #recordingState = element("span", { className: "recording-state" });
  readonly #record = element("button", { type: "button", className: "record" });
  readonly #newTag = element("input", {
    name: "tag",
    placeholder: "Add a tag, e.g. my test",
    autocomplete: "off",
  });
  readonly #chips = new TagChips((tags) => {
    this.probe.setTags(tags);
    this.render();
  });
  readonly #autoStop = new AutoStopSelect((minutes) => {
    this.probe.setAutoStop(minutes);
    this.render();
  });
  readonly #tabs = new Map<Tab, HTMLButtonElement>();
  readonly #table = element("div", { className: "table" });
  readonly #note = element("p", { className: "note" }, MULTI_TAG_NOTE);

  constructor(
    private readonly probe: MediaProbe,
    private readonly storage: Storage = localStorage,
  ) {
    this.host.setAttribute(UI_ATTRIBUTE, "");
    this.#panel.setAttribute("aria-label", "Media probe");
    this.#status.setAttribute("role", "status");
    this.#table.setAttribute("role", "tabpanel");
    this.#state = this.#loadState();
    this.#build();
    this.#unsubscribe = probe.subscribe(() => this.#scheduleRender());
    this.render();
  }

  get isOpen(): boolean {
    return this.#state.open;
  }

  open(): void {
    this.#setState({ open: true });
  }

  close(): void {
    this.#setState({ open: false });
  }

  destroy(): void {
    clearTimeout(this.#renderTimer);
    this.#unsubscribe();
    this.host.remove();
  }

  /** Redraws from the probe's current state: only the launcher while collapsed. */
  render(): void {
    clearTimeout(this.#renderTimer);
    this.#renderTimer = undefined;

    const { open, tab } = this.#state;
    this.#launcher.hidden = open;
    this.#panel.hidden = !open;

    const recording = this.probe.isRecording();
    const total = this.probe.total();
    this.#launcherCount.textContent = String(total);
    this.#launcherDot.dataset.recording = String(recording);
    this.#launcher.title = recording
      ? "Open the media probe (recording)"
      : "Open the media probe (not recording)";
    this.#count.textContent = `${total} events`;
    if (!open) return;

    const snapshot = this.probe.snapshot();
    const warnings = [
      !snapshot.mediaSession && "This browser has no Media Session API: media keys can't be seen.",
      snapshot.lateInstall &&
        "The probe started late: reload the page so it sees YouTube's media-key handlers.",
    ].filter((warning): warning is string => typeof warning === "string");
    this.#status.hidden = warnings.length === 0;
    this.#status.textContent = warnings.join(" ");

    const video = [...document.querySelectorAll("video")].find(isPlayerVideo);
    const prompt = [...document.querySelectorAll(Selectors.ConfirmButton)].some(isPromptOpen);
    const rows: [string, string][] = [
      ["Page", `${document.visibilityState}, ${document.hasFocus() ? "focused" : "unfocused"}`],
      ["Video", video ? (video.paused ? "paused" : "playing") : "none"],
      ["Prompt", prompt ? "open" : "none"],
      ["Media keys", snapshot.handlers.length ? snapshot.handlers.join(", ") : "no handlers yet"],
    ];
    this.#now.replaceChildren(
      ...rows.flatMap(([term, value]) => [
        element("dt", {}, term),
        element("dd", { dataset: { now: term.toLowerCase().replace(" ", "-") } }, value),
      ]),
    );

    this.#recordingState.textContent = recording
      ? `Recording #${snapshot.recordingId}`
      : "Not recording";
    this.#recordingState.dataset.recording = String(recording);
    this.#record.textContent = recording ? "Stop" : "Start";
    this.#record.disabled = !recording && snapshot.tags.length === 0;
    this.#record.title = this.#record.disabled ? "Select at least one tag to start" : "";
    this.#chips.update(snapshot);
    this.#autoStop.update(snapshot.autoStopMinutes);

    for (const [name, button] of this.#tabs)
      button.setAttribute("aria-selected", String(name === tab));
    this.#table.replaceChildren(
      tab === "latest"
        ? renderTable(snapshot.recent, "No play or pause yet.")
        : renderTable(snapshot.summary),
    );
    this.#note.hidden = tab !== "summary";
  }

  #build(): void {
    const style = element("style", {}, PANEL_CSS);

    this.#launcher.append(this.#launcherCount);
    this.#launcher.addEventListener("click", () => this.open());

    const collapse = element(
      "button",
      { className: "icon", type: "button", title: "Collapse (Esc)" },
      "–",
    );
    collapse.addEventListener("click", () => this.close());
    const header = element("header", {}, element("h1", {}, "Media probe"), this.#count, collapse);

    this.#record.addEventListener("click", () => {
      if (this.probe.isRecording()) this.probe.stop();
      else this.probe.start(this.probe.snapshot(0).tags);
      this.render();
    });

    const form = element(
      "form",
      {},
      this.#newTag,
      element("button", { type: "submit", title: "Add the tag, selected" }, "Add"),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      if (!this.#newTag.value.trim()) return;
      this.probe.setTags([...this.probe.snapshot(0).tags, this.#newTag.value]);
      this.#newTag.value = "";
      this.render();
    });

    const tablist = element("div");
    tablist.setAttribute("role", "tablist");
    for (const [name, label] of [
      ["latest", "Latest play/pause"],
      ["summary", "Summary"],
    ] as const) {
      const tab = element("button", { type: "button" }, label);
      tab.setAttribute("role", "tab");
      tab.addEventListener("click", () => this.#setState({ tab: name }));
      this.#tabs.set(name, tab);
      tablist.append(tab);
    }

    const exportButton = element("button", { type: "button" }, "Export JSON");
    exportButton.addEventListener("click", () => this.probe.download());
    const deleteButton = element("button", { type: "button", className: "danger" }, "Delete all");
    deleteButton.addEventListener("click", () => {
      if (confirm("Delete every recorded event for this site?")) this.probe.clear();
    });

    const recordingRow = element(
      "div",
      { className: "recording" },
      this.#recordingState,
      this.#autoStop.element,
      this.#record,
    );

    this.#panel.append(
      header,
      element(
        "div",
        { className: "body" },
        this.#status,
        element("section", {}, element("h2", {}, "Now"), this.#now),
        element(
          "section",
          {},
          element("h2", {}, "Recording"),
          recordingRow,
          this.#chips.element,
          form,
        ),
        element("section", {}, tablist, this.#table, this.#note),
      ),
      element("footer", {}, exportButton, deleteButton),
    );

    // Typing here isn't for YouTube: keep its shortcuts (k, space, arrows) out of it.
    for (const type of ["keydown", "keyup", "keypress"]) {
      this.#root.addEventListener(type, (event) => event.stopPropagation());
    }
    this.#root.addEventListener("keydown", (event) => {
      if ((event as KeyboardEvent).key === "Escape") this.close();
    });

    this.#root.append(style, this.#launcher, this.#panel);
  }

  #scheduleRender(): void {
    this.#renderTimer ??= setTimeout(() => this.render(), RENDER_THROTTLE_MS);
  }

  #loadState(): PanelState {
    const fallback: PanelState = { open: false, tab: "latest" };
    try {
      return { ...fallback, ...JSON.parse(this.storage.getItem(PANEL_STATE_KEY) ?? "{}") };
    } catch {
      return fallback;
    }
  }

  #setState(patch: Partial<PanelState>): void {
    Object.assign(this.#state, patch);
    try {
      this.storage.setItem(PANEL_STATE_KEY, JSON.stringify(this.#state));
    } catch {
      // Storage full or blocked: the panel still works, it just won't remember.
    }
    this.render();
  }
}

/** Adds the panel to the page once `<body>` exists. */
export function mountPanel(probe: MediaProbe): ProbePanel {
  const panel = new ProbePanel(probe);
  const attach = () => document.body.append(panel.host);
  if (document.body) attach();
  else document.addEventListener("DOMContentLoaded", attach, { once: true });
  return panel;
}
