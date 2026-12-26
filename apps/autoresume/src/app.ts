import { PlayerButton } from "./components/PlayerButton";
import { StatusPane } from "./components/StatusPane";
import { Toast } from "./components/Toast";
import { AutoResumer } from "./core/AutoResumer";
import { Settings, type FlagKey } from "./settings";
import { createStore, type KeyValueStore } from "./storage";
import { ExtensionToolbar, noToolbar, type Toolbar } from "./toolbar";
import { formatClock } from "./utils/time";

export interface App {
  destroy(): void;
}

export interface AppOptions {
  parent?: HTMLElement;
  /** Where settings are kept. Defaults to the best backend available (see `createStore`). */
  store?: KeyValueStore;
  /** Where the resume count goes. Defaults to the extension's toolbar button, if any. */
  toolbar?: Toolbar;
}

const FLAGS: FlagKey[] = ["enabled", "collapsed", "notify", "playerButton"];

/**
 * Mounts the widget with the saved settings: the floating pane, the player
 * button, resume notifications and the toolbar badge, all wired to the auto-resumer. Settings
 * changed in the UI are saved, and changes from other tabs are followed.
 */
export async function createApp({
  parent = document.body,
  store = createStore(),
  toolbar = ExtensionToolbar.probe() ?? noToolbar,
}: AppOptions = {}): Promise<App> {
  const settings = new Settings(store);
  const values = await settings.getAll();
  let resumes = 0;

  const pane = new StatusPane({
    position: values.position,
    onMoved: (moved) => void settings.set("position", moved),
  });
  const toast = new Toast();
  const playerButton = new PlayerButton(() => change("enabled", !values.enabled, true));

  const resumer = new AutoResumer({
    onResume: (at) => {
      resumes += 1;
      toolbar.report({ resumes, enabled: values.enabled });
      pane.showResume(at);
      playerButton.setLastResumed(at);

      if (values.notify) {
        toast.show({
          title: "Playback resumed",
          detail: `${formatClock(at)} · ${resumes === 1 ? "first time" : `${resumes} times`} this session`,
          action: { label: "Turn off", onClick: () => change("enabled", false, true) },
        });
      }
    },
  });

  /** Side effects of each setting, beyond reflecting it in the pane. */
  const effects: Record<FlagKey, (value: boolean) => void> = {
    enabled: (on) => {
      playerButton.setEnabled(on);

      if (on) {
        toolbar.report({ resumes, enabled: true });
        void resumer.start();
        return;
      }

      resumer.stop();
      resumes = 0;
      toolbar.report({ resumes, enabled: false });
      pane.showResume(null);
      playerButton.setLastResumed(null);
    },
    collapsed: () => {},
    notify: (on) => {
      if (!on) toast.hide();
    },
    playerButton: (on) => (on ? playerButton.enable() : playerButton.disable()),
  };

  /** Applies a setting; only the user's own changes are saved, so tabs don't echo each other. */
  function change(key: FlagKey, value: boolean, save: boolean): void {
    values[key] = value;
    pane.set(key, value);
    effects[key](value);
    if (save) void settings.set(key, value);
  }

  pane.onChange((key, value) => change(key, value, true));
  const unwatch = FLAGS.map((key) => settings.watch(key, (value) => change(key, value, false)));

  pane.mount(parent);
  for (const key of FLAGS) change(key, values[key], false);

  return {
    destroy() {
      for (const stop of unwatch) stop();
      resumer.stop();
      playerButton.destroy();
      toast.destroy();
      pane.destroy();
    },
  };
}
