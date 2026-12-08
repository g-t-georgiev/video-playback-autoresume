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
const countdown = $<HTMLOutputElement>('[data-testid="timer-countdown"]');
const scheduler = new Scheduler();

const setText = (element: HTMLElement, text: string) => {
  if (element.textContent !== text) element.textContent = text;
};

timerForm.addEventListener("submit", (event) => {
  event.preventDefault();

  if (scheduler.active) {
    scheduler.stop();
    return;
  }

  const data = new FormData(timerForm);
  const scenario = data.get("scenario") as Scenario;
  const delayMs = Math.max(1, Number(data.get("delay")) || 1) * 1000;
  const repeat = data.get("repeat") === "on";

  log.add(`Timer started: ${scenario} in ${delayMs / 1000}s${repeat ? ", repeating" : ""}`);
  scheduler.start({
    delayMs,
    repeat,
    run: () => {
      log.add(`Timer fired: ${scenario}`);
      scenarios[scenario]();
    },
    onTick: (remaining) => {
      // Only touch the DOM on change: rewriting the button label every tick can
      // swallow clicks in some engines.
      setText(timerToggle, remaining === null ? "Start" : "Stop");
      setText(countdown, remaining === null ? "idle" : `${(remaining / 1000).toFixed(1)}s`);
    },
  });
});

// --- Start ---------------------------------------------------------------

syncPlayerState();
player.play("user").catch((error: unknown) => {
  log.add(`Autoplay blocked, press Play (${String(error)})`, "warn");
});
