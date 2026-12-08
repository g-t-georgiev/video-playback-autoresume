import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";

/** Sizes every target ships. 16/32 come from the small master, 48/128 from the large one. */
export const ICON_SIZES = [16, 32, 48, 128] as const;
export type IconSize = (typeof ICON_SIZES)[number];

/** SVG files to rasterize: a simplified one for small sizes, and the full one. */
export interface IconMasters {
  small: string;
  large: string;
}

const SMALL_ICON_MAX = 32;

export const iconPath = (size: IconSize): string => `icons/icon-${size}.png`;

/** Manifest `icons` map, e.g. `{ "16": "icons/icon-16.png", ... }`. */
export function manifestIcons(): Record<string, string> {
  return Object.fromEntries(ICON_SIZES.map((size) => [String(size), iconPath(size)]));
}

/** Rasterizes the SVG masters into PNGs, keyed by size. */
export function renderIcons(masters: IconMasters): Map<IconSize, Uint8Array> {
  const svgs = { small: readFileSync(masters.small), large: readFileSync(masters.large) };

  return new Map(
    ICON_SIZES.map((size) => {
      const svg = size <= SMALL_ICON_MAX ? svgs.small : svgs.large;
      const png = new Resvg(svg, { fitTo: { mode: "width", value: size } }).render().asPng();
      return [size, new Uint8Array(png)];
    }),
  );
}
