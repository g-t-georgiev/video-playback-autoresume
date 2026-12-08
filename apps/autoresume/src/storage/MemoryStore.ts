import type { ChangeListener, KeyValueStore } from "./KeyValueStore";

/** Last-resort store: keeps values for the lifetime of the page only. */
export class MemoryStore implements KeyValueStore {
  readonly kind = "memory";
  readonly #values = new Map<string, unknown>();

  async get(key: string): Promise<unknown> {
    return this.#values.get(key);
  }

  async set(key: string, value: unknown): Promise<void> {
    this.#values.set(key, value);
  }

  subscribe(_listener: ChangeListener): () => void {
    // No other context can see this store, so nothing ever changes elsewhere.
    return () => {};
  }
}
