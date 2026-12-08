import { expect, type Locator, type Page } from "@playwright/test";

/** Page object for the demo: fake player, controls and the injected widget. */
export class DemoPage {
  readonly player: Locator;
  readonly playButton: Locator;
  readonly video: Locator;
  readonly prompt: Locator;
  readonly playerState: Locator;
  readonly widget: {
    pane: Locator;
    text: Locator;
    toggle: Locator;
    checkbox: Locator;
    handle: Locator;
    iconButton: Locator;
    menuButton: Locator;
    toast: Locator;
    playerButton: Locator;
  };

  constructor(readonly page: Page) {
    this.player = page.getByTestId("player");
    this.playButton = page.getByTestId("play-button");
    this.video = page.getByTestId("video");
    this.prompt = page.getByTestId("prompt");
    this.playerState = page.getByTestId("player-state");

    const text = page.locator(".status-text");
    this.widget = {
      pane: page.locator(".status-pane"),
      text,
      toggle: page.locator(".status-switch"),
      checkbox: page.locator(".status-switch input"),
      handle: page.locator(".status-drag"),
      iconButton: page.locator(".status-icon-button"),
      menuButton: page.locator(".status-menu-button"),
      toast: page.locator(".toast"),
      playerButton: page.getByTestId("right-controls").locator(".player-button"),
    };
  }

  async goto(url = "/demo/"): Promise<void> {
    await this.page.goto(url);
    await expect(this.widget.text).toBeVisible();
    await this.expectPlaying();
  }

  force(action: "prompt" | "external" | "user" | "swap" | "play"): Promise<void> {
    return this.page.getByTestId(`force-${action}`).click();
  }

  /** Emulates a hidden, unfocused tab (headless browsers are always shown and focused). */
  emulateBackground(on = true): Promise<void> {
    return this.page.getByTestId("emulate-background").setChecked(on);
  }

  /** Has `play()` refused while emulating the background, like a strict autoplay policy. */
  refusePlayInBackground(): Promise<void> {
    return this.page.getByTestId("refuse-play").check();
  }

  stat(name: "pauses" | "prompts" | "auto-resumes" | "widget-confirms"): Locator {
    return this.page.getByTestId(`stat-${name}`);
  }

  async expectPlaying(timeout = 5_000): Promise<void> {
    await expect(this.playerState).toHaveText("Playing", { timeout });
  }

  async expectPaused(): Promise<void> {
    await expect(this.playerState).toHaveText("Paused");
  }

  /** Asserts the video stays paused, i.e. the widget left a user pause alone. */
  async expectStaysPaused(forMs = 1_500): Promise<void> {
    await this.expectPaused();
    await this.page.waitForTimeout(forMs);
    await this.expectPaused();
    await expect(this.stat("auto-resumes")).toHaveText("0");
  }
}
