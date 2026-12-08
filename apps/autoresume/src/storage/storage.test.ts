import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createStore,
  ExtensionStore,
  MemoryStore,
  STORAGE_PREFIX,
  WebStorageStore,
  type ChangeListener,
} from ".";
import type { ExtensionStorageApi } from "./ExtensionStore";

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

/** A minimal in-memory `storage` API, as a content script would see it. */
function fakeExtensionApi() {
  const data: Record<string, unknown> = {};
  const listeners = new Set<Parameters<ExtensionStorageApi["onChanged"]["addListener"]>[0]>();

  const api: ExtensionStorageApi = {
    local: {
      get: async (key) => (key in data ? { [key]: data[key] } : {}),
      set: async (items) => {
        Object.assign(data, items);
        const changes = Object.fromEntries(
          Object.entries(items).map(([key, newValue]) => [key, { newValue }]),
        );
        for (const listener of listeners) listener(changes, "local");
      },
    },
    onChanged: {
      addListener: (listener) => listeners.add(listener),
      removeListener: (listener) => listeners.delete(listener),
    },
  };

  return { api, data };
}

describe("MemoryStore", () => {
  it("round-trips values", async () => {
    const store = new MemoryStore();

    await expect(store.get("a")).resolves.toBeUndefined();
    await store.set("a", { b: 1 });
    await expect(store.get("a")).resolves.toEqual({ b: 1 });
  });
});

describe("WebStorageStore", () => {
  it("stores JSON under a namespaced key", async () => {
    const store = WebStorageStore.probe("ns:")!;

    await store.set("enabled", false);

    expect(localStorage.getItem("ns:enabled")).toBe("false");
    await expect(store.get("enabled")).resolves.toBe(false);
  });

  it("reads corrupt values as missing", async () => {
    localStorage.setItem("ns:enabled", "{not json");

    await expect(WebStorageStore.probe("ns:")!.get("enabled")).resolves.toBeUndefined();
  });

  it("is unavailable when localStorage throws", () => {
    vi.stubGlobal("localStorage", {
      setItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
    });

    expect(WebStorageStore.probe("ns:")).toBeNull();
  });

  it("reports changes from other tabs for its own keys only", () => {
    const store = WebStorageStore.probe("ns:")!;
    const listener = vi.fn<ChangeListener>();
    const unsubscribe = store.subscribe(listener);
    const fire = (key: string, newValue: string | null) =>
      window.dispatchEvent(
        new StorageEvent("storage", { key, newValue, storageArea: localStorage }),
      );

    fire("ns:enabled", "false");
    fire("other", "1");
    unsubscribe();
    fire("ns:enabled", "true");

    expect(listener).toHaveBeenCalledExactlyOnceWith("enabled", false);
  });
});

describe("ExtensionStore", () => {
  it("is only picked up in an extension context", () => {
    const { api } = fakeExtensionApi();

    expect(ExtensionStore.probe({})).toBeNull();
    // A web page in Chromium sees `chrome`, but without `runtime.id`.
    expect(ExtensionStore.probe({ chrome: { storage: api } })).toBeNull();
    expect(ExtensionStore.probe({ chrome: { runtime: { id: "x" }, storage: api } })).not.toBeNull();
    expect(
      ExtensionStore.probe({ browser: { runtime: { id: "x" }, storage: api } }),
    ).not.toBeNull();
  });

  it("round-trips values and reports changes", async () => {
    const { api, data } = fakeExtensionApi();
    const store = new ExtensionStore(api);
    const listener = vi.fn<ChangeListener>();
    store.subscribe(listener);

    await store.set("enabled", false);

    expect(data).toEqual({ enabled: false });
    await expect(store.get("enabled")).resolves.toBe(false);
    expect(listener).toHaveBeenCalledWith("enabled", false);
  });

  it("degrades to defaults when the extension context is gone", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const invalidated = () => Promise.reject(new Error("Extension context invalidated."));
    const { api } = fakeExtensionApi();
    const store = new ExtensionStore({ ...api, local: { get: invalidated, set: invalidated } });

    await expect(store.get("enabled")).resolves.toBeUndefined();
    await expect(store.set("enabled", true)).resolves.toBeUndefined();
  });
});

describe("createStore", () => {
  it("prefers extension storage", () => {
    const { api } = fakeExtensionApi();
    vi.stubGlobal("chrome", { runtime: { id: "x" }, storage: api });

    expect(createStore().kind).toBe("extension");
  });

  it("falls back to localStorage, then memory", () => {
    expect(createStore().kind).toBe("localStorage");

    vi.stubGlobal("localStorage", undefined);
    expect(createStore().kind).toBe("memory");
  });

  it("namespaces localStorage keys", async () => {
    await createStore().set("enabled", true);

    expect(localStorage.getItem(`${STORAGE_PREFIX}enabled`)).toBe("true");
  });
});
