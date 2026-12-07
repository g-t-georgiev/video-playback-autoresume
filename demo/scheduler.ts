export interface ScheduleOptions {
  delayMs: number;
  repeat: boolean;
  run: () => void;
  /** Called with the remaining milliseconds, or `null` when the schedule ends. */
  onTick: (remainingMs: number | null) => void;
}

/** One-shot or repeating timer with a live countdown. */
export class Scheduler {
  #timer: ReturnType<typeof setTimeout> | undefined;
  #ticker: ReturnType<typeof setInterval> | undefined;
  #dueAt = 0;
  #options: ScheduleOptions | null = null;

  get active(): boolean {
    return this.#options !== null;
  }

  start(options: ScheduleOptions): void {
    this.stop();
    this.#options = options;
    this.#arm();
    this.#ticker = setInterval(() => options.onTick(Math.max(0, this.#dueAt - Date.now())), 100);
  }

  stop(): void {
    clearTimeout(this.#timer);
    clearInterval(this.#ticker);

    const options = this.#options;
    this.#options = null;
    options?.onTick(null);
  }

  #arm(): void {
    const options = this.#options;
    if (!options) return;

    this.#dueAt = Date.now() + options.delayMs;
    options.onTick(options.delayMs);
    this.#timer = setTimeout(() => {
      options.run();

      if (options.repeat) {
        this.#arm();
      } else {
        this.stop();
      }
    }, options.delayMs);
  }
}
