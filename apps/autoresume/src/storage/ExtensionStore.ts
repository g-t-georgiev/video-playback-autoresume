import type { ChangeListener, KeyValueStore } from "./KeyValueStore";

/** The subset of the WebExtension `storage` API this store relies on. */
interface StorageChange {
  newValue?: unknown;
}

interface StorageArea {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

export interface ExtensionStorageApi {
  local: StorageArea;
  onChanged: {
    addListener(callback: (changes: Record<string, StorageChange>, areaName: string) => void): void;
    removeListener(
      callback: (changes: Record<string, StorageChange>, areaName: string) => void,
    ): void;
  };
}

interface ExtensionGlobal {
  runtime?: { id?: string };
  storage?: ExtensionStorageApi;
}

/**
 * Store backed by `storage.local` of the WebExtension API, for the extension's
 * content script. Shared by every tab and kept across browser restarts, it is
 * the preferred backend whenever available. Needs the `storage` permission.
 */
export class ExtensionStore implements KeyValueStore {
  readonly kind = "extension";

  constructor(private readonly api: ExtensionStorageApi) {}

  /**
   * Returns a store when running as an extension script. Firefox and Safari
   * expose `browser`, Chromium `chrome`; a web page in Chromium also sees a
   * `chrome` object, but without `runtime.id` and `storage`.
   */
  static probe(scope: object = globalThis): ExtensionStore | null {
    const { browser, chrome } = scope as { browser?: ExtensionGlobal; chrome?: ExtensionGlobal };

    for (const candidate of [browser, chrome]) {
      if (candidate?.runtime?.id && candidate.storage?.local) {
        return new ExtensionStore(candidate.storage);
      }
    }

    return null;
  }

  async get(key: string): Promise<unknown> {
    try {
      const items = await this.api.local.get(key);
      return items[key];
    } catch (error) {
      // E.g. "Extension context invalidated" after the extension was updated.
      console.warn("Couldn't read setting.\n", error);
      return undefined;
    }
  }

  async set(key: string, value: unknown): Promise<void> {
    try {
      await this.api.local.set({ [key]: value });
    } catch (error) {
      console.warn("Couldn't save setting.\n", error);
    }
  }

  subscribe(listener: ChangeListener): () => void {
    const onChanged = (changes: Record<string, StorageChange>, areaName: string) => {
      if (areaName !== "local") return;

      for (const [key, change] of Object.entries(changes)) {
        listener(key, change.newValue);
      }
    };

    try {
      this.api.onChanged.addListener(onChanged);
    } catch {
      return () => {};
    }

    return () => {
      try {
        this.api.onChanged.removeListener(onChanged);
      } catch {
        // The extension context is gone; nothing left to detach.
      }
    };
  }
}
