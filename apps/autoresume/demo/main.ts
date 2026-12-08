import { EventLog, type Counter } from "./event-log";
import { FakePlayer } from "./fake-player";
import { PageStateEmulator } from "./page-state";
import { Scheduler } from "./scheduler";

type Scenario = "prompt" | "external" | "user" | "swap" | "play";

const $ = <E extends Element>(selector: string): E => {
  const element = document.querySelector<E>(selector);
  if (!element) throw new Error(`Demo markup is missing ${selector}`);
  return element;
};

const player = new FakePlayer($("#player-host"));
const playerState = $<HTMLElement>('[data-testid="player-state"]');

const counters = Object.fromEntries(
  [...document.querySelectorAll<HTMLElement>("[data-counter]")].map((el) => [
    el.dataset.counter,
    el,
  ]),
) as Record<Counter, HTMLElement>;
const log = new EventLog($('[data-testid="log"]'), counters);

const scenarios: Record<Scenario, () => void> = {
  prompt: () => player.showPrompt(),
  external: () => player.externalPause(),
  user: () => player.userPause(),
  swap: () => player.swapVideo(),
  play: () => void player.play("user"),
};

// --- Player events → log -------------------------------------------------

const syncPlayerState = () => {
  playerState.textContent = player.paused ? "Paused" : "Playing";
  playerState.dataset.state = player.paused ? "paused" : "playing";
};

player.on("pause", ({ source }) => {
  log.count("pauses");
  log.add(`Paused (${source})`, source === "user" ? "info" : "warn");
  syncPlayerState();
});

player.on("play", ({ source }) => {
  if (source === "widget") {
    log.count("autoResumes");
    log.add("Resumed by widget", "good");
  } else {
    log.add(`Playing (${source})`);
  }
  syncPlayerState();
});

player.on("prompt-shown", () => {
  log.count("prompts");
  log.add("“Continue watching?” prompt shown", "warn");
});

player.on("prompt-confirmed", ({ by }) => {
  if (by === "widget") log.count("widgetConfirms");
  log.add(`Prompt confirmed by ${by}`, by === "widget" ? "good" : "info");
});

player.on("play-refused", ({ source, error }) => {
  log.add(`Play refused (${source}): ${error}`, "warn");
});

player.on("video-swapped", ({ generation }) => {
  log.add(`<video> element replaced (#${generation})`);
});

// --- Media Session -------------------------------------------------------

// Like YouTube: headset buttons, media keys and the OS media panel pause and
// play through these handlers (headset buttons send no keydown at all).
navigator.mediaSession?.setActionHandler("pause", () => player.mediaSessionPause());
navigator.mediaSession?.setActionHandler("play", () => void player.play("user"));

// --- Force buttons -------------------------------------------------------

for (const button of document.querySelectorAll<HTMLButtonElement>("[data-action]")) {
  button.addEventListener("click", () => scenarios[button.dataset.action as Scenario]());
}

$('[data-testid="log-clear"]').addEventListener("click", () => log.clear());

// --- Background tab ----------------------------------------------------

const pageState = new PageStateEmulator({ onChange: (description) => log.add(description) });
const emulateBackground = $<HTMLInputElement>('[data-testid="emulate-background"]');
const refusePlay = $<HTMLInputElement>('[data-testid="refuse-play"]');

emulateBackground.addEventListener("change", () => {
  pageState.background = emulateBackground.checked;
});
refusePlay.addEventListener("change", () => {
  pageState.refusePlay = refusePlay.checked;
});

// --- Timers --------------------------------------------------------------

const timerForm = $<HTMLFormElement>("#timer-form");
const timerToggle = $<HTMLButtonElement>('[data-testid="timer-toggle"]');
const timerCaption = $<HTMLElement>('[data-testid="timer-caption"]');
const countdown = $<HTMLOutputElement>('[data-testid="timer-countdown"]');
const progress = $<HTMLElement>(".progress");
const delayInput = $<HTMLInputElement>('[data-testid="timer-delay"]');
const repeatInput = $<HTMLInputElement>('[data-testid="timer-repeat"]');
const scheduler = new Scheduler();

const setText = (element: HTMLElement, text: string) => {
  if (element.textContent !== text) element.textContent = text;
};

const selectedScenario = () => new FormData(timerForm).get("scenario") as Scenario;

