import { describe, it } from "vite-plus/test";
import { RuleTester } from "vite-plus/lint/plugins-dev";
import { doubleQuotes } from "./plugin";

RuleTester.describe = describe;
RuleTester.it = it;

new RuleTester().run("double-quotes", doubleQuotes, {
  valid: [
    'const a = "double";',
    "const b = `template ${a}`;",
    // Single quotes are fine when they avoid escaping a double quote.
    `const c = 'button[aria-label="Yes"]';`,
    'import x from "./module";',
    "const d = 42;",
  ],
  invalid: [
    {
      code: "const a = 'single';",
      output: 'const a = "single";',
      errors: [{ messageId: "useDoubleQuotes" }],
    },
    {
      code: "import x from './module';",
      output: 'import x from "./module";',
      errors: [{ messageId: "useDoubleQuotes" }],
    },
    {
      code: "const b = 'it\\'s';",
      output: 'const b = "it\'s";',
      errors: [{ messageId: "useDoubleQuotes" }],
    },
    {
      code: "type Mode = 'on' | 'off';",
      output: 'type Mode = "on" | "off";',
      errors: [{ messageId: "useDoubleQuotes" }, { messageId: "useDoubleQuotes" }],
      languageOptions: { parserOptions: { lang: "ts" } },
    },
  ],
});
