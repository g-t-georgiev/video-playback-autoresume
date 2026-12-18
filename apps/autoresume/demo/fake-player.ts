/** Silent track served by the dev server (see build/demo-media-plugin.ts). */
const MEDIA_URL = "/demo/silent.wav";

/**
 * A stand-in for the YouTube player. A real `<video>` element plays a generated
 * silent track (so play/pause behave like real media in every engine), with an
 * animated canvas on top as the picture. It reproduces the DOM the widget relies on:
 * `.html5-video-player`, `button.ytp-play-button`, `.ytp-right-controls` and the
 * "Continue watching?" dialog (`yt-confirm-dialog-renderer #confirm-button button`).
 */

export type PauseSource = "user" | "prompt" | "external" | "media-session";
export type PlaySource = "user" | "prompt-confirm" | "widget";

export interface PlayerEventMap {
  play: { source: PlaySource };
  pause: { source: PauseSource | "unknown" };
  "prompt-shown": Record<string, never>;
  "prompt-confirmed": { by: "user" | "widget" };
  "video-swapped": { generation: number };
  /** `play()` was refused, e.g. by an autoplay policy; the player stays paused. */
  "play-refused": { source: PlaySource; error: string };
}

type Listener<K extends keyof PlayerEventMap> = (detail: PlayerEventMap[K]) => void;

const WIDTH = 640;
const HEIGHT = 360;

/**
 * Under automation (e.g. Playwright) the picture is redrawn a few times a second
 * instead of every frame. It's only decoration, but a full-rate canvas in every
 * parallel browser took a third of the CPU the e2e suite had.
 */
const FRAME_INTERVAL_MS = navigator.webdriver ? 250 : 0;

/** `?store` leaves the "Fake stream" label off the picture, for the store screenshots. */
const STORE_PICTURE = new URLSearchParams(location.search).has("store");

export class FakePlayer {
  readonly wrapper: HTMLDivElement;
  readonly playButton: HTMLButtonElement;

  readonly #stage: HTMLDivElement;
  readonly #canvas = document.createElement("canvas");
  readonly #ctx: CanvasRenderingContext2D;
  readonly #listeners = new Map<keyof PlayerEventMap, Set<Listener<never>>>();

  #video!: HTMLVideoElement;
  #prompt: HTMLDivElement | null = null;
  #generation = 0;
  #playedMs = 0;
  #lastFrame = performance.now();
  #nextPauseSource: PauseSource | null = null;
  #nextPlaySource: PlaySource | null = null;

