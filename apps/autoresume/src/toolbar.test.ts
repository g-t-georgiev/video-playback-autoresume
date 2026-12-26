import { describe, expect, it, vi } from "vite-plus/test";
import { startBackground, type BackgroundApi } from "./background";
import { MemoryStore, type ChangeListener } from "./storage";
import {
  BADGE_COLORS,
  badgeFor,
  ExtensionToolbar,
  isToolbarMessage,
  TOOLBAR_MESSAGE,
} from "./toolbar";

describe("badgeFor", () => {
  it("shows nothing until the first resume", () => {
    expect(badgeFor({ resumes: 0, enabled: true })).toEqual({
      text: "",
      title: "Video Playback Autoresume: on. Click to turn off.",
    });
  });

  it("counts the tab's resumes", () => {
    expect(badgeFor({ resumes: 1, enabled: true })).toEqual({
      text: "1",
      title: "Video Playback Autoresume: on. Resumed playback once in this tab. Click to turn off.",
    });
    expect(badgeFor({ resumes: 12, enabled: true }).title).toContain("12 times");
    expect(badgeFor({ resumes: 1000, enabled: true }).text).toBe("999+");
  });

  it("says when auto-resume is off", () => {
    expect(badgeFor({ resumes: 0, enabled: false })).toEqual({
      text: "off",
      title: "Video Playback Autoresume: off. Click to turn on.",
    });
  });
});

describe("isToolbarMessage", () => {
  it("accepts only well-formed reports", () => {
    expect(isToolbarMessage({ type: TOOLBAR_MESSAGE, resumes: 2, enabled: true })).toBe(true);
    expect(isToolbarMessage({ type: TOOLBAR_MESSAGE, resumes: -1, enabled: true })).toBe(false);
    expect(isToolbarMessage({ type: TOOLBAR_MESSAGE, resumes: 1.5, enabled: true })).toBe(false);
    expect(isToolbarMessage({ type: "other", resumes: 2, enabled: true })).toBe(false);
    expect(isToolbarMessage({ type: TOOLBAR_MESSAGE, resumes: 2 })).toBe(false);
    expect(isToolbarMessage(null)).toBe(false);
  });
});

describe("ExtensionToolbar", () => {
  it("is only there in an extension script", () => {
    const sendMessage = vi.fn();
    expect(ExtensionToolbar.probe({})).toBeNull();
    expect(ExtensionToolbar.probe({ chrome: { runtime: { sendMessage } } })).toBeNull();
    expect(ExtensionToolbar.probe({ chrome: { runtime: { id: "x", sendMessage } } })).not.toBe(
      null,
    );
  });

  it("sends the tab's state to the background script", () => {
    const sendMessage = vi.fn(() => Promise.resolve());
    ExtensionToolbar.probe({ browser: { runtime: { id: "x", sendMessage } } })!.report({
      resumes: 3,
      enabled: true,
    });

    expect(sendMessage).toHaveBeenCalledWith({ type: TOOLBAR_MESSAGE, resumes: 3, enabled: true });
  });

  it("doesn't throw when the background script can't be reached", async () => {
    vi.spyOn(console, "debug").mockImplementation(() => {});
    const failing = new ExtensionToolbar({
      id: "x",
      sendMessage: () => Promise.reject(new Error("Receiving end does not exist.")),
    });
    const throwing = new ExtensionToolbar({
      id: "x",
      sendMessage: () => {
        throw new Error("Extension context invalidated.");
      },
    });

    expect(() => failing.report({ resumes: 1, enabled: true })).not.toThrow();
    expect(() => throwing.report({ resumes: 1, enabled: true })).not.toThrow();
    await Promise.resolve();
  });
});

/** Memory store that tells its subscribers about its own changes, like `storage.onChanged`. */
class ObservedStore extends MemoryStore {
  readonly listeners = new Set<ChangeListener>();

  override subscribe(listener: ChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  override async set(key: string, value: unknown): Promise<void> {
    await super.set(key, value);
    for (const listener of this.listeners) listener(key, value);
  }
}

function fakeBrowser() {
  let onClick = () => {};
  let onMessage: (message: unknown, sender: { tab?: { id?: number } }) => void = () => {};
  /** The badge text, title and colour, per tab ("all" for the default). */
  const badges = new Map<number | "all", { text?: string; title?: string; color?: string }>();
  const update = (tabId: number | undefined, change: object) => {
    const key = tabId ?? "all";
    badges.set(key, { ...badges.get(key), ...change });
  };

  const api: BackgroundApi = {
    action: {
      setBadgeText: ({ tabId, text }) => update(tabId, { text }),
      setTitle: ({ tabId, title }) => update(tabId, { title }),
      setBadgeBackgroundColor: ({ tabId, color }) => update(tabId, { color }),
      onClicked: { addListener: (callback) => (onClick = callback) },
    },
    runtime: { onMessage: { addListener: (callback) => (onMessage = callback) } },
  };

  return {
    api,
    badges,
    click: () => onClick(),
    message: (message: unknown, tabId?: number) => onMessage(message, { tab: { id: tabId } }),
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe("startBackground", () => {
  it("shows each tab's reported count on its own badge", async () => {
    const browser = fakeBrowser();
    startBackground(browser.api, new ObservedStore());
    await settle();

    browser.message({ type: TOOLBAR_MESSAGE, resumes: 2, enabled: true }, 7);
    browser.message({ type: TOOLBAR_MESSAGE, resumes: 5, enabled: true }, 8);
    browser.message({ type: TOOLBAR_MESSAGE, resumes: 9, enabled: true });
    browser.message({ type: "something else" }, 9);

    expect(browser.badges.get(7)).toMatchObject({ text: "2", color: BADGE_COLORS.on });
    expect(browser.badges.get(8)).toMatchObject({ text: "5" });
    expect(browser.badges.has(9)).toBe(false);
    expect(browser.badges.get("all")).toMatchObject({ text: "" });
  });

  it("starts from the saved setting, and the button turns auto-resume off and on", async () => {
    const browser = fakeBrowser();
    const store = new ObservedStore();
    await store.set("enabled", false);
    startBackground(browser.api, store);
    await settle();

    expect(browser.badges.get("all")).toEqual({
      text: "off",
      title: "Video Playback Autoresume: off. Click to turn on.",
      color: BADGE_COLORS.off,
    });

    browser.click();
    await settle();
    await expect(store.get("enabled")).resolves.toBe(true);
    expect(browser.badges.get("all")).toMatchObject({ text: "", color: BADGE_COLORS.on });

    browser.click();
    await settle();
    await expect(store.get("enabled")).resolves.toBe(false);
    expect(browser.badges.get("all")).toMatchObject({ text: "off" });
  });

  it("ignores a tab that closed before its badge was set", async () => {
    const browser = fakeBrowser();
    browser.api.action.setBadgeText = () => Promise.reject(new Error("No tab with id: 7."));
    startBackground(browser.api, new ObservedStore());

    browser.message({ type: TOOLBAR_MESSAGE, resumes: 1, enabled: true }, 7);
    await settle();
  });
});
