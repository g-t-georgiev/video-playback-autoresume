---
trigger: always_on
description: Quote style for TypeScript and JavaScript files.
---

# Code style: quotes

Applies to `*.ts`, `*.tsx`, `*.js`, `*.jsx`, `*.mjs`, `*.cjs`, `*.mts` and `*.cts` files.

- Use double quotes (`"`) for all string literals, imports included.
- Use single quotes only when the string contains a double quote, to avoid escaping:
  `'button[aria-label="Yes"]'`.
- Use template literals only for interpolation or multi-line strings.

This is enforced by `bun run check`: the `fmt.singleQuote: false` formatter option and the
`project/double-quotes` lint rule (`tooling/lint/plugin.ts`, registered in the root `vite.config.ts`). Run
`bun run fix` to auto-fix violations before committing.
