import { Settings } from "./settings";
import type { KeyValueStore } from "./storage";
import { BADGE_COLORS, badgeFor, isToolbarMessage, type ToolbarState } from "./toolbar";

/** Badge details apply to one tab, or to every tab that has none of its own. */
interface Details {
  tabId?: number;
}

/** The subset of the WebExtension `action` and `runtime` APIs the background script uses. */
export interface BackgroundApi {
  action: {
    setBadgeText(details: Details & { text: string }): Promise<void> | void;
    setTitle(details: Details & { title: string }): Promise<void> | void;
    setBadgeBackgroundColor(details: Details & { color: string }): Promise<void> | void;
    onClicked: { addListener(callback: () => void): void };
  };
  runtime: {
    onMessage: {
      addListener(callback: (message: unknown, sender: { tab?: { id?: number } }) => void): void;
    };
  };
}

/**
 * The toolbar button. Each YouTube tab reports its resume count and on/off
 * state (see `ExtensionToolbar`), shown as that tab's badge; other tabs show
 * whether auto-resume is on. Clicking the button turns auto-resume on or off
 * everywhere: the content scripts follow the saved setting, as they do when it
 * changes in another tab. Listeners are added synchronously, as a service
 * worker that the browser wakes for an event requires.
 */
export function startBackground(api: BackgroundApi, store: KeyValueStore): void {
  const settings = new Settings(store);

  const show = (state: ToolbarState, tabId?: number) => {
    const { text, title } = badgeFor(state);
    const color = state.enabled ? BADGE_COLORS.on : BADGE_COLORS.off;
    const target = tabId === undefined ? {} : { tabId };

    // A tab may close before its badge is set.
    const ignore = () => {};
    for (const result of [
      api.action.setBadgeText({ ...target, text }),
      api.action.setTitle({ ...target, title }),
      api.action.setBadgeBackgroundColor({ ...target, color }),
    ]) {
      void Promise.resolve(result).catch(ignore);
    }
  };
  const showEverywhere = (enabled: boolean) => show({ resumes: 0, enabled });

  api.runtime.onMessage.addListener((message, sender) => {
    const tabId = sender.tab?.id;
    if (isToolbarMessage(message) && tabId !== undefined) show(message, tabId);
  });

  api.action.onClicked.addListener(() => {
    void settings.get("enabled").then((enabled) => settings.set("enabled", !enabled));
  });

  settings.watch("enabled", showEverywhere);
  void settings.get("enabled").then(showEverywhere);
}
