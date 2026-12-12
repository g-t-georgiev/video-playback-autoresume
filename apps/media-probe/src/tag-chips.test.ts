import { describe, expect, it, vi } from "vite-plus/test";
import { LOCKED_TITLE, TagChips, toggledTags } from "./tag-chips";

const state = { tags: ["a", "b"], lockedTags: ["a"], tagOptions: ["a", "b", "c"] };

describe("toggledTags", () => {
  it("adds and removes tags, but never a locked one", () => {
    expect(toggledTags(state, "c")).toEqual(["a", "b", "c"]);
    expect(toggledTags(state, "b")).toEqual(["a"]);
    expect(toggledTags(state, "a")).toBeNull();
  });
});

describe("TagChips", () => {
  const chipsOf = (chips: TagChips) => [...chips.element.querySelectorAll("button")];

  it("shows each option, pressed when selected and grayed out when locked", () => {
    const chips = new TagChips(() => {});
    chips.update(state);

    expect(
      chipsOf(chips).map((chip) => [
        chip.textContent,
        chip.getAttribute("aria-pressed"),
        chip.getAttribute("aria-disabled"),
      ]),
    ).toEqual([
      ["a", "true", "true"],
      ["b", "true", "false"],
      ["c", "false", "false"],
    ]);
    expect(chipsOf(chips)[0]?.title).toBe(LOCKED_TITLE);
  });

  it("reports the new tags on a click, and ignores clicks on locked chips", () => {
    const onChange = vi.fn();
    const chips = new TagChips(onChange);
    chips.update(state);

    chipsOf(chips)[0]?.click();
    chipsOf(chips)[2]?.click();

    expect(onChange.mock.calls).toEqual([[["a", "b", "c"]]]);
  });

  it("keeps its buttons while the options stay the same", () => {
    const chips = new TagChips(() => {});
    chips.update(state);
    const [first] = chipsOf(chips);

    chips.update({ ...state, tags: [] });
    expect(chipsOf(chips)[0]).toBe(first);

    chips.update({ ...state, tagOptions: [...state.tagOptions, "d"] });
    expect(chipsOf(chips)).toHaveLength(4);
  });
});
