import { createApp, type App } from "./app";
import { isSupportedHost } from "./config";
import { whenLoaded } from "./utils/dom";

/** Starts the app once the page has loaded, if running on a supported host. */
export async function bootstrap(): Promise<App | undefined> {
  if (!isSupportedHost()) return;

  await whenLoaded();

  return createApp();
}
