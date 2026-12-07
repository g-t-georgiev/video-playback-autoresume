import { definePlugin, defineRule } from "vite-plus/lint/plugins";

/**
 * Requires double-quoted string literals. Single quotes are allowed only when
 * the string itself contains a double quote, to avoid escaping
 * (e.g. `'button[aria-label="Yes"]'`). Template literals are not affected.
 * Mirrors `fmt.singleQuote: false`, so the rule also covers code the formatter skips.
 */
export const doubleQuotes = defineRule({
  meta: {
    type: "layout",
    fixable: "code",
    docs: { description: "Enforce double quotes for string literals." },
    messages: { useDoubleQuotes: "Strings must use double quotes." },
  },
  create(context) {
    return {
      Literal(node) {
        if (typeof node.value !== "string") return;

        const raw = context.sourceCode.getText(node);
        if (!raw.startsWith("'") || node.value.includes('"')) return;

        context.report({
          node,
          messageId: "useDoubleQuotes",
          fix: (fixer) => fixer.replaceText(node, toDoubleQuoted(raw)),
        });
      },
    };
  },
});

/** Re-quotes a single-quoted literal, keeping its escape sequences as written. */
function toDoubleQuoted(raw: string): string {
  const body = raw.slice(1, -1).replace(/\\'/g, "'");
  return `"${body}"`;
}

/** Project-specific lint rules, registered in vite.config.ts under the `project/` prefix. */
export default definePlugin({
  meta: { name: "project" },
  rules: { "double-quotes": doubleQuotes },
});
