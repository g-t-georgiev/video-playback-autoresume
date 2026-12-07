import { StatusPane } from "./components/StatusPane";
import { AutoResumer } from "./core/AutoResumer";

export interface App {
  destroy(): void;
}

/** Mounts the status pane and wires its toggle to the auto-resumer. */
export function createApp(parent: HTMLElement = document.body): App {
  const pane = new StatusPane().mount(parent);
  const resumer = new AutoResumer({
    onResume: (at) => pane.statusText.setLastResumed(at),
  });

  pane.toggle.onChange((enabled) => {
    if (enabled) {
      void resumer.start();
    } else {
      resumer.stop();
      pane.statusText.setLastResumed(null);
    }
  });

  pane.toggle.setChecked(true);

  return {
    destroy() {
      resumer.stop();
      pane.destroy();
    },
  };
}
