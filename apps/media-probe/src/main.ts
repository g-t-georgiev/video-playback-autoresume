import { MediaIntentTracker } from "@vpa/media-intent";
import { isProbeUi, mountPanel } from "./panel/panel";
import { installProbe } from "./probe";

// Runs in the page's JS world at document-start: as a userscript, or as the
// extension's MAIN-world content script. Both may be installed: one probe is enough.
if (!window.mediaProbe) {
  // `track` until a recording starts: the probe switches to `trace` while it records.
  // Clicks and typing on the probe's own panel aren't the user's playback.
  const tracker = new MediaIntentTracker({ calls: "track", ignoreInput: isProbeUi }).install();
  mountPanel(installProbe(tracker));
  console.info(
    "[media-probe] Ready. Pick tags and start a recording in the panel (bottom left), or mediaProbe.start(['media key']) and .stop(), then mediaProbe.report(), .summary(), .download(), .clear().",
  );
}
