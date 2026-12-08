/**
 * Pure helpers for releases: semver bumps, parsing Conventional Commits, and
 * rendering and reading CHANGELOG.md sections. `release.ts` does the git and
 * file work around them.
 */

export type Bump = "major" | "minor" | "patch";

export interface Commit {
  hash: string;
  subject: string;
  body: string;
}

export interface Change {
  type: string;
  scope?: string;
  description: string;
  breaking: boolean;
  pr?: number;
  hash: string;
}

const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;

/** The next version: a bump of `current`, or an exact `X.Y.Z` that must be higher. */
export function nextVersion(current: string, to: string): string {
  const parse = (version: string) => {
    const match = SEMVER.exec(version);
    if (!match) throw new Error(`Not a version (X.Y.Z): ${version}`);
    return match.slice(1).map(Number) as [number, number, number];
  };
  const [major, minor, patch] = parse(current);

  if (to === "major") return `${major + 1}.0.0`;
  if (to === "minor") return `${major}.${minor + 1}.0`;
  if (to === "patch") return `${major}.${minor}.${patch + 1}`;

  const difference = parse(to)
    .map((part, i) => part - [major, minor, patch][i]!)
    .find((d) => d !== 0);
  if (!difference || difference < 0) throw new Error(`${to} is not higher than ${current}`);
  return to;
}

const HEADER = /^(?<type>[a-z]+)(?:\((?<scope>[^)]+)\))?(?<bang>!)?: (?<description>.+)$/;
const PR_SUFFIX = / \(#(\d+)\)$/;

/** A Conventional Commit, or `undefined` for any other subject (merges, "Initial commit"). */
export function parseCommit({ hash, subject, body }: Commit): Change | undefined {
  const match = HEADER.exec(subject.trim());
  if (!match?.groups) return undefined;
  const { type, scope, bang, description } = match.groups as Record<string, string | undefined>;
  const pr = PR_SUFFIX.exec(description!);
  return {
    type: type!,
    scope,
    description: pr ? description!.slice(0, pr.index) : description!,
    breaking: Boolean(bang) || /^BREAKING[ -]CHANGE: /m.test(body),
    pr: pr ? Number(pr[1]) : undefined,
    hash,
  };
}

/** Scopes users never see: tooling, tests, the demo page and the unreleased media probe. */
const INTERNAL_SCOPES = new Set(["build", "ci", "demo", "e2e", "media-probe", "release", "test"]);

/**
 * The changes worth listing: internal scopes left out, and each change once (history
 * can hold the same commit twice, e.g. when a branch was merged and also rebased).
 */
export function userFacing(changes: Change[]): Change[] {
  const seen = new Set<string>();
  return changes.filter((change) => {
    if (change.scope && INTERNAL_SCOPES.has(change.scope)) return false;
    const key = `${change.type}|${change.scope ?? ""}|${change.description.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** The bump the changes call for: major for a breaking change, minor for a feature, else patch. */
export function suggestedBump(changes: Change[]): Bump {
  if (changes.some((change) => change.breaking)) return "major";
  if (changes.some((change) => change.type === "feat")) return "minor";
  return "patch";
}

/** What users see, in order. Other types (test, ci, chore, docs, refactor…) stay out. */
const SECTIONS: { title: string; matches: (change: Change) => boolean }[] = [
  { title: "Breaking changes", matches: (change) => change.breaking },
  { title: "Features", matches: (change) => !change.breaking && change.type === "feat" },
  { title: "Fixes", matches: (change) => !change.breaking && change.type === "fix" },
  { title: "Performance", matches: (change) => !change.breaking && change.type === "perf" },
];

export interface SectionOptions {
  version: string;
  previous?: string;
  date: string;
  /** `https://github.com/<owner>/<repo>`, for compare, PR and commit links. */
  repoUrl: string;
}

/** One version's CHANGELOG.md section, newest commits first as given. */
export function renderSection(changes: Change[], options: SectionOptions): string {
  const { version, previous, date, repoUrl } = options;
  const heading = previous
    ? `## [${version}](${repoUrl}/compare/v${previous}...v${version}) - ${date}`
    : `## ${version} - ${date}`;

  const groups = SECTIONS.map(({ title, matches }) => {
    const items = changes.filter(matches).map((change) => {
      const scope = change.scope ? `**${change.scope}:** ` : "";
      const link = change.pr
        ? `[#${change.pr}](${repoUrl}/pull/${change.pr})`
        : `[${change.hash.slice(0, 7)}](${repoUrl}/commit/${change.hash})`;
      return `- ${scope}${change.description} (${link})`;
    });
    return items.length ? `### ${title}\n\n${items.join("\n")}` : "";
  }).filter(Boolean);

  const body = groups.length ? groups.join("\n\n") : "Maintenance only: no user-facing changes.";
  return `${heading}\n\n${body}\n`;
}

const TITLE = "# Changelog";
const INTRO =
  "All notable changes to Video Playback Autoresume. Versions follow [Semantic Versioning](https://semver.org);\n" +
  "each one is tagged `vX.Y.Z` and published as a GitHub Release.";

/** CHANGELOG.md with `section` added on top of the existing ones (or a new file). */
export function prependSection(changelog: string | undefined, section: string): string {
  const first = changelog?.indexOf("\n## ") ?? -1;
  const sections = first === -1 ? "" : changelog!.slice(first + 1);
  return `${TITLE}\n\n${INTRO}\n\n${section}${sections ? `\n${sections}` : ""}`.trimEnd() + "\n";
}

/** The body of `version`'s section (no heading), for its GitHub Release notes. */
export function sectionFor(changelog: string, version: string): string | undefined {
  const lines = changelog.split("\n");
  const start = lines.findIndex((line) => headingVersion(line) === version);
  if (start === -1) return undefined;
  const end = lines.findIndex((line, i) => i > start && line.startsWith("## "));
  return lines
    .slice(start + 1, end === -1 ? undefined : end)
    .join("\n")
    .trim();
}

function headingVersion(line: string): string | undefined {
  return /^## \[?(\d+\.\d+\.\d+)\]?/.exec(line)?.[1];
}
