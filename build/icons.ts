import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";

/** Sizes every target ships. 16/32 come from the simplified master, 48/128 from the full one. */
export const ICON_SIZES = [16, 32, 48, 128] as const;
export type IconSize = (typeof ICON_SIZES)[number];

const SMALL_ICON_MAX = 32;
const brandDir = join(dirname(fileURLToPath(import.meta.url)), "../assets/brand");

export const iconPath = (size: IconSize): string => `icons/icon-${size}.png`;

/** Manifest `icons` map, e.g. `{ "16": "icons/icon-16.png", ... }`. */
export function manifestIcons(): Record<string, string> {
  return Object.fromEntries(ICON_SIZES.map((size) => [String(size), iconPath(size)]));
}

/** Rasterizes the brand SVG masters into PNGs, keyed by size. */
export function renderIcons(): Map<IconSize, Uint8Array> {
  const masters = {
    small: readFileSync(join(brandDir, "icon-small.svg")),
    large: readFileSync(join(brandDir, "icon.svg")),
  };

  return new Map(
    ICON_SIZES.map((size) => {
      const svg = size <= SMALL_ICON_MAX ? masters.small : masters.large;
      const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
      return [size, new Uint8Array(png)];
    }),
  );
}
