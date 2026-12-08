import type { ChangeListener, KeyValueStore } from "./KeyValueStore";

/**
 * Store backed by the page's `localStorage`, for the scriptlet, which runs in
 * the page context without extension APIs. Keys are namespaced to stay clear of
 * the site's own entries, and other tabs are followed through `storage` events.
 */
export class WebStorageStore implements KeyValueStore {
  readonly kind = "localStorage";

  constructor(
    private readonly storage: Storage,
    private readonly prefix: string,
  ) {}

  /** Returns a store when `localStorage` is present and writable (it isn't in some privacy modes). */
  static probe(prefix: string): WebStorageStore | null {
    try {
      const storage = globalThis.localStorage;
      const testKey = `${prefix}__probe__`;

      storage.setItem(testKey, "1");
      storage.removeItem(testKey);

      return new WebStorageStore(storage, prefix);
    } catch {
      return null;
    }
  }

  async get(key: string): Promise<unknown> {
    try {
      const raw = this.storage.getItem(this.prefix + key);
      return raw === null ? undefined : JSON.parse(raw);
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: unknown): Promise<void> {
    try {
      this.storage.setItem(this.prefix + key, JSON.stringify(value));
    } catch (error) {
      console.warn("Couldn't save setting.\n", error);
    }
  }

  subscribe(listener: ChangeListener): () => void {
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea !== this.storage || !event.key?.startsWith(this.prefix)) return;

      let value: unknown;
      try {
        value = event.newValue === null ? undefined : JSON.parse(event.newValue);
      } catch {
        value = undefined;
      }

      listener(event.key.slice(this.prefix.length), value);
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }
}
