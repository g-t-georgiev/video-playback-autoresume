import { describe, expect, it } from "vite-plus/test";
import {
  nextVersion,
  parseCommit,
  prependSection,
  prereleaseVersion,
  releasable,
  renderSection,
  sectionFor,
  suggestedBump,
  userFacing,
  type Change,
} from "./changelog";

const REPO = "https://github.com/owner/repo";
const commit = (subject: string, body = "", hash = "abcdef1234567890") => ({ hash, subject, body });

describe("nextVersion", () => {
  it("bumps each part and resets the lower ones", () => {
    expect(nextVersion("1.4.2", "patch")).toBe("1.4.3");
    expect(nextVersion("1.4.2", "minor")).toBe("1.5.0");
    expect(nextVersion("1.4.2", "major")).toBe("2.0.0");
  });

  it("takes an exact version only if it's higher", () => {
    expect(nextVersion("1.4.2", "1.10.0")).toBe("1.10.0");
    expect(() => nextVersion("1.4.2", "1.4.2")).toThrow("not higher");
    expect(() => nextVersion("1.4.2", "1.3.9")).toThrow("not higher");
    expect(() => nextVersion("1.4.2", "v2")).toThrow("Not a version");
  });
});

describe("parseCommit", () => {
  it("reads type, scope, description and the squash-merge PR number", () => {
    expect(parseCommit(commit("fix(autoresume): ended videos (#26)"))).toEqual({
      type: "fix",
      scope: "autoresume",
      description: "ended videos",
      breaking: false,
      pr: 26,
      hash: "abcdef1234567890",
    });
  });

  it("marks breaking changes from `!` or a BREAKING CHANGE footer", () => {
    expect(parseCommit(commit("feat!: drop Safari 15"))?.breaking).toBe(true);
    expect(
      parseCommit(commit("feat: new API", "Body.\n\nBREAKING CHANGE: old API gone"))?.breaking,
    ).toBe(true);
  });

  it("skips subjects that aren't Conventional Commits", () => {
    expect(parseCommit(commit("Merge branch 'x' into dev"))).toBeUndefined();
    expect(parseCommit(commit("Initial commit"))).toBeUndefined();
  });
});

describe("userFacing", () => {
  const changes = [
    "fix(autoresume): ended videos (#26)",
    "fix(ci): faster runs",
    "feat(demo): modern controls",
    "fix(autoresume): Ended videos",
    "feat(media-probe): tags",
    "feat: dark mode",
  ].map((subject, i) => parseCommit(commit(subject, "", `${i}`))!);

  it("leaves out internal scopes and lists each change once", () => {
    expect(userFacing(changes).map((change) => change.description)).toEqual([
      "ended videos",
      "modern controls",
      "tags",
      "dark mode",
    ]);
  });

  it("leaves out the hidden scopes, e.g. another product's", () => {
    expect(
      userFacing(changes, ["demo", "media-probe"]).map((change) => change.description),
    ).toEqual(["ended videos", "dark mode"]);
    expect(userFacing(changes, ["autoresume"]).map((change) => change.description)).toEqual([
      "modern controls",
      "tags",
      "dark mode",
    ]);
  });
});

describe("suggestedBump", () => {
  const change = (type: string, breaking = false) => ({ type, breaking }) as Change;

  it("is major for a breaking change, minor for a feature, else patch", () => {
    expect(suggestedBump([change("fix"), change("feat", true)])).toBe("major");
    expect(suggestedBump([change("fix"), change("feat")])).toBe("minor");
    expect(suggestedBump([change("fix"), change("ci")])).toBe("patch");
  });
});

