/**
 * The extension's toolbar button. The content script reports each tab's state
 * to the background script, the only one that can set the button's badge.
 */

/** What a tab shows on the toolbar button. */
export interface ToolbarState {
  /** Playback resumes in this tab since it loaded, or since auto-resume was turned on. */
  resumes: number;
  /** Whether auto-resume is switched on. */
  enabled: boolean;
}

export const TOOLBAR_MESSAGE = "autoresume:toolbar";

export interface ToolbarMessage extends ToolbarState {
  type: typeof TOOLBAR_MESSAGE;
}

export function isToolbarMessage(message: unknown): message is ToolbarMessage {
  if (typeof message !== "object" || message === null) return false;

  const { type, resumes, enabled } = message as Partial<ToolbarMessage>;
  return (
    type === TOOLBAR_MESSAGE &&
    Number.isInteger(resumes) &&
    resumes! >= 0 &&
    typeof enabled === "boolean"
  );
}

/** Where the content script reports its tab's state. */
export interface Toolbar {
  report(state: ToolbarState): void;
}

/** The scriptlet and the demo page have no toolbar button. */
export const noToolbar: Toolbar = { report() {} };

interface RuntimeApi {
  id?: string;
  sendMessage(message: unknown): Promise<unknown> | void;
}

/** Reports to the background script through `runtime.sendMessage`. */
export class ExtensionToolbar implements Toolbar {
  constructor(private readonly runtime: RuntimeApi) {}

  /** Returns a toolbar when running as an extension script (see `ExtensionStore.probe`). */
  static probe(scope: object = globalThis): ExtensionToolbar | null {
    const { browser, chrome } = scope as {
      browser?: { runtime?: RuntimeApi };
      chrome?: { runtime?: RuntimeApi };
    };

    for (const candidate of [browser, chrome]) {
      const runtime = candidate?.runtime;
      if (runtime?.id && typeof runtime.sendMessage === "function") {
        return new ExtensionToolbar(runtime);
      }
    }

    return null;
  }

  report({ resumes, enabled }: ToolbarState): void {
    const message: ToolbarMessage = { type: TOOLBAR_MESSAGE, resumes, enabled };
    // E.g. "Extension context invalidated" after an update: the badge just stays as it was.
    const ignore = (error: unknown) => console.debug("Couldn't update the toolbar badge.\n", error);

    try {
      void Promise.resolve(this.runtime.sendMessage(message)).catch(ignore);
    } catch (error) {
      ignore(error);
    }
  }
}

const NAME = "Video Playback Autoresume";
/** Badges hold about four characters. */
const MAX_COUNT = 999;

/** The badge and tooltip for a tab's state. */
export function badgeFor({ resumes, enabled }: ToolbarState): { text: string; title: string } {
  if (!enabled) return { text: "off", title: `${NAME}: off. Click to turn on.` };
  if (resumes === 0) return { text: "", title: `${NAME}: on. Click to turn off.` };

  const times = resumes === 1 ? "once" : `${resumes} times`;
  return {
    text: resumes > MAX_COUNT ? `${MAX_COUNT}+` : String(resumes),
    title: `${NAME}: on. Resumed playback ${times} in this tab. Click to turn off.`,
  };
}

/** Badge colours: the brand's resume-loop green, and grey while off. */
export const BADGE_COLORS = { on: "#15803d", off: "#6b7280" } as const;
