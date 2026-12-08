# @vpa/lint

Custom [Oxlint](https://oxc.rs/docs/guide/usage/linter) rules for this repository, loaded as a JS
plugin by the `lint` block of the root `vite.config.ts`.

| Rule                    | Enforces                                                                   |
| ----------------------- | -------------------------------------------------------------------------- |
| `project/double-quotes` | Double-quoted strings; single quotes only to avoid escaping a `"`. Fixable |

Tests use Oxlint's `RuleTester`: `bun run test` here, or from the root for every package.
