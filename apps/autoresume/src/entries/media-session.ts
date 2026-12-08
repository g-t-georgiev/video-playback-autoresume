/**
 * Extension content script in the page's own JS world, at document start:
 * relays YouTube's Media Session actions (headset buttons, media keys) to the
 * main content script, which runs in the isolated world and can't see them.
 */
import { relayMediaSessionActions } from "../core/media-session";

relayMediaSessionActions();
