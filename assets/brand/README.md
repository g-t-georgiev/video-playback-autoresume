# Brand

<img src="icon.svg" width="128" alt="Video Playback Autoresume icon" />

**Concept**: a play triangle wrapped in a clockwise "resume" loop: playback that keeps going on
its own. The loop uses the same green as the widget's "on" switch, so the toolbar icon and the
on-page widget read as one product.

## Palette

| Role            | Color     |
| --------------- | --------- |
| Tile (top-left) | `#123d6b` |
| Tile (bottom)   | `#06203f` |
| Tile (small)    | `#0b2c52` |
| Resume loop     | `#22c55e` |
| Play glyph      | `#ffffff` |

## Masters

| File             | Used for            | Notes                                      |
| ---------------- | ------------------- | ------------------------------------------ |
| `icon.svg`       | 48 px, 128 px, docs | Gradient tile, subtle outline              |
| `icon-small.svg` | 16 px, 32 px        | Flat tile, thicker strokes for small sizes |

PNGs are not committed: `bun run build:extension` renders them into
`dist/extension/<target>/icons/` (see `build/icons.ts`). Edit the SVGs and rebuild to update every
browser package at once.
