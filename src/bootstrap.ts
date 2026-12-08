import { createApp, type App } from "./app";
import { isSupportedHost } from "./config";
import { whenReady } from "./utils/dom";

/** Whether the script runs in the top-level page rather than in a frame. */
export function isTopFrame(): boolean {
  return window.self === window.top;
}

/**
 * Starts the app once the document is parsed, if running in the top-level page
 * of a supported host. Brave injects scriptlets into frames too, e.g. YouTube
 * players embedded on other sites; the extension's content script only runs in
 * the top frame, and this keeps the scriptlet in line with it.
 */
export async function bootstrap(): Promise<App | undefined> {
  if (!isTopFrame() || !isSupportedHost()) return;

  await whenReady();

  return createApp();
}
