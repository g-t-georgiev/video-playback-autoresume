import { describe, expect, it } from "vite-plus/test";
import { renderTable } from "./table";

describe("renderTable", () => {
  it("uses every key as a column, leaving missing values empty", () => {
    const table = renderTable([
      { scenario: "a", total: 1 },
      { scenario: "b", native: 2 },
    ]);

    const text = (selector: string) =>
      [...table.querySelectorAll(selector)].map((cell) => cell.textContent);
    expect(text("th")).toEqual(["scenario", "total", "native"]);
    expect(text("tbody td")).toEqual(["a", "1", "", "b", "", "2"]);
  });

  it("says so when there's nothing", () => {
    expect(renderTable([]).textContent).toBe("Nothing recorded yet.");
  });
});
