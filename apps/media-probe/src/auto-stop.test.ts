import { describe, expect, it, vi } from "vite-plus/test";
import { AUTO_STOP_CHOICES, AutoStopSelect } from "./auto-stop";

describe("AutoStopSelect", () => {
  it("offers no auto stop and a few idle times", () => {
    const select = new AutoStopSelect(() => {});

    expect([...select.element.options].map((o) => o.value)).toEqual(
      AUTO_STOP_CHOICES.map((m) => (m === null ? "" : String(m))),
    );
  });

  it("reports the chosen minutes, or null", () => {
    const onChange = vi.fn();
    const select = new AutoStopSelect(onChange);

    for (const value of ["15", ""]) {
      select.element.value = value;
      select.element.dispatchEvent(new Event("change"));
    }

    expect(onChange.mock.calls).toEqual([[15], [null]]);
  });

  it("shows the current setting, even one set from the console", () => {
    const select = new AutoStopSelect(() => {});

    select.update(5);
    expect(select.element.value).toBe("5");
    select.update(42);
    expect(select.element.value).toBe("42");
    select.update(null);
    expect(select.element.value).toBe("");
  });
});
