import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vite-plus/test";
import pkg from "../package.json" with { type: "json" };
import { amoTexts, releaseNotes, textBlock } from "./store-text";

const CHANGELOG = `# Changelog

## [1.2.0](https://github.com/o/r/compare/v1.1.2...v1.2.0) - 2027-01-02

### Breaking changes

- **autoresume:** drop the old settings key ([#60](https://github.com/o/r/pull/60))

### Features

- **widget:** resume on Shorts too ([#58](https://github.com/o/r/pull/58))
- show the resume count ([abc1234](https://github.com/o/r/commit/abc1234))

### Fixes

- **autoresume:** keep the pane on screen after a resize ([#59](https://github.com/o/r/pull/59))

## [1.1.2](https://github.com/o/r/compare/v1.1.1...v1.1.2) - 2026-12-13

### Fixes

- **extension-kit:** require Firefox 140 ([#48](https://github.com/o/r/pull/48))

## 1.0.0 - 2026-12-08

### Features

- first release ([d3](https://github.com/o/r/commit/d3))
`;

test("release notes are the version's changelog entries, without scopes and links", () => {
  expect(releaseNotes(CHANGELOG, "1.2.0")).toBe(
    [
      "Changed",
      "• Drop the old settings key",
      "",
      "New",
      "• Resume on Shorts too",
      "• Show the resume count",
      "",
      "Fixed",
      "• Keep the pane on screen after a resize",
    ].join("\n"),
  );
  expect(releaseNotes(CHANGELOG, "1.1.2")).toBe("Fixed\n• Require Firefox 140");
  expect(releaseNotes(CHANGELOG, "1.0.0")).toBe("New\n• First release");
  expect(() => releaseNotes(CHANGELOG, "1.1.1")).toThrow(/no entry/);
  expect(() => releaseNotes(CHANGELOG, "1.1")).toThrow(/no entry/);
});

test("reads only the text block under its own heading", () => {
  const listing =
    "## Name\n\n```text\nAutoresume\n```\n\n## Empty\n\nNothing.\n\n## Other\n\n```text\nx\n```\n";
  expect(textBlock(listing, "Name")).toBe("Autoresume");
  expect(() => textBlock(listing, "Empty")).toThrow(/No text block/);
  expect(() => textBlock(listing, "Missing")).toThrow(/No "## Missing"/);
});

test("the privacy policy is optional", () => {
  const listing = ["## Name", "## Summary", "## Description", "## Notes to reviewer"].map(
    (heading) => `${heading}\n\n\`\`\`text\n${heading.slice(3)}\n\`\`\`\n`,
  );
  expect(amoTexts(listing.join("\n"), CHANGELOG, "1.1.2").privacyPolicy).toBeUndefined();
  const withPolicy = `${listing.join("\n")}\n## Privacy policy\n\n\`\`\`text\nNone.\n\`\`\`\n`;
  expect(amoTexts(withPolicy, CHANGELOG, "1.1.2").privacyPolicy).toBe("None.");
});

test("the real listing and changelog give every AMO text", () => {
  const root = resolve(import.meta.dirname, "../../..");
  const texts = amoTexts(
    readFileSync(resolve(root, "apps/autoresume/store/firefox-amo.md"), "utf8"),
    readFileSync(resolve(root, "CHANGELOG.md"), "utf8"),
    pkg.version,
  );
  expect(texts.name).toBe("Video Playback Autoresume");
  expect(texts.summary.length).toBeLessThanOrEqual(250);
  expect(texts.description).toContain("Privacy");
  expect(texts.privacyPolicy).toBeUndefined();
  expect(texts.approvalNotes).toContain("build:extension");
  expect(texts.releaseNotes).toMatch(/^(Changed|New|Fixed|Faster)\n• /);
});
