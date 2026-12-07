import { createApp, type App } from "./app";
import { isSupportedHost } from "./config";
import { whenReady } from "./utils/dom";

/** Starts the app once the document is parsed, if running on a supported host. */
export async function bootstrap(): Promise<App | undefined> {
  if (!isSupportedHost()) return;

  await whenReady();

  return createApp();
}