const startTimer = () => {
  const scenario = selectedScenario();
  const delayMs = Math.max(1, Number(delayInput.value) || 1) * 1000;
  const repeat = repeatInput.checked;

  log.add(`Timer started: ${scenario} in ${delayMs / 1000}s${repeat ? ", repeating" : ""}`);
  scheduler.start({
    delayMs,
    repeat,
    run: () => {
      log.add(`Timer fired: ${scenario}`);
      scenarios[scenario]();
    },
    onTick: (remaining) => {
      const running = remaining !== null;
      timerForm.toggleAttribute("data-running", running);
      // Only touch the DOM on change: rewriting the button label every tick can
      // swallow clicks in some engines.
      setText(timerToggle, running ? "Stop" : "Start");
      setText(
        timerCaption,
        running ? `Next: ${scenario}${repeat ? ", repeating" : ""}` : "Not running",
      );
      setText(countdown, running ? `${(remaining / 1000).toFixed(1)}s` : "idle");
      progress.style.setProperty("--progress", running ? String(1 - remaining / delayMs) : "0");
    },
  });
};

timerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (scheduler.active) scheduler.stop();
  else startTimer();
});

// The stepper's buttons step the native number input, which keeps its own keys and limits.
for (const button of timerForm.querySelectorAll<HTMLButtonElement>("[data-step]")) {
  button.addEventListener("click", () => {
    if (button.dataset.step === "1") delayInput.stepUp();
    else delayInput.stepDown();
    delayInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

// --- Split button menu (a native popover) ------------------------------------

const menu = $<HTMLElement>("#timer-menu");
const menuToggle = $<HTMLButtonElement>('[data-testid="timer-menu-toggle"]');
const menuItems = [...menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];

/** Under the split button, left-aligned with it; above it if there's no room below. */
const placeMenu = () => {
  const anchor = menuToggle.parentElement!.getBoundingClientRect();
  const below = anchor.bottom + 6 + menu.offsetHeight <= window.innerHeight;
  menu.style.left = `${anchor.left}px`;
  menu.style.top = `${below ? anchor.bottom + 6 : anchor.top - 6 - menu.offsetHeight}px`;
};

menu.addEventListener("toggle", (event) => {
  const open = (event as ToggleEvent).newState === "open";
  menuToggle.setAttribute("aria-expanded", String(open));
  if (!open) return;
  placeMenu();
  menuItems[0]?.focus({ preventScroll: true });
});

// The menu is fixed to the viewport: keep it on its button as the page scrolls or resizes.
// (Closing it on scroll instead closed it right after opening when the click itself scrolled.)
for (const type of ["scroll", "resize"]) {
  window.addEventListener(
    type,
    () => {
      if (menu.matches(":popover-open")) placeMenu();
    },
    { passive: true },
  );
}

menu.addEventListener("keydown", (event) => {
  const index = menuItems.indexOf(document.activeElement as HTMLButtonElement);
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (step === undefined) return;
  event.preventDefault();
  menuItems[(index + step + menuItems.length) % menuItems.length]?.focus();
});

const menuActions: Record<string, () => void> = {
  "fire-now": () => scenarios[selectedScenario()](),
  "start-repeating": () => {
    repeatInput.checked = true;
    startTimer();
  },
};

for (const item of menuItems) {
  item.addEventListener("click", () => {
    menu.hidePopover();
    menuToggle.focus();
    menuActions[item.dataset.timerAction!]?.();
  });
}

// --- Theme -----------------------------------------------------------------

type Theme = "system" | "light" | "dark";
const THEME_KEY = "vpa-demo:theme";
const systemLight = matchMedia("(prefers-color-scheme: light)");

const savedTheme = (): Theme => {
  try {
    const theme = localStorage.getItem(THEME_KEY);
    return theme === "light" || theme === "dark" ? theme : "system";
  } catch {
    return "system";
  }
};

const applyTheme = (theme: Theme) => {
  const resolved = theme === "system" ? (systemLight.matches ? "light" : "dark") : theme;
  document.documentElement.dataset.theme = resolved;
};

for (const radio of document.querySelectorAll<HTMLInputElement>('input[name="theme"]')) {
  radio.checked = radio.value === savedTheme();
  radio.addEventListener("change", () => {
    const theme = radio.value as Theme;
    try {
      if (theme === "system") localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Storage may be off (private mode): the choice lasts until reload.
    }
    applyTheme(theme);
  });
}
systemLight.addEventListener("change", () => applyTheme(savedTheme()));

// --- Start ---------------------------------------------------------------

syncPlayerState();
player.play("user").catch(() => {
  log.add("Autoplay blocked: press Play", "warn");
});
