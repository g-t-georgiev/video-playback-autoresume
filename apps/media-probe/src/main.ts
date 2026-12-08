import { MediaIntentTracker } from "@vpa/media-intent";
import { installProbe } from "./probe";

// Runs in the page's JS world at document-start: as a userscript, or as the
// extension's MAIN-world content script. Both may be installed: one probe is enough.
if (!window.mediaProbe) {
  installProbe(new MediaIntentTracker({ calls: "trace" }).install());
  console.info(
    "[media-probe] Recording. mediaProbe.mark('scenario') before each test, then mediaProbe.report(), .summary(), .download(), .clear().",
  );
}
