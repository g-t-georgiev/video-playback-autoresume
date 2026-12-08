export type Counter = "pauses" | "prompts" | "autoResumes" | "widgetConfirms";

export type LogTone = "info" | "warn" | "good";

/** Timestamped event list plus counters, rendered into existing demo markup. */
export class EventLog {
  readonly #counts: Record<Counter, number> = {
    pauses: 0,
    prompts: 0,
    autoResumes: 0,
    widgetConfirms: 0,
  };

  constructor(
    private readonly list: HTMLOListElement,
    private readonly counters: Record<Counter, HTMLElement>,
  ) {
    this.#render();
  }

  add(message: string, tone: LogTone = "info"): void {
    const item = document.createElement("li");
    item.className = `log-${tone}`;

    const time = document.createElement("time");
    time.textContent = new Date().toLocaleTimeString([], { hour12: false });

    item.append(time, ` ${message}`);
    this.list.prepend(item);

    while (this.list.children.length > 200) this.list.lastElementChild?.remove();
  }

  count(counter: Counter): void {
    this.#counts[counter]++;
    this.#render();
  }

  clear(): void {
    this.list.replaceChildren();
    for (const key of Object.keys(this.#counts) as Counter[]) this.#counts[key] = 0;
    this.#render();
  }

  #render(): void {
    for (const [key, element] of Object.entries(this.counters) as [Counter, HTMLElement][]) {
      element.textContent = String(this.#counts[key]);
    }
  }
}
