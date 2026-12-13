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

/**
 * Loading the system fonts takes resvg about half a second per icon on a warm
 * machine, and much longer on a cold one, and the icons draw no text. A
 * master with text would render it blank, so reject those instead.
 */
const RESVG_OPTIONS = { font: { loadSystemFonts: false } } as const;

function readMaster(path: string): Buffer {
  const svg = readFileSync(path);
  if (/<text[\s>]/.test(svg.toString("utf8"))) {
    throw new Error(`${path} has <text>, which icons render without fonts. Convert it to paths.`);
  }
  return svg;
}

/** Rasterizes the SVG masters into PNGs, keyed by size. */
export function renderIcons(masters: IconMasters): Map<IconSize, Uint8Array> {
  const svgs = { small: readMaster(masters.small), large: readMaster(masters.large) };

  return new Map(
    ICON_SIZES.map((size) => {
      const svg = size <= SMALL_ICON_MAX ? svgs.small : svgs.large;
      const options = { ...RESVG_OPTIONS, fitTo: { mode: "width", value: size } } as const;
      const png = new Resvg(svg, options).render().asPng();
      return [size, new Uint8Array(png)];
    }),
  );
}
