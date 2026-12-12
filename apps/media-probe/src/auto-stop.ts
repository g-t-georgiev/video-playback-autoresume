/** Minutes without activity before a recording stops on its own; `null`: never. */
export const AUTO_STOP_CHOICES = [null, 5, 15, 60] as const;

/**
 * A `<select>` for the automatic stop, for the panel and the popup. Off by
 * default: the "Continue watching?" scenario needs a recording left running
 * for hours.
 */
export class AutoStopSelect {
  readonly element = document.createElement("select");

  /** `onChange` gets the chosen minutes, or `null` for no automatic stop. */
  constructor(onChange: (minutes: number | null) => void) {
    this.element.name = "auto-stop";
    this.element.title =
      "Stop the recording after this long without play/pause, input or media keys";
    for (const minutes of AUTO_STOP_CHOICES) {
      const option = document.createElement("option");
      option.value = minutes === null ? "" : String(minutes);
      option.textContent = minutes === null ? "No auto stop" : `Auto stop: ${minutes} min idle`;
      this.element.append(option);
    }
    this.element.addEventListener("change", () =>
      onChange(this.element.value ? Number(this.element.value) : null),
    );
  }

  update(minutes: number | null): void {
    const value = minutes === null ? "" : String(minutes);
    // A value set from the console may not be one of the choices: offer it too.
    if (![...this.element.options].some((option) => option.value === value)) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = `Auto stop: ${minutes} min idle`;
      this.element.append(option);
    }
    this.element.value = value;
  }
}
