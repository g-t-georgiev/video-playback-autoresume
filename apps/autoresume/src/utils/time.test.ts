import { describe, expect, it } from "vite-plus/test";
import { formatClock } from "./time";

describe("formatClock", () => {
  it("formats hours and minutes with zero padding", () => {
    expect(formatClock(new Date(2026, 0, 1, 7, 5))).toBe("07:05");
    expect(formatClock(new Date(2026, 0, 1, 23, 59))).toBe("23:59");
  });

  it("returns a placeholder when no date is given", () => {
    expect(formatClock(null)).toBe("--:--");
  });
});
