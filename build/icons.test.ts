// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { ICON_SIZES, iconPath, manifestIcons, renderIcons } from "./icons";
import { createManifest, extensionTargets } from "./manifest";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Reads width/height from the PNG IHDR chunk. */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

describe("renderIcons", () => {
  const icons = renderIcons();

  it.each(ICON_SIZES)("renders a %ipx square PNG", (size) => {
    const png = icons.get(size)!;

    expect([...png.subarray(0, 8)]).toEqual(PNG_SIGNATURE);
    expect(pngSize(png)).toEqual({ width: size, height: size });
  });
});

describe("manifest icons", () => {
  it("maps every size to its PNG path", () => {
    expect(manifestIcons()).toEqual({
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png",
      "48": "icons/icon-48.png",
      "128": "icons/icon-128.png",
    });
  });

  it.each(extensionTargets)("are declared in the %s manifest", (target) => {
    expect(createManifest(target).icons).toEqual(manifestIcons());
    expect(iconPath(128)).toBe("icons/icon-128.png");
  });
});
