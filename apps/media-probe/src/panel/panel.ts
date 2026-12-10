import { isPlayerVideo, isPromptOpen, Selectors } from "@vpa/youtube";
import { renderTable } from "../popup/table";
import type { MediaProbe } from "../probe";
import { PANEL_CSS } from "./styles";

/** Marks the panel's host, so the tracker can leave out input on it (see `isProbeUi`). */
const UI_ATTRIBUTE = "data-media-probe-ui";
export const PANEL_STATE_KEY = "media-probe:panel";
/** At most this often the panel redraws while events pour in, in ms. */
const RENDER_THROTTLE_MS = 250;

/** The scenarios to record (see the README), one click each. */
export const SCENARIO_PRESETS = [
  "click",
  "space / k",
  "media key",
  "os media panel",
  "headset button",
  "unplug headphones",
  "console pause",
  "prompt",
  "ad / video end",
  "other tab audio",
] as const;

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

  readonly #launcher = element(
    "button",
    { className: "launcher", type: "button", title: "Open the media probe" },
    element("span", { className: "dot" }),
    "Media probe",
  );
  readonly #launcherCount = element("span", { className: "count" });
  readonly #panel = element("section", { className: "panel" });
  readonly #count = element("span", { className: "count" });
  readonly #status = element("p", { className: "status" });
  readonly #now = element("dl", { className: "now" });
  readonly #scenario = element("input", {
    name: "scenario",
    placeholder: "What you're about to do, e.g. media key",
    autocomplete: "off",
  });
  readonly #chips = element("div", { className: "chips" });
  readonly #tabs = new Map<Tab, HTMLButtonElement>();
  readonly #table = element("div", { className: "table" });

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

  /** Redraws from the probe's current snapshot. */
  render(): void {
    clearTimeout(this.#renderTimer);
    this.#renderTimer = undefined;

    const { open, tab } = this.#state;
    this.#launcher.hidden = open;
    this.#panel.hidden = !open;

    const snapshot = this.probe.snapshot();
    const total = `${snapshot.total} events`;
    this.#launcherCount.textContent = String(snapshot.total);
    this.#count.textContent = total;
    if (!open) return;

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

    if (this.#root.activeElement !== this.#scenario) {
      this.#scenario.value = snapshot.tags.join(", ");
    }
    for (const chip of this.#chips.querySelectorAll("button")) {
      chip.setAttribute("aria-pressed", String(snapshot.tags.includes(chip.textContent ?? "")));
    }

    for (const [name, button] of this.#tabs)
      button.setAttribute("aria-selected", String(name === tab));
    this.#table.replaceChildren(
      tab === "latest"
        ? renderTable(snapshot.recent, "No play or pause yet.")
        : renderTable(snapshot.summary),
    );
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

    const form = element(
      "form",
      {},
      this.#scenario,
      element("button", { type: "submit" }, "Set"),
      element("button", { type: "button", dataset: { action: "unmark" } }, "Clear"),
    );
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      this.probe.mark(this.#scenario.value);
      this.#scenario.blur();
      this.render();
    });
    form.querySelector('[data-action="unmark"]')!.addEventListener("click", () => {
      this.probe.mark();
      this.#scenario.value = "";
      this.render();
    });

    for (const preset of SCENARIO_PRESETS) {
      const chip = element("button", { type: "button" }, preset);
      chip.addEventListener("click", () => {
        this.probe.mark(preset);
        this.render();
      });
      this.#chips.append(chip);
    }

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
    const clearButton = element("button", { type: "button", className: "danger" }, "Clear all");
    clearButton.addEventListener("click", () => {
      if (confirm("Delete every recorded event for this site?")) this.probe.clear();
    });

    this.#panel.append(
      header,
      element(
        "div",
        { className: "body" },
        this.#status,
        element("section", {}, element("h2", {}, "Now"), this.#now),
        element("section", {}, element("h2", {}, "Scenario"), form, this.#chips),
        element("section", {}, tablist, this.#table),
      ),
      element("footer", {}, exportButton, clearButton),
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

  #setState(change: Partial<PanelState>): void {
    Object.assign(this.#state, change);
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
