import { spawn, type ChildProcess } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "@playwright/test";

/**
 * A Chromium driven over the raw DevTools protocol, without Playwright's page
 * emulation.
 *
 * Playwright keeps every page it controls visible and focused (it emulates
 * focus, and a page it's attached to stays `visible` even behind another tab or
 * in a minimized window). These tests need the real thing: a hidden tab, a
 * minimized window, another window in front, and the OS media controls
 * reaching the browser. So the browser is launched as a plain process and only
 * the protocol is used, which changes none of that.
 */
export class RealBrowser {
  readonly #process: ChildProcess;
  readonly #profile: string;
  readonly #socket: WebSocket;
  readonly #pending = new Map<number, (message: CdpMessage) => void>();
  readonly #eventListeners = new Set<(message: CdpMessage) => void>();
  #nextId = 0;
  #disconnected = false;

  /** Whether the browser is still there: not closed, crashed or exited. */
  get connected(): boolean {
    return !this.#disconnected && this.#process.exitCode === null;
  }

  /**
   * Launches a browser and runs `setup` on it. If the browser goes away or stops
   * answering meanwhile (a freshly started Chromium on CI occasionally drops its
   * DevTools connection, or never commits its first navigation), it's closed and
   * started again; any other failure is the test's and is thrown as is.
   */
  static async launchWith<T>(
    options: { extensionDir?: string },
    setup: (browser: RealBrowser) => Promise<T>,
    attempts = 3,
  ): Promise<{ browser: RealBrowser; result: T }> {
    for (let attempt = 1; ; attempt++) {
      const browser = await RealBrowser.launch(options);
      try {
        return { browser, result: await setup(browser) };
      } catch (error) {
        const browserBroken = !browser.connected || error instanceof CommandTimeout;
        await browser.close();
        if (!browserBroken || attempt >= attempts) throw error;
        console.warn(`Browser broke during setup (attempt ${attempt}), relaunching.`, error);
      }
    }
  }

