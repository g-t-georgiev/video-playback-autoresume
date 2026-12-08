import type { Page } from "@playwright/test";

/**
 * Init script, to run before the widget's relay. Mocks the Media Session API
 * where the browser build has none (Playwright's WebKit on Windows; Safari has
 * it), and in every engine remembers the handlers the page registers, so a
 * test can call one like the browser does on a headset button press.
 */
function mediaSessionShim(): void {
  type Handler = ((details: { action: string }) => void) | null;
  const scope = window as unknown as {
    MediaSession?: {
      prototype: { setActionHandler: (this: unknown, action: string, handler: Handler) => void };
    };
    __mediaSessionAction?: (action: string) => void;
  };

  if (!("mediaSession" in navigator)) {
    class MediaSession {
      playbackState = "none";
      metadata = null;
      setActionHandler(_action: string, _handler: Handler): void {}
      setPositionState(): void {}
    }
    scope.MediaSession = MediaSession;
    Object.defineProperty(navigator, "mediaSession", { value: new MediaSession() });
  }

  const handlers = new Map<string, Handler>();
  const proto = scope.MediaSession!.prototype;
  const setActionHandler = proto.setActionHandler;
  proto.setActionHandler = function (this: unknown, action: string, handler: Handler) {
    handlers.set(action, handler);
    return setActionHandler.call(this, action, handler);
  };
  scope.__mediaSessionAction = (action) => handlers.get(action)?.({ action });
}

/** Installs the shim; call before the page loads. */
export async function shimMediaSession(page: Page): Promise<void> {
  await page.addInitScript(mediaSessionShim);
}

/** Runs the page's Media Session handler for `action`, like the browser on a headset button press. */
export function runMediaSessionAction(page: Page, action: MediaSessionAction): Promise<void> {
  return page.evaluate((action) => {
    (window as unknown as { __mediaSessionAction(action: string): void }).__mediaSessionAction(
      action,
    );
  }, action);
}