  constructor(host: HTMLElement) {
    this.wrapper = document.createElement("div");
    this.wrapper.className = "html5-video-player";
    this.wrapper.tabIndex = 0;
    this.wrapper.dataset.testid = "player";

    this.#stage = document.createElement("div");
    this.#stage.className = "player-stage";

    this.playButton = document.createElement("button");
    this.playButton.className = "ytp-play-button";
    this.playButton.type = "button";
    this.playButton.dataset.testid = "play-button";

    // The widget adds its on/off button here, like next to YouTube's captions and settings.
    const rightControls = document.createElement("div");
    rightControls.className = "ytp-right-controls";
    rightControls.dataset.testid = "right-controls";

    const controls = document.createElement("div");
    controls.className = "player-controls";
    controls.append(this.playButton, rightControls);

    this.wrapper.append(this.#stage, controls);
    host.append(this.wrapper);

    this.#canvas.width = WIDTH;
    this.#canvas.height = HEIGHT;
    this.#ctx = this.#canvas.getContext("2d")!;
    this.#canvas.className = "player-picture";
    this.#stage.append(this.#canvas);

    this.#mountVideo();
    this.#bindUserControls();
    requestAnimationFrame(this.#draw);
  }

  get video(): HTMLVideoElement {
    return this.#video;
  }

  get paused(): boolean {
    return this.#video.paused;
  }

  get promptOpen(): boolean {
    return this.#prompt !== null;
  }

  on<K extends keyof PlayerEventMap>(type: K, listener: Listener<K>): void {
    let set = this.#listeners.get(type);
    if (!set) this.#listeners.set(type, (set = new Set()));
    set.add(listener as Listener<never>);
  }

  async play(source: PlaySource = "user"): Promise<void> {
    this.#nextPlaySource = source;
    try {
      await this.#video.play();
    } catch (error) {
      this.#nextPlaySource = null;
      this.#emit("play-refused", { source, error: String(error) });
      throw error;
    }
  }

  /** Pauses as if the user did it: focus lands on the player, like a click would. */
  userPause(): void {
    this.wrapper.focus();
    this.#pause("user");
  }

  /** Pauses without any prompt, e.g. another tab grabbing audio focus or an embed API call. */
  externalPause(): void {
    this.#pause("external");
  }

  /** Pauses from the Media Session handler: a headset button, a media key or the OS media panel. */
  mediaSessionPause(): void {
    this.#pause("media-session");
  }

  /** YouTube's idle check: pause and show "Video paused. Continue watching?". */
  showPrompt(): void {
    if (this.#prompt) return;

    const prompt = document.createElement("div");
    prompt.className = "player-prompt";
    prompt.setAttribute("role", "dialog");
    prompt.setAttribute("aria-modal", "true");
    prompt.dataset.testid = "prompt";

    const message = document.createElement("p");
    message.textContent = "Video paused. Continue watching?";

    // YouTube's structure. The label is left out on purpose: YouTube translates
    // it, so the widget must find the button by structure alone.
    const dialog = document.createElement("yt-confirm-dialog-renderer");
    const confirm = document.createElement("div");
    confirm.id = "confirm-button";
    const yes = document.createElement("button");
    yes.type = "button";
    yes.textContent = "Yes";
    yes.addEventListener("click", (event) => this.#confirmPrompt(event.isTrusted));
    confirm.append(yes);
    dialog.append(message, confirm);

    prompt.append(dialog);
    this.wrapper.append(prompt);
    this.#prompt = prompt;

    this.#emit("prompt-shown", {});
    this.#pause("prompt");
    // Like a modal, the dialog takes focus away from the player.
    yes.focus();
  }

  /** Replaces the `<video>` element, as YouTube does on in-app navigation. */
  swapVideo(): void {
    const wasPlaying = !this.#video.paused;

    this.#video.remove();
    this.#mountVideo();
    this.#emit("video-swapped", { generation: this.#generation });

    // A refusal is reported through "play-refused" (the log shows it), not thrown.
    if (wasPlaying) this.play("user").catch(() => {});
  }

  #pause(source: PauseSource): void {
    if (this.#video.paused) return;

    this.#nextPauseSource = source;
    this.#video.pause();
  }

  #confirmPrompt(byUser: boolean): void {
    this.#prompt?.remove();
    this.#prompt = null;
    this.#emit("prompt-confirmed", { by: byUser ? "user" : "widget" });

    // A refused play (e.g. in a background tab) is left to the widget to retry.
    if (this.#video.paused) this.play("prompt-confirm").catch(() => {});
  }

  #mountVideo(): void {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.loop = true;
    video.src = MEDIA_URL;
    video.dataset.testid = "video";
    video.dataset.generation = String(++this.#generation);

    // A swapped-out element still fires (it pauses when removed): only the current one counts.
    video.addEventListener("play", () => {
      if (video !== this.#video) return;
      this.#emit("play", { source: this.#nextPlaySource ?? "widget" });
      this.#nextPlaySource = null;
      this.#syncState();
    });
    video.addEventListener("pause", () => {
      if (video !== this.#video) return;
      this.#emit("pause", { source: this.#nextPauseSource ?? "unknown" });
      this.#nextPauseSource = null;
      this.#syncState();
    });

    this.#video = video;
    this.#stage.prepend(video);
    this.#syncState();
  }

  #bindUserControls(): void {
    this.playButton.addEventListener("click", () => this.#toggleByUser());
    this.#stage.addEventListener("click", () => this.#toggleByUser());
    this.wrapper.addEventListener("keydown", (event) => {
      if (event.code !== "Space" || event.target !== this.wrapper) return;

      event.preventDefault();
      this.#toggleByUser();
    });
  }

  #toggleByUser(): void {
    if (this.#video.paused) {
      void this.play("user");
    } else {
      this.#pause("user");
    }
  }

  #syncState(): void {
    const state = this.#video.paused ? "paused" : "playing";

    this.wrapper.dataset.state = state;
    this.playButton.textContent = this.#video.paused ? "▶" : "❚❚";
    this.playButton.setAttribute("aria-label", this.#video.paused ? "Play" : "Pause");
  }

  #draw = (now: number): void => {
    // The first frame's timestamp can precede `#lastFrame`, set in the constructor.
    const delta = Math.max(0, now - this.#lastFrame);
    this.#lastFrame = now;
    if (!this.#video.paused) this.#playedMs += delta;

    const ctx = this.#ctx;
    const seconds = this.#playedMs / 1000;
    const hue = (seconds * 12) % 360;

    const gradient = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    gradient.addColorStop(0, `hsl(${hue} 70% 22%)`);
    gradient.addColorStop(1, `hsl(${(hue + 60) % 360} 70% 12%)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // A ball bouncing across the frame makes playback (and freezes) obvious.
    const x = WIDTH / 2 + Math.sin(seconds * 1.6) * (WIDTH / 2 - 40);
    const y = HEIGHT / 2 + Math.cos(seconds * 2.3) * (HEIGHT / 2 - 60);
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fillStyle = `hsl(${(hue + 180) % 360} 90% 65%)`;
    ctx.fill();

    ctx.fillStyle = "#ffffff";
    ctx.font = "600 56px ui-monospace, Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText(formatPlayed(seconds), WIDTH / 2, HEIGHT / 2 + 18);
    if (!STORE_PICTURE) {
      ctx.font = "16px system-ui, sans-serif";
      ctx.globalAlpha = 0.7;
      ctx.fillText(`Fake stream · video #${this.#generation}`, WIDTH / 2, HEIGHT - 24);
      ctx.globalAlpha = 1;
    }

    this.#scheduleDraw();
  };

  #scheduleDraw(): void {
    if (FRAME_INTERVAL_MS > 0) {
      setTimeout(() => requestAnimationFrame(this.#draw), FRAME_INTERVAL_MS);
    } else {
      requestAnimationFrame(this.#draw);
    }
  }

  #emit<K extends keyof PlayerEventMap>(type: K, detail: PlayerEventMap[K]): void {
    for (const listener of this.#listeners.get(type) ?? []) {
      (listener as Listener<K>)(detail);
    }
  }
}

function formatPlayed(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.floor(totalSeconds % 60);
  const tenths = Math.floor((totalSeconds * 10) % 10);

  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${tenths}`;
}