  private constructor(process: ChildProcess, profile: string, socket: WebSocket) {
    this.#process = process;
    this.#profile = profile;
    this.#socket = socket;
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data)) as CdpMessage;
      if (message.id !== undefined) {
        this.#pending.get(message.id)?.(message);
        this.#pending.delete(message.id);
      } else {
        for (const listener of this.#eventListeners) listener(message);
      }
    });
    // A command the browser never answers (it closed, or crashed) fails rather than hangs.
    socket.addEventListener("close", () => {
      this.#disconnected = true;
      for (const resolve of this.#pending.values()) {
        resolve({ error: { message: "The browser closed the DevTools connection." } });
      }
      this.#pending.clear();
    });
  }

  /** Starts Playwright's Chromium build as a normal, headed browser. */
  static async launch({ extensionDir }: { extensionDir?: string } = {}): Promise<RealBrowser> {
    const profile = await mkdtemp(join(tmpdir(), "vpa-os-e2e-"));
    const args = [
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1280,900",
    ];
    if (extensionDir) {
      args.push(`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`);
    }
    const process = spawn(chromium.executablePath(), [...args, "about:blank"], { stdio: "ignore" });

    // Chromium writes the port it picked, and the browser's endpoint, here.
    const portFile = join(profile, "DevToolsActivePort");
    let endpoint: string | undefined;
    for (let attempt = 0; attempt < 100 && !endpoint; attempt++) {
      const contents = await readFile(portFile, "utf8").catch(() => "");
      const [port, path] = contents.split("\n");
      if (port && path) endpoint = `ws://127.0.0.1:${port}${path}`;
      else await sleep(100);
    }
    if (!endpoint) {
      process.kill();
      throw new Error("Chromium didn't open its DevTools endpoint.");
    }

    const socket = new WebSocket(endpoint);
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve, { once: true });
      socket.addEventListener("error", reject, { once: true });
    });
    return new RealBrowser(process, profile, socket);
  }

  /** Sends a DevTools protocol command, to the browser or to an attached page's `sessionId`. */
  async send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    sessionId?: string,
    timeoutMs = COMMAND_TIMEOUT_MS,
  ): Promise<T> {
    // A closed WebSocket drops what it's sent without an error: fail now instead of waiting forever.
    if (this.#disconnected || this.#socket.readyState !== WebSocket.OPEN) {
      throw new Error(`${method}: The browser closed the DevTools connection.`);
    }
    const id = ++this.#nextId;
    const response = new Promise<CdpMessage>((resolve) => this.#pending.set(id, resolve));
    this.#socket.send(JSON.stringify({ id, method, params, sessionId }));
    // No command takes long; one that doesn't come back fails, naming itself, instead of
    // running the test into its own timeout with nothing to go by.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<undefined>((resolve) => {
      timer = setTimeout(() => {
        this.#pending.delete(id);
        resolve(undefined);
      }, timeoutMs);
    });
    const message = await Promise.race([response, timeout]);
    clearTimeout(timer);
    if (!message) throw new CommandTimeout(method, timeoutMs);
    if (message.error) throw new Error(`${method}: ${message.error.message}`);
    return message.result as T;
  }

  onEvent(listener: (message: CdpMessage) => void): () => void {
    this.#eventListeners.add(listener);
    return () => this.#eventListeners.delete(listener);
  }

  /** The tab Chromium opened at launch. */
  async firstPage(): Promise<RealPage> {
    const { targetInfos } = await this.send<{ targetInfos: TargetInfo[] }>("Target.getTargets");
    const target = targetInfos.find((info) => info.type === "page");
    if (!target) throw new Error("No page target.");
    return RealPage.attach(this, target.targetId);
  }

  /** Opens another tab in the same window and brings it to the front, hiding the others. */
  async openTab(url = "about:blank"): Promise<string> {
    const { targetId } = await this.send<{ targetId: string }>("Target.createTarget", { url });
    // Like a person switching tabs: the new tab takes the keyboard focus too.
    const tab = await RealPage.attach(this, targetId);
    await tab.send("Page.bringToFront");
    return targetId;
  }

  /** Opens a new window, which takes the OS focus from the others. */
  async openWindow(url = "about:blank"): Promise<string> {
    const { targetId } = await this.send<{ targetId: string }>("Target.createTarget", {
      url,
      newWindow: true,
    });
    return targetId;
  }

  async closeTarget(targetId: string): Promise<void> {
    await this.send("Target.closeTarget", { targetId });
  }

  async close(): Promise<void> {
    await Promise.race([this.send("Browser.close").catch(() => {}), sleep(5_000)]);
    this.#socket.close();
    await new Promise((resolve) => {
      if (this.#process.exitCode !== null) resolve(undefined);
      else this.#process.once("exit", resolve);
      setTimeout(resolve, 5_000);
    });
    this.#process.kill();
    await rm(this.#profile, { recursive: true, force: true, maxRetries: 5 }).catch(() => {});
  }
}

/** One tab, attached over a flat DevTools session. */
export class RealPage {
  private constructor(
    readonly browser: RealBrowser,
    readonly targetId: string,
    readonly sessionId: string,
  ) {}

  static async attach(browser: RealBrowser, targetId: string): Promise<RealPage> {
    const { sessionId } = await browser.send<{ sessionId: string }>("Target.attachToTarget", {
      targetId,
      flatten: true,
    });
    const page = new RealPage(browser, targetId, sessionId);
    await page.send("Runtime.enable");
    // A DevTools session may make the page report focus whatever the OS says.
    await page.send("Emulation.setFocusEmulationEnabled", { enabled: false });
    return page;
  }

  send<T = Record<string, unknown>>(
    method: string,
    params: Record<string, unknown> = {},
    timeoutMs?: number,
  ) {
    return this.browser.send<T>(method, params, this.sessionId, timeoutMs);
  }

  /**
   * Serves requests to `origin` (e.g. https://www.youtube.com) from `serve`,
   * so an extension's content scripts match a page that's really local.
   */
  async route(
    origin: string,
    serve: (request: RoutedRequest) => Promise<RoutedResponse>,
  ): Promise<void> {
    this.browser.onEvent(async (message) => {
      if (message.method !== "Fetch.requestPaused" || message.sessionId !== this.sessionId) return;
      const { requestId, request } = message.params as {
        requestId: string;
        request: { url: string; headers: Record<string, string> };
      };
      try {
        const response = await serve({ url: new URL(request.url), headers: request.headers });
        await this.send("Fetch.fulfillRequest", {
          requestId,
          responseCode: response.status,
          responseHeaders: Object.entries(response.headers).map(([name, value]) => ({
            name,
            value,
          })),
          body: response.body.toString("base64"),
        });
      } catch (error) {
        // Never leave a request paused: the page would wait on it forever
        // (a navigation never commits, a script never runs).
        console.warn(`Couldn't serve ${request.url}:`, error);
        await this.send("Fetch.failRequest", { requestId, errorReason: "Failed" }).catch(() => {});
      }
    });
    await this.send("Fetch.enable", { patterns: [{ urlPattern: `${origin}/*` }] });
  }

  /**
   * Navigates and waits for the page to load. A browser that just started
   * sometimes drops its first navigation (the tab stays on `about:blank`) or
   * never answers it, so it's stopped and sent again then.
   */
  async goto(url: string, attempts = 3): Promise<void> {
    for (let attempt = 1; ; attempt++) {
      try {
        await this.send("Page.navigate", { url }, NAVIGATE_TIMEOUT_MS);
      } catch (error) {
        if (!(error instanceof CommandTimeout) || attempt >= attempts) throw error;
        await this.send("Page.stopLoading", {}, 2_000).catch(() => {});
        continue;
      }
      try {
        await this.waitFor(
          (url) => document.readyState === "complete" && location.href === url,
          url,
          { timeout: 8_000, message: `${url} to load` },
        );
        return;
      } catch (error) {
        if (attempt >= attempts) throw error;
      }
    }
  }

  /** Runs `fn(arg)` in the page and returns its (JSON) result. */
  async evaluate<A, R>(fn: (arg: A) => R | Promise<R>, arg?: A): Promise<R> {
    const { result, exceptionDetails } = await this.send<{
      result: { value?: R };
      exceptionDetails?: { exception?: { description?: string }; text: string };
    }>("Runtime.evaluate", {
      expression: `(${fn.toString()})(${JSON.stringify(arg ?? null)})`,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) {
      throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    }
    return result.value as R;
  }

  /** Polls `fn(arg)` in the page until it returns something truthy. */
  async waitFor<A>(
    fn: (arg: A) => unknown,
    arg?: A,
    { timeout = 10_000, message = fn.toString() } = {},
  ): Promise<void> {
    const deadline = Date.now() + timeout;
    for (;;) {
      const value = await this.evaluate(fn, arg).catch(() => false);
      if (value) return;
      if (Date.now() > deadline) throw new Error(`Timed out waiting for: ${message}`);
      await sleep(100);
    }
  }

  /**
   * Runs `fn(arg)` as if from a person's click: it gets user activation (e.g.
   * to unmute), without the DevTools input that would pin the page's focus.
   */
  async withUserGesture<A, R>(fn: (arg: A) => R, arg?: A): Promise<R> {
    const { result } = await this.send<{ result: { value?: R } }>("Runtime.evaluate", {
      expression: `(${fn.toString()})(${JSON.stringify(arg ?? null)})`,
      userGesture: true,
      returnByValue: true,
    });
    return result.value as R;
  }

  /** Brings this tab to the front of its window and the window to the front of the screen. */
  async activate(): Promise<void> {
    await this.browser.send("Target.activateTarget", { targetId: this.targetId });
    await this.send("Page.bringToFront");
  }

  async #window(): Promise<number> {
    const { windowId } = await this.browser.send<{ windowId: number }>(
      "Browser.getWindowForTarget",
      { targetId: this.targetId },
    );
    return windowId;
  }

  async minimize(): Promise<void> {
    const windowId = await this.#window();
    await this.browser.send("Browser.setWindowBounds", {
      windowId,
      bounds: { windowState: "minimized" },
    });
  }

  async restore(): Promise<void> {
    const windowId = await this.#window();
    await this.browser.send("Browser.setWindowBounds", {
      windowId,
      bounds: { windowState: "normal" },
    });
    await this.activate();
  }

  /** What the widget sees: whether the tab is shown and its window focused. */
  pageState(): Promise<{ visibility: DocumentVisibilityState; focused: boolean }> {
    return this.evaluate(() => ({
      visibility: document.visibilityState,
      focused: document.hasFocus(),
    }));
  }
}

const COMMAND_TIMEOUT_MS = 15_000;
/** A navigation answers once it commits: within a second or two when it works at all. */
const NAVIGATE_TIMEOUT_MS = 6_000;

/** A DevTools command the browser didn't answer: the browser is stuck, not the page wrong. */
export class CommandTimeout extends Error {
  constructor(method: string, timeoutMs: number) {
    super(`${method}: no answer in ${timeoutMs / 1000} s`);
    this.name = "CommandTimeout";
  }
}

export interface RoutedRequest {
  url: URL;
  headers: Record<string, string>;
}

export interface RoutedResponse {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

export interface CdpMessage {
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { message: string };
  sessionId?: string;
}

interface TargetInfo {
  targetId: string;
  type: string;
  url: string;
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
