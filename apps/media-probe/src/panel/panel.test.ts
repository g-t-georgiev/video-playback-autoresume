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
import { LOCKED_TITLE } from "../tag-chips";
import { isProbeUi, MULTI_TAG_NOTE, PANEL_STATE_KEY, ProbePanel } from "./panel";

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
    probe.stop();
    probe.clear();
    probe.setTags([]);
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

  const chip = (tag: string) => $<HTMLButtonElement>(`.chips [data-tag="${tag}"]`);
  const pressed = (tag: string) => chip(tag).getAttribute("aria-pressed") === "true";
  const locked = (tag: string) => chip(tag).getAttribute("aria-disabled") === "true";

  it("starts a recording only with a tag selected", () => {
    panel.open();
    expect(button("Start").disabled).toBe(true);

    chip("media key").click();
    expect(pressed("media key")).toBe(true);
    expect(button("Start").disabled).toBe(false);

    button("Start").click();
    expect(probe.snapshot()).toMatchObject({ recording: true, tags: ["media key"] });
    expect($(".recording-state").textContent).toMatch(/^Recording #\d+$/);
    expect($(".launcher .dot").dataset.recording).toBe("true");

    button("Stop").click();
    expect(probe.isRecording()).toBe(false);
    expect($(".recording-state").textContent).toBe("Not recording");
  });

  it("locks the tags a recording started with, and toggles the others", () => {
    panel.open();
    chip("media key").click();
    button("Start").click();

    expect(locked("media key")).toBe(true);
    expect(chip("media key").title).toBe(LOCKED_TITLE);
    chip("media key").click();
    expect(probe.snapshot().tags).toEqual(["media key"]);

    chip("click").click();
    expect(probe.snapshot().tags).toEqual(["media key", "click"]);
    expect(locked("click")).toBe(false);
    chip("click").click();
    expect(probe.snapshot().tags).toEqual(["media key"]);

    button("Stop").click();
    expect(locked("media key")).toBe(false);
    expect(pressed("media key")).toBe(true);
  });

  it("sets the automatic stop", () => {
    panel.open();
    const select = $<HTMLSelectElement>("select");

    select.value = "15";
    select.dispatchEvent(new Event("change"));

    expect(probe.snapshot().autoStopMinutes).toBe(15);
    probe.setAutoStop(null);
    panel.render();
    expect(select.value).toBe("");
  });

  it("adds a typed tag as a selected chip", () => {
    panel.open();

    $<HTMLInputElement>("input").value = " My Test ";
    $<HTMLFormElement>("form").requestSubmit();

    expect(pressed("my test")).toBe(true);
    expect(probe.snapshot()).toMatchObject({ recording: false, tags: ["my test"] });
    expect($<HTMLInputElement>("input").value).toBe("");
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
    expect($(".note").hidden).toBe(false);
    expect($(".note").textContent).toBe(MULTI_TAG_NOTE);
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
    button("Delete all").click();
    expect(probe.events().length).toBeGreaterThan(0);
    button("Delete all").click();
    expect(probe.events()).toEqual([]);
  });

  it("warns when the probe started too late to see the handlers", () => {
    vi.spyOn(probe, "snapshot").mockReturnValue({ ...probe.snapshot(), lateInstall: true });
    panel.open();

    expect($(".status").hidden).toBe(false);
    expect($(".status").textContent).toContain("reload");
  });
});
