/** Where events were kept before they were split into chunks: one JSON array. */
export const LEGACY_KEY = "media-probe:events";
/** Which chunks exist: `{ first, last }`, both inclusive. */
export const INDEX_KEY = "media-probe:chunks";
export const chunkKey = (id: number): string => `media-probe:events:${id}`;

interface ChunkIndex {
  first: number;
  last: number;
}

export interface EventStoreOptions {
  /** Events per chunk. */
  chunkSize?: number;
  /** Events kept at most; the oldest whole chunks go first. */
  max?: number;
}

function read<T>(storage: Storage, key: string): T | null {
  try {
    const text = storage.getItem(key);
    return text === null ? null : (JSON.parse(text) as T);
  } catch {
    return null;
  }
}

/**
 * Events in `storage` (the site's `localStorage`), split into chunks so a save
 * rewrites only the chunks that changed, not every event. Every chunk but the
 * newest is full, so event `i` is in chunk `first + floor(i / chunkSize)`.
 * Reads are synchronous: the probe needs its events at document-start.
 */
export class EventStore<T> {
  readonly #storage: Storage;
  readonly #chunkSize: number;
  readonly #max: number;
  readonly #events: T[] = [];
  readonly #dirty = new Set<number>();
  #first = 0;
  /** Whether events were loaded from `LEGACY_KEY`, which goes once they're written as chunks. */
  #legacy = false;

  constructor(storage: Storage, { chunkSize = 250, max = 5000 }: EventStoreOptions = {}) {
    this.#storage = storage;
    this.#chunkSize = chunkSize;
    this.#max = Math.max(max, chunkSize);
    this.#load();
  }

  /** Every event, oldest first. Don't change it: use `append` and `clear`. */
  get events(): readonly T[] {
    return this.#events;
  }

  append(event: T): void {
    this.#events.push(event);
    this.#dirty.add(this.#chunkOf(this.#events.length - 1));
  }

  /** Writes the chunks that changed. Over quota, drops the oldest chunks until they fit. */
  flush(): void {
    while (this.#events.length > this.#max) this.#dropOldest();
    if (this.#dirty.size === 0) return;
    if (this.#legacy) {
      // Free its space first: its events are in memory, about to be written as chunks.
      this.#storage.removeItem(LEGACY_KEY);
      this.#legacy = false;
    }

    for (;;) {
      try {
        for (const id of this.#dirty) {
          const start = (id - this.#first) * this.#chunkSize;
          this.#storage.setItem(
            chunkKey(id),
            JSON.stringify(this.#events.slice(start, start + this.#chunkSize)),
          );
        }
        this.#writeIndex();
        this.#dirty.clear();
        return;
      } catch {
        // Over quota: make room, or give up (the events stay in memory) if
        // even the newest chunk alone doesn't fit.
        if (this.#chunkCount() <= 1) return;
        this.#dropOldest();
      }
    }
  }

  /** Deletes every event, stored ones included. */
  clear(): void {
    for (let id = this.#first; id < this.#first + this.#chunkCount(); id++) {
      this.#storage.removeItem(chunkKey(id));
    }
    const index = read<ChunkIndex>(this.#storage, INDEX_KEY);
    if (index)
      for (let id = index.first; id <= index.last; id++) this.#storage.removeItem(chunkKey(id));
    this.#storage.removeItem(INDEX_KEY);
    this.#storage.removeItem(LEGACY_KEY);
    this.#events.length = 0;
    this.#dirty.clear();
    this.#first = 0;
    this.#legacy = false;
  }

  #chunkOf(index: number): number {
    return this.#first + Math.floor(index / this.#chunkSize);
  }

  #chunkCount(): number {
    return Math.ceil(this.#events.length / this.#chunkSize);
  }

  #dropOldest(): void {
    this.#events.splice(0, this.#chunkSize);
    this.#storage.removeItem(chunkKey(this.#first));
    this.#dirty.delete(this.#first);
    this.#first++;
    this.#writeIndex();
  }

  #writeIndex(): void {
    const count = this.#chunkCount();
    if (count === 0) {
      this.#storage.removeItem(INDEX_KEY);
      return;
    }
    const index: ChunkIndex = { first: this.#first, last: this.#first + count - 1 };
    try {
      this.#storage.setItem(INDEX_KEY, JSON.stringify(index));
    } catch {
      // The index is tiny: if even it doesn't fit, the next flush retries.
    }
  }

  #load(): void {
    const index = read<ChunkIndex>(this.#storage, INDEX_KEY);
    if (index) {
      let regular = true;
      for (let id = index.first; id <= index.last; id++) {
        const chunk = read<T[]>(this.#storage, chunkKey(id));
        const isLast = id === index.last;
        if (!Array.isArray(chunk) || (!isLast && chunk.length !== this.#chunkSize)) regular = false;
        if (Array.isArray(chunk)) this.#events.push(...chunk);
      }
      this.#first = index.first;
      if (regular) return;

      // A chunk was lost or cut short: renumber everything from 0 and rewrite it.
      for (let id = index.first; id <= index.last; id++) this.#storage.removeItem(chunkKey(id));
      this.#first = 0;
      this.#markAllDirty();
      return;
    }

    // Before chunks, events were one array under `LEGACY_KEY`: move them over on the next flush.
    const legacy = read<T[]>(this.#storage, LEGACY_KEY);
    if (Array.isArray(legacy) && legacy.length > 0) {
      this.#events.push(...legacy);
      this.#legacy = true;
      this.#markAllDirty();
    }
  }

  #markAllDirty(): void {
    for (let id = this.#first; id < this.#first + this.#chunkCount(); id++) this.#dirty.add(id);
  }
}
