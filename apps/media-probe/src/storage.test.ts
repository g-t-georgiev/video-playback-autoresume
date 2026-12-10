import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { chunkKey, EventStore, INDEX_KEY, LEGACY_KEY } from "./storage";

const range = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
/** An in-memory `Storage`: happy-dom's `localStorage` is a proxy that spies can't wrap cleanly. */
class MemoryStorage implements Storage {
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

let storage: MemoryStorage;
const stored = (key: string): unknown => JSON.parse(storage.getItem(key) ?? "null");

describe("EventStore", () => {
  beforeEach(() => {
    storage = new MemoryStorage();
  });

  const fill = (store: EventStore<number>, from: number, to: number) => {
    for (const n of range(from, to)) store.append(n);
  };

  it("keeps events in chunks, and reads them back", () => {
    const store = new EventStore<number>(storage, { chunkSize: 3 });
    fill(store, 0, 7);
    store.flush();

    expect(stored(INDEX_KEY)).toEqual({ first: 0, last: 2 });
    expect(stored(chunkKey(0))).toEqual([0, 1, 2]);
    expect(stored(chunkKey(2))).toEqual([6]);
    expect(new EventStore<number>(storage, { chunkSize: 3 }).events).toEqual(range(0, 7));
  });

  it("rewrites only the chunks that changed", () => {
    const store = new EventStore<number>(storage, { chunkSize: 3 });
    fill(store, 0, 7);
    store.flush();
    const setItem = vi.spyOn(storage, "setItem");

    store.append(7);
    store.flush();

    const keys = setItem.mock.calls.map(([key]) => key);
    expect(keys).toEqual([chunkKey(2), INDEX_KEY]);
  });

  it("drops the oldest whole chunks past the cap", () => {
    const store = new EventStore<number>(storage, { chunkSize: 3, max: 6 });
    fill(store, 0, 8);
    store.flush();

    expect(store.events).toEqual([3, 4, 5, 6, 7]);
    expect(storage.getItem(chunkKey(0))).toBeNull();
    expect(stored(INDEX_KEY)).toEqual({ first: 1, last: 2 });
    expect(new EventStore<number>(storage, { chunkSize: 3 }).events).toEqual(store.events);
  });

  it("drops the oldest chunks when over quota", () => {
    const store = new EventStore<number>(storage, { chunkSize: 2 });
    fill(store, 0, 6);
    const setItem = storage.setItem.bind(storage);
    vi.spyOn(storage, "setItem").mockImplementation((key, value) => {
      if (key === chunkKey(0)) throw new DOMException("full", "QuotaExceededError");
      setItem(key, value);
    });

    store.flush();

    expect(store.events).toEqual([2, 3, 4, 5]);
    expect(stored(INDEX_KEY)).toEqual({ first: 1, last: 2 });
  });

  it("moves events from the single legacy array into chunks", () => {
    storage.setItem(LEGACY_KEY, JSON.stringify(range(0, 5)));

    const store = new EventStore<number>(storage, { chunkSize: 2 });
    expect(store.events).toEqual(range(0, 5));
    store.flush();

    expect(storage.getItem(LEGACY_KEY)).toBeNull();
    expect(stored(INDEX_KEY)).toEqual({ first: 0, last: 2 });
    expect(new EventStore<number>(storage, { chunkSize: 2 }).events).toEqual(range(0, 5));
  });

  it("renumbers the chunks when one was lost", () => {
    const store = new EventStore<number>(storage, { chunkSize: 2 });
    fill(store, 0, 6);
    store.flush();
    storage.removeItem(chunkKey(1));

    const reloaded = new EventStore<number>(storage, { chunkSize: 2 });
    reloaded.append(6);
    reloaded.flush();

    expect(reloaded.events).toEqual([0, 1, 4, 5, 6]);
    expect(new EventStore<number>(storage, { chunkSize: 2 }).events).toEqual(reloaded.events);
  });

  it("clears everything it stored", () => {
    storage.setItem("unrelated", "kept");
    const store = new EventStore<number>(storage, { chunkSize: 2 });
    fill(store, 0, 5);
    store.flush();

    store.clear();

    expect(store.events).toEqual([]);
    expect([...storage.items.keys()]).toEqual(["unrelated"]);
  });
});
