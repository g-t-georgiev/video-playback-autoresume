import { describe, expect, it } from "vite-plus/test";
import { injectionResult } from "./injection";

describe("injectionResult", () => {
  it("unwraps the spec's `{ result }` (Chromium, Firefox)", () => {
    expect(injectionResult({ result: { total: 3 } })).toEqual({ total: 3 });
    // Chromium leaves `result` out when the function returned nothing.
    expect(injectionResult({ frameId: 0, documentId: "d" })).toBeUndefined();
  });

  it("takes a bare value as the result (Safari, as reported)", () => {
    expect(injectionResult({ total: 3, summary: [] })).toEqual({ total: 3, summary: [] });
    expect(injectionResult("[]")).toBe("[]");
    expect(injectionResult(null)).toBeNull();
    expect(injectionResult(undefined)).toBeUndefined();
  });
});
