import type { Snapshot } from "./probe";

export type TagState = Pick<Snapshot, "tags" | "lockedTags" | "tagOptions">;

export const LOCKED_TITLE = "The recording started with this tag: stop it to change its tags.";

/** The tags after clicking `tag`'s chip, or `null` if it's locked (a tag the recording started with). */
export function toggledTags({ tags, lockedTags }: TagState, tag: string): string[] | null {
  if (lockedTags.includes(tag)) return null;
  return tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
}

/**
 * Toggleable tag chips, for the panel and the popup: one per tag option,
 * pressed when selected, grayed out and locked when the running recording
 * started with it.
 */
export class TagChips {
  readonly element = document.createElement("div");
  #state: TagState = { tags: [], lockedTags: [], tagOptions: [] };
  #options = "";

  /** `onChange` gets the new tags when a chip is clicked. */
  constructor(private readonly onChange: (tags: string[]) => void) {
    this.element.className = "chips";
    this.element.setAttribute("role", "group");
    this.element.setAttribute("aria-label", "Tags");
  }

  update(state: TagState): void {
    this.#state = state;
    const options = state.tagOptions.join("\n");
    if (options !== this.#options) {
      this.#options = options;
      this.element.replaceChildren(...state.tagOptions.map((tag) => this.#chip(tag)));
    }

    for (const chip of this.element.querySelectorAll("button")) {
      const tag = chip.dataset.tag ?? "";
      const locked = state.lockedTags.includes(tag);
      chip.setAttribute("aria-pressed", String(state.tags.includes(tag)));
      chip.setAttribute("aria-disabled", String(locked));
      chip.title = locked ? LOCKED_TITLE : "";
    }
  }

  #chip(tag: string): HTMLButtonElement {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = tag;
    chip.dataset.tag = tag;
    chip.addEventListener("click", () => {
      const tags = toggledTags(this.#state, tag);
      if (tags) this.onChange(tags);
    });
    return chip;
  }
}
