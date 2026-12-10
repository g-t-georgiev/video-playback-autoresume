import { MediaIntentTracker } from "@vpa/media-intent";
import { createPlayerDom, showConfirmDialog } from "@vpa/youtube/testing";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { installProbe, type MediaProbe } from "../probe";
import { isProbeUi, PANEL_STATE_KEY, ProbePanel, SCENARIO_PRESETS } from "./panel";

describe("ProbePanel", () => {
  let tracker: MediaIntentTracker;
  let probe: MediaProbe;
  let panel: ProbePanel;

  const $ = <E extends Element = HTMLElement>(selector: string) =>
    panel.host.shadowRoot!.querySelector<E>(selector)!;
  const $$ = (selector: string) => [...panel.host.shadowRoot!.querySelectorAll(selector)];
  const button = (label: string) =>
    $$("button").find((b) => b.textContent === label) as HTMLButtonElement;
  const now = (name: string) => $(`[data-now="${name}"]`).textContent;

  beforeAll(() => {
    tracker = new MediaIntentTracker({ ignoreInput: isProbeUi }).install();
    probe = installProbe(tracker);
  });

  afterAll(() => {
    tracker.uninstall();
    delete window.mediaProbe;
  });

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "info").mockImplementation(() => {});
    localStorage.removeItem(PANEL_STATE_KEY);
    probe.clear();
    probe.mark();
    panel = new ProbePanel(probe);
    document.body.append(panel.host);
  });

  afterEach(() => {
    panel.destroy();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("starts collapsed to a launcher with the event count", () => {
    expect($(".panel").hidden).toBe(true);
    expect($(".launcher").hidden).toBe(false);
    expect($(".launcher .count").textContent).toBe(String(probe.snapshot().total));
  });

  it("opens, collapses with Escape, and remembers it", () => {
    $<HTMLButtonElement>(".launcher").click();
    expect(panel.isOpen).toBe(true);
    expect($(".panel").hidden).toBe(false);
    expect(new ProbePanel(probe).isOpen).toBe(true);

    $("input").dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true }),
    );
    expect(panel.isOpen).toBe(false);
  });

  it("starts a recording from the field or a preset, and stops it", () => {
    panel.open();

    $<HTMLInputElement>("input").value = "my test";
    $<HTMLFormElement>("form").requestSubmit();
    expect(probe.snapshot()).toMatchObject({ recording: true, tags: ["my test"] });

    button(SCENARIO_PRESETS[2]).click();
    expect(probe.snapshot().tags).toEqual(["media key"]);
    expect(button("media key").getAttribute("aria-pressed")).toBe("true");

    button("Clear").click();
    expect(probe.isRecording()).toBe(false);
  });

  it("shows what's going on now, and updates as events come in", async () => {
    panel.open();
    probe.mark("now");
    const { video } = createPlayerDom();
    panel.render();
    expect(now("video")).toBe("playing");
    expect(now("prompt")).toBe("none");

    showConfirmDialog();
    video.pause();
    await vi.advanceTimersByTimeAsync(300);

    expect(now("video")).toBe("paused");
    expect(now("prompt")).toBe("open");
    expect(now("page")).toMatch(/^visible, /);
    expect($(".table").textContent).toContain("pause");
  });

  it("switches between the latest events and the summary", () => {
    panel.open();
    probe.mark("summary test");
    createPlayerDom().video.pause();
    panel.render();

    button("Summary").click();

    expect(button("Summary").getAttribute("aria-selected")).toBe("true");
    const row = $$(".table tbody tr").find((tr) => tr.textContent?.includes("summary test"));
    expect(row?.textContent).toContain("pause");
  });

  it("keeps typing in it away from the page's shortcuts and the tracker", () => {
    panel.open();
    const pageKeys = vi.fn();
    document.addEventListener("keydown", pageKeys);
    const input = $<HTMLInputElement>("input");
    const key = new KeyboardEvent("keydown", {
      key: "k",
      code: "KeyK",
      bubbles: true,
      composed: true,
    });
    Object.defineProperty(key, "isTrusted", { value: true });

    input.dispatchEvent(key);

    expect(pageKeys).not.toHaveBeenCalled();
    expect(probe.events().some((event) => event.kind === "input")).toBe(false);
    document.removeEventListener("keydown", pageKeys);
  });

  it("exports and, once confirmed, clears the recordings", () => {
    panel.open();
    const download = vi.spyOn(probe, "download").mockImplementation(() => {});
    button("Export JSON").click();
    expect(download).toHaveBeenCalled();

    probe.mark("export");
    createPlayerDom().video.pause();
    vi.stubGlobal("confirm", vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true));
    button("Clear all").click();
    expect(probe.events().length).toBeGreaterThan(0);
    button("Clear all").click();
    expect(probe.events()).toEqual([]);
  });

  it("warns when the probe started too late to see the handlers", () => {
    vi.spyOn(probe, "snapshot").mockReturnValue({ ...probe.snapshot(), lateInstall: true });
    panel.open();

    expect($(".status").hidden).toBe(false);
    expect($(".status").textContent).toContain("reload");
  });
});
