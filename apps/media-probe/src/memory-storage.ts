/**
 * An in-memory `Storage` for tests: one per test keeps probes from earlier tests (whose
 * listeners stay on `document`) out of it, and unlike happy-dom's `localStorage` proxy, spies
 * can wrap it cleanly.
 */
export class MemoryStorage implements Storage {
  readonly items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  clear() {
    this.items.clear();
  }
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  key(index: number) {
    return [...this.items.keys()][index] ?? null;
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
}
