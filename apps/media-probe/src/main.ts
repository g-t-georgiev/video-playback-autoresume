import { MediaIntentTracker } from "@vpa/media-intent";
import { isProbeUi, mountPanel } from "./panel/panel";
import { installProbe } from "./probe";

// Runs in the page's JS world at document-start: as a userscript, or as the
// extension's MAIN-world content script. Both may be installed: one probe is enough.
if (!window.mediaProbe) {
  // Clicks and typing on the probe's own panel aren't the user's playback.
  const tracker = new MediaIntentTracker({ calls: "trace", ignoreInput: isProbeUi }).install();
  mountPanel(installProbe(tracker));
  console.info(
    "[media-probe] Recording. Use the panel (bottom left), or mediaProbe.mark('scenario') before each test, then mediaProbe.report(), .summary(), .download(), .clear().",
  );
}
