/**
 * Browser extension content script entry. Bundled as a classic (IIFE) script,
 * since content scripts declared in the manifest cannot be ES modules.
 */
import { bootstrap } from "../bootstrap";

void bootstrap();
