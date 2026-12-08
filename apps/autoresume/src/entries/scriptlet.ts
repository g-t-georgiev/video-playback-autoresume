/**
 * Brave custom scriptlet entry. Bundled as a self-contained IIFE so Brave can
 * inject it via a `+js(user-video-autoresume.js)` filter rule.
 */
import { bootstrap, isTopFrame } from "../bootstrap";
import { isSupportedHost } from "../config";
import { relayMediaSessionActions } from "../core/media-session";

// Scriptlets run in the page's JS world at document start: wrap the Media
// Session handlers now, before YouTube registers them.
if (isTopFrame() && isSupportedHost()) relayMediaSessionActions();

void bootstrap();
