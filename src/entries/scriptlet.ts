/**
 * Brave custom scriptlet entry. Bundled as a self-contained IIFE so Brave can
 * inject it via a `+js(user-video-autoresume.js)` filter rule.
 */
import { bootstrap } from "../bootstrap";

void bootstrap();
