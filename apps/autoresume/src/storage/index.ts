import { ExtensionStore } from "./ExtensionStore";
import type { KeyValueStore } from "./KeyValueStore";
import { MemoryStore } from "./MemoryStore";
import { WebStorageStore } from "./WebStorageStore";

export type { ChangeListener, KeyValueStore } from "./KeyValueStore";
export { ExtensionStore, MemoryStore, WebStorageStore };

/** Namespace for keys in stores shared with the page, such as `localStorage`. */
export const STORAGE_PREFIX = "video-autoresume:";

/**
 * Picks the most suitable backend available in the current context:
 * 1. extension `storage.local`: shared by all tabs, private to the extension;
 * 2. the page's `localStorage`: what a scriptlet can reach, shared by tabs of the site;
 * 3. memory: settings last until the page is reloaded.
 *
 * IndexedDB isn't a candidate: it is blocked in the same cases as `localStorage`,
 * and a few small settings don't need its asynchronous, structured storage.
 */
export function createStore(): KeyValueStore {
  return ExtensionStore.probe() ?? WebStorageStore.probe(STORAGE_PREFIX) ?? new MemoryStore();
}
