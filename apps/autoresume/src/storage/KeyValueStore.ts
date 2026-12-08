/** Called with the key and its new value when a value changes in another context (e.g. tab). */
export type ChangeListener = (key: string, value: unknown) => void;

/**
 * Asynchronous key-value store for JSON-serializable values. Implementations
 * never throw: a failing backend behaves as empty and ignores writes, so the
 * widget keeps working with its defaults.
 */
export interface KeyValueStore {
  /** Backend name, for diagnostics. */
  readonly kind: string;
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  /** Subscribes to changes made by other contexts. Returns an unsubscribe function. */
  subscribe(listener: ChangeListener): () => void;
}