describe("renderSection", () => {
  const changes = [
    "feat(demo): modern controls (#29)",
    "ci: spend fewer minutes (#28)",
    "fix(autoresume): ended videos (#26)",
    "feat!: new settings format",
    "perf: faster lookup",
  ].map((subject, i) => parseCommit(commit(subject, "", `${i}`.repeat(40)))!);

  it("groups user-facing changes and links PRs, or commits without one", () => {
    expect(
      renderSection(changes, {
        version: "1.1.0",
        previous: "1.0.0",
        date: "2026-12-08",
        repoUrl: REPO,
      }),
    ).toBe(
      [
        `## [1.1.0](${REPO}/compare/v1.0.0...v1.1.0) - 2026-12-08`,
        "",
        "### Breaking changes",
        "",
        `- new settings format ([3333333](${REPO}/commit/${"3".repeat(40)}))`,
        "",
        "### Features",
        "",
        `- **demo:** modern controls ([#29](${REPO}/pull/29))`,
        "",
        "### Fixes",
        "",
        `- **autoresume:** ended videos ([#26](${REPO}/pull/26))`,
        "",
        "### Performance",
        "",
        `- faster lookup ([4444444](${REPO}/commit/${"4".repeat(40)}))`,
        "",
      ].join("\n"),
    );
  });

  it("has no compare link for a first release, and says when nothing user-facing changed", () => {
    expect(
      renderSection([changes[1]!], { version: "1.0.0", date: "2026-12-08", repoUrl: REPO }),
    ).toBe("## 1.0.0 - 2026-12-08\n\nMaintenance only: no user-facing changes.\n");
  });

  it("compares the product's own tags", () => {
    const section = renderSection([changes[2]!], {
      version: "0.2.0",
      previous: "0.1.0",
      date: "2026-12-08",
      repoUrl: REPO,
      tagPrefix: "media-probe-v",
    });
    expect(section.split("\n")[0]).toBe(
      `## [0.2.0](${REPO}/compare/media-probe-v0.1.0...media-probe-v0.2.0) - 2026-12-08`,
    );
  });
});

describe("releasable", () => {
  const changes = (...subjects: string[]) =>
    subjects.map((subject) => parseCommit(commit(subject))!);

  it("needs a change the notes would list", () => {
    expect(releasable(changes("ci(safari): new form", "docs: readme", "refactor: tidy"))).toBe(
      false,
    );
    expect(releasable(changes("docs: readme", "fix: a bug"))).toBe(true);
    expect(releasable(changes("perf: faster"))).toBe(true);
    expect(releasable(changes("refactor!: new API"))).toBe(true);
    expect(releasable([])).toBe(false);
  });
});

describe("prereleaseVersion", () => {
  it("numbers the pre-releases of a version from 1", () => {
    expect(prereleaseVersion("1.1.0", [])).toBe("1.1.0-dev.1");
    expect(prereleaseVersion("1.1.0", ["1.1.0-dev.1", "1.1.0-dev.3", "1.0.2-dev.7"])).toBe(
      "1.1.0-dev.4",
    );
    expect(prereleaseVersion("1.1.0", ["1.1.0-dev.x"])).toBe("1.1.0-dev.1");
  });
});

describe("CHANGELOG.md", () => {
  const first = "## 1.0.0 - 2026-12-01\n\n### Fixes\n\n- one\n";
  const second = "## [1.1.0](x) - 2026-12-08\n\n### Features\n\n- two\n";

  const intro = "All notable changes.\nTagged vX.Y.Z.";

  it("starts a new changelog and puts later sections on top", () => {
    const created = prependSection(undefined, first, intro);
    expect(created).toBe(`# Changelog\n\n${intro}\n\n${first}`);

    const updated = prependSection(created, second, "ignored: the file has an intro");
    expect(updated).toBe(`# Changelog\n\n${intro}\n\n${second}\n${first}`);
  });

  it("reads one version's section for its release notes", () => {
    const changelog = prependSection(prependSection(undefined, first), second);
    expect(sectionFor(changelog, "1.1.0")).toBe("### Features\n\n- two");
    expect(sectionFor(changelog, "1.0.0")).toBe("### Fixes\n\n- one");
    expect(sectionFor(changelog, "1.0.1")).toBeUndefined();
  });
});
