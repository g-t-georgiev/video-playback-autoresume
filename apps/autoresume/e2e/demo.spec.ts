import { expect, test } from "@playwright/test";
import { DemoPage } from "./demo-page";
import { runMediaSessionAction, shimMediaSession } from "./media-session";

let demo: DemoPage;

test.beforeEach(async ({ page }) => {
  demo = new DemoPage(page);
  await demo.goto();
});

test.describe("widget bundle", () => {
  test("is served as a self-contained classic script", async ({ page, request }) => {
    const script = page.locator('script[src="/user-video-autoresume.js"]');
    await expect(script).toHaveCount(1);
    expect(await script.getAttribute("type")).toBeNull();

    const response = await request.get("/user-video-autoresume.js");
    const code = await response.text();

    expect(response.headers()["content-type"]).toContain("javascript");
    expect(code.trimStart()).toMatch(/^\(function\s*\(\)/);
    expect(code).not.toMatch(/^\s*(import|export)\s/m);
  });

  test("mounts once, enabled, with no resume recorded", async () => {
    await expect(demo.widget.pane).toHaveCount(1);
    await expect(demo.widget.checkbox).toBeChecked();
    await expect(demo.widget.text).toHaveText("Last: --:--");
  });
});

test.describe("auto-resume", () => {
  test("resumes and confirms the 'Continue watching?' prompt", async () => {
    await demo.force("prompt");
    // The counter, not the prompt itself: the widget confirms it 500 ms after
    // the pause, which a loaded browser can take to get to the next check.
    await expect(demo.stat("prompts")).toHaveText("1");

    await demo.expectPlaying();
    await expect(demo.prompt).toHaveCount(0);
    await expect(demo.stat("auto-resumes")).toHaveText("1");
    await expect(demo.stat("widget-confirms")).toHaveText("1");
    await expect(demo.widget.text).toHaveText(/^Last: \d{2}:\d{2}$/);
  });

  test("resumes an external pause without a prompt", async () => {
    await demo.force("external");
    // The pause lasts only `resumeDelayMs` (500 ms), shorter than a click can take
    // on a busy machine, so check the pause counter rather than the brief state.
    await expect(demo.stat("pauses")).toHaveText("1");

    await demo.expectPlaying();
    await expect(demo.stat("auto-resumes")).toHaveText("1");
    await expect(demo.stat("prompts")).toHaveText("0");
  });

  test("keeps working after the <video> element is replaced", async () => {
    await demo.force("swap");
    await expect(demo.video).toHaveAttribute("data-generation", "2");
    await demo.expectPlaying();
    // The removed element's own pause isn't the player's.
    await expect(demo.stat("pauses")).toHaveText("0");

    await demo.force("prompt");

    await demo.expectPlaying();
    await expect(demo.stat("widget-confirms")).toHaveText("1");
  });

  test("handles repeated prompts", async () => {
    for (let i = 1; i <= 3; i++) {
      await demo.force("prompt");
      await demo.expectPlaying();
      await expect(demo.stat("widget-confirms")).toHaveText(String(i));
    }
  });
});

test.describe("user pauses are left alone", () => {
  test("clicking the play button", async () => {
    await demo.playButton.click();
    await demo.expectStaysPaused();
  });

  test("clicking the video", async () => {
    await demo.video.click();
    await demo.expectStaysPaused();
  });

  test("pressing Space on the player", async ({ page }) => {
    await demo.player.focus();
    await page.keyboard.press("Space");
    await demo.expectStaysPaused();
  });

  test("a headset button, through the Media Session handler", async ({ page }) => {
    // It sends no keydown, even to a focused page: only the handler runs.
    await shimMediaSession(page);
    await demo.goto();

    await runMediaSessionAction(page, "pause");

    await demo.expectStaysPaused();
  });

  test("a user pause doesn't suppress the next prompt", async ({ page }) => {
    await demo.player.focus();
    await page.keyboard.press("Space");
    await demo.expectPaused();
    await demo.playButton.click();
    await demo.expectPlaying();

    await demo.force("prompt");

    await demo.expectPlaying();
    await expect(demo.stat("widget-confirms")).toHaveText("1");
  });
});

test.describe("in a background tab", () => {
  test.beforeEach(async () => {
    await demo.emulateBackground();
  });

  test("confirms the prompt and resumes", async () => {
    await demo.force("prompt");

    await demo.expectPlaying();
    await expect(demo.prompt).toHaveCount(0);
    await expect(demo.stat("widget-confirms")).toHaveText("1");
    await expect(demo.widget.text).toHaveText(/^Last: \d{2}:\d{2}$/);
  });

  test("leaves a pause without a prompt alone, even once back", async () => {
    // Like a media key: no prompt, no input the page can see.
    await demo.force("external");
    await demo.expectStaysPaused();

    await demo.emulateBackground(false);
    await demo.expectStaysPaused();
  });

  test("retries a refused play once the tab is back", async () => {
    await demo.refusePlayInBackground();
    await demo.force("prompt");

    await expect(demo.stat("widget-confirms")).toHaveText("1");
    await demo.expectStaysPaused();

    await demo.emulateBackground(false);

    await demo.expectPlaying();
    await expect(demo.stat("auto-resumes")).toHaveText("1");
  });
});

test.describe("toggle", () => {
  test("turning the widget off stops auto-resume and resets the status", async () => {
    await demo.force("external");
    await demo.expectPlaying();
    await expect(demo.widget.text).not.toHaveText("Last: --:--");

    await demo.widget.toggle.click();
    await expect(demo.widget.checkbox).not.toBeChecked();
    await expect(demo.widget.text).toHaveText("Last: --:--");

    await demo.force("prompt");
    await demo.page.waitForTimeout(1_500);
    await demo.expectPaused();
    await expect(demo.prompt).toBeVisible();
  });

  test("turning it back on confirms an open prompt", async () => {
    await demo.widget.toggle.click();
    await demo.force("prompt");
    await demo.expectPaused();

    await demo.widget.toggle.click();

    await demo.expectPlaying();
    await expect(demo.prompt).toHaveCount(0);
  });

  test("remembers being turned off across reloads", async ({ page }) => {
    await demo.widget.toggle.click();
    await expect(demo.widget.checkbox).not.toBeChecked();

    await page.reload();
    await expect(demo.widget.text).toBeVisible();
    await expect(demo.widget.checkbox).not.toBeChecked();

    await demo.force("prompt");
    await page.waitForTimeout(1_500);
    await demo.expectPaused();
  });
});

test.describe("notification", () => {
  test("shows on resume and can turn auto-resume off", async () => {
    await demo.force("external");
    await demo.expectPlaying();

    await expect(demo.widget.toast).toBeVisible();
    await expect(demo.widget.toast).toContainText("Playback resumed");
    await demo.widget.toast.getByRole("button", { name: "Turn off" }).click();

    await expect(demo.widget.toast).toBeHidden();
    await expect(demo.widget.checkbox).not.toBeChecked();
  });

  test("can be switched off in the options menu", async ({ page }) => {
    await demo.widget.menuButton.click();
    await page.getByRole("checkbox", { name: "Notify on resume" }).uncheck();

    await demo.force("external");
    await demo.expectPlaying();
    await page.waitForTimeout(300);

    await expect(demo.widget.toast).toBeHidden();
  });
});

test.describe("player button", () => {
  test("toggles auto-resume from the control bar", async () => {
    await expect(demo.widget.playerButton).toHaveAttribute("aria-pressed", "true");

    await demo.widget.playerButton.click();

    await expect(demo.widget.playerButton).toHaveAttribute("aria-pressed", "false");
    await expect(demo.widget.checkbox).not.toBeChecked();
    await demo.expectPlaying();
  });

  test("can be removed in the options menu", async ({ page }) => {
    await demo.widget.menuButton.click();
    await page.getByRole("checkbox", { name: "Button in player" }).uncheck();

    await expect(demo.widget.playerButton).toHaveCount(0);
  });
});

test("collapses to its icon and remembers it", async ({ page }) => {
  await demo.widget.iconButton.click();
  await expect(demo.widget.text).toBeHidden();
  await expect(demo.widget.iconButton).toHaveAttribute("aria-expanded", "false");

  await page.reload();
  await expect(demo.widget.iconButton).toBeVisible();
  await expect(demo.widget.text).toBeHidden();

  await demo.widget.iconButton.click();
  await expect(demo.widget.text).toBeVisible();
});

test.describe("timers", () => {
  test("a one-shot timer triggers the prompt", async ({ page }) => {
    await page.getByTestId("timer-delay").fill("1");
    await page.getByTestId("timer-toggle").click();
    await expect(page.getByTestId("timer-countdown")).toHaveText(/\d\.\ds/);

    await expect(demo.stat("prompts")).toHaveText("1", { timeout: 3_000 });
    await demo.expectPlaying();
    await expect(demo.stat("widget-confirms")).toHaveText("1");
    await expect(page.getByTestId("timer-countdown")).toHaveText("idle");
  });

  test("a repeating timer keeps triggering until stopped", async ({ page }) => {
    await page.getByTestId("timer-scenario").getByRole("radio", { name: "External" }).check();
    await page.getByTestId("timer-delay").fill("1");
    await page.getByTestId("timer-repeat").check();
    await page.getByTestId("timer-toggle").click();

    // The counter ticks about once a second, so poll for "at least 2" rather than an exact value.
    await expect
      .poll(async () => Number(await demo.stat("auto-resumes").textContent()), { timeout: 8_000 })
      .toBeGreaterThanOrEqual(2);

    await page.getByTestId("timer-toggle").click();
    await expect(page.getByTestId("timer-countdown")).toHaveText("idle");
  });

  test("the stepper changes the delay within its limits", async ({ page }) => {
    const delay = page.getByTestId("timer-delay");
    await page.getByRole("button", { name: "One second more" }).click();
    await expect(delay).toHaveValue("6");
    await delay.fill("1");
    await page.getByRole("button", { name: "One second less" }).click();
    await expect(delay).toHaveValue("1");
  });

  test("the split button's menu fires the selected case now", async ({ page }) => {
    await page.getByTestId("timer-scenario").getByRole("radio", { name: "User" }).check();
    // From the top, the click has to scroll the page first: the menu must survive that.
    await page.evaluate(() => scrollTo(0, 0));
    await page.setViewportSize({ width: 1280, height: 600 });
    const toggle = page.getByTestId("timer-menu-toggle");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");

    await page.getByRole("menuitem", { name: "Fire the case now" }).click();
    await expect(page.getByRole("menu")).toBeHidden();
    await demo.expectStaysPaused();
    await expect(page.getByTestId("timer-countdown")).toHaveText("idle");
  });

  test("the split button's menu starts a repeating timer", async ({ page }) => {
    await page.getByTestId("timer-menu-toggle").click();
    await page.getByRole("menuitem", { name: "Start, repeating" }).click();

    await expect(page.getByTestId("timer-repeat")).toBeChecked();
    await expect(page.getByTestId("timer-caption")).toHaveText("Next: prompt, repeating");
    await page.getByTestId("timer-toggle").click();
    await expect(page.getByTestId("timer-caption")).toHaveText("Not running");
  });
});

test("the theme switch applies and remembers the theme", async ({ page }) => {
  const theme = page.getByTestId("theme");
  await theme.getByRole("radio", { name: "Light" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(theme.getByRole("radio", { name: "Light" })).toBeChecked();

  await theme.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

/** Equal to within layout rounding (Chromium snaps to 1/64 px). */
function expectAt(actual: { x: number; y: number }, x: number, y: number): void {
  expect(actual.x).toBeCloseTo(x, 1);
  expect(actual.y).toBeCloseTo(y, 1);
}

test("the widget follows the pointer exactly and stays put on release", async ({ page }) => {
  /** Drags by (dx, dy) from a point on `selector`, checking the pane every step of the way. */
  async function drag(selector: string, fx: number, fy: number, dx: number, dy: number) {
    const start = (await demo.widget.pane.boundingBox())!;
    const handle = (await page.locator(selector).boundingBox())!;
    const x = handle.x + handle.width * fx;
    const y = handle.y + handle.height * fy;

    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + Math.sign(dx), y + Math.sign(dy));
    expectAt(
      (await demo.widget.pane.boundingBox())!,
      start.x + Math.sign(dx),
      start.y + Math.sign(dy),
    );

    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    const moved = (await demo.widget.pane.boundingBox())!;
    expectAt(moved, start.x + dx, start.y + dy);

    await page.mouse.up();
    expectAt((await demo.widget.pane.boundingBox())!, moved.x, moved.y);
  }

  // Each drag starts from where the previous one was released, at a different
  // grab point, alternating between the left half (saved from the left edge)
  // and the right half (saved from the right edge).
  await drag(".status-drag", 0.5, 0.15, -300, -200);
  await drag(".status-drag", 0.5, 0.85, 300, 200);
  await drag(".status-icon-button", 0.8, 0.8, -300, -200);
  await drag(".status-icon-button", 0.2, 0.3, 300, 200);
  await drag(".status-drag", 0.3, 0.5, -300, -200);
});

test("the widget can be dragged around", async ({ page }) => {
  const before = (await demo.widget.pane.boundingBox())!;
  const handle = (await demo.widget.handle.boundingBox())!;

  await page.mouse.move(handle.x + 3, handle.y + 10);
  await page.mouse.down();
  await page.mouse.move(200, 150, { steps: 5 });
  await page.mouse.up();

  const after = (await demo.widget.pane.boundingBox())!;
  expect(after.x).toBeLessThan(before.x);
  expect(after.y).toBeLessThan(before.y);

  await page.reload();
  await expect(demo.widget.pane).toBeVisible();
  const restored = (await demo.widget.pane.boundingBox())!;
  expect(restored.x).toBeCloseTo(after.x, 0);
  expect(restored.y).toBeCloseTo(after.y, 0);
});
