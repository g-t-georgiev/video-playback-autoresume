// @vitest-environment node
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { ICON_SIZES, iconPath, manifestIcons, renderIcons } from "./icons.ts";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const fixture = fileURLToPath(new URL("fixtures/icon.svg", import.meta.url));

/** Reads width/height from the PNG IHDR chunk. */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("renderIcons", () => {
  const icons = renderIcons({ small: fixture, large: fixture });

  it.each(ICON_SIZES)("renders a %ipx square PNG", (size) => {
    const png = icons.get(size)!;

    expect([...png.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    expect(pngSize(png)).toEqual({ width: size, height: size });
  });

  it("rejects a master with text, which would render blank without fonts", () => {
    const withText = join(mkdtempSync(join(tmpdir(), "icons-")), "text.svg");
    writeFileSync(
      withText,
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><text y="12">A</text></svg>',
    );

    expect(() => renderIcons({ small: withText, large: fixture })).toThrow(/has <text>/);
  });
});

describe("manifestIcons", () => {
  it("maps every size to its PNG path", () => {
    expect(manifestIcons()).toEqual({
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png",
    });
    expect(iconPath(128)).toBe("icons/icon-128.png");
  });
});
