import { StatusPane } from "./components/StatusPane";
import { AutoResumer } from "./core/AutoResumer";
import { Settings } from "./settings";
import { createStore, type KeyValueStore } from "./storage";

export interface App {
  destroy(): void;
}

export interface AppOptions {
  parent?: HTMLElement;
  /** Where settings are kept. Defaults to the best backend available (see `createStore`). */
  store?: KeyValueStore;
}

/**
 * Mounts the status pane with the saved settings and wires its toggle to the
 * auto-resumer. The on/off state is saved, and followed across tabs.
 */
export async function createApp({
  parent = document.body,
  store = createStore(),
}: AppOptions = {}): Promise<App> {
  const settings = new Settings(store);
  const [enabled, position] = await Promise.all([
    settings.get("enabled"),
    settings.get("position"),
  ]);

  const pane = new StatusPane({
    position,
    onMoved: (moved) => void settings.set("position", moved),
  });
  const resumer = new AutoResumer({ onResume: (at) => pane.showResume(at) });

  const apply = (on: boolean) => {
    pane.setEnabled(on);

    if (on) {
      void resumer.start();
    } else {
      resumer.stop();
      pane.statusText.reset();
    }
  };

  pane.toggle.onChange((on) => {
    apply(on);
    void settings.set("enabled", on);
  });
  const unwatch = settings.watch("enabled", apply);

  pane.mount(parent);
  apply(enabled);

  return {
    destroy() {
      unwatch();
      resumer.stop();
      pane.destroy();
    },
  };
}
