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

/** Scopes no product's users see: tooling and tests. */
const INTERNAL_SCOPES = ["build", "ci", "e2e", "release", "test"];

/**
 * The changes worth listing: internal scopes and `hiddenScopes` (e.g. the other
 * product's) left out, and each change once (history can hold the same commit
 * twice, e.g. when a branch was merged and also rebased).
 */
export function userFacing(changes: Change[], hiddenScopes: readonly string[] = []): Change[] {
  const hidden = new Set([...INTERNAL_SCOPES, ...hiddenScopes]);
  const seen = new Set<string>();
  return changes.filter((change) => {
    if (change.scope && hidden.has(change.scope)) return false;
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

/**
 * Whether the changes are worth a release: at least one would be listed (a breaking
 * change, feature, fix or performance gain). Docs, CI or refactors alone aren't.
 */
export function releasable(changes: Change[]): boolean {
  return changes.some((change) => SECTIONS.some(({ matches }) => matches(change)));
}

export interface SectionOptions {
  version: string;
  previous?: string;
  date: string;
  /** `https://github.com/<owner>/<repo>`, for compare, PR and commit links. */
  repoUrl: string;
  /** What comes before the version in a tag: `v` (the default) or e.g. `media-probe-v`. */
  tagPrefix?: string;
}

/** One version's CHANGELOG.md section, newest commits first as given. */
export function renderSection(changes: Change[], options: SectionOptions): string {
  const { version, previous, date, repoUrl, tagPrefix = "v" } = options;
  const heading = previous
    ? `## [${version}](${repoUrl}/compare/${tagPrefix}${previous}...${tagPrefix}${version}) - ${date}`
    : `## ${version} - ${date}`;

  return `${heading}\n\n${renderNotes(changes, repoUrl)}\n`;
}

/** The changes grouped under headings: a section's body, and a GitHub Release's notes. */
export function renderNotes(changes: Change[], repoUrl: string): string {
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

  return groups.length ? groups.join("\n\n") : "Maintenance only: no user-facing changes.";
}

const TITLE = "# Changelog";

/**
 * CHANGELOG.md with `section` added on top of the existing ones (or a new file).
 * `intro` is the paragraph under the title: kept from the file, so it's only needed for a new one.
 */
export function prependSection(changelog: string | undefined, section: string, intro = ""): string {
  const first = changelog?.indexOf("\n## ") ?? -1;
  const head =
    first === -1 ? `${TITLE}\n\n${intro}`.trimEnd() : changelog!.slice(0, first).trimEnd();
  const sections = first === -1 ? "" : changelog!.slice(first + 1);
  return `${head}\n\n${section}${sections ? `\n${sections}` : ""}`.trimEnd() + "\n";
}

/**
 * The next pre-release of `version`: `X.Y.Z-dev.N`, one past the highest N among
 * `existing` (versions already pre-released, e.g. read from tags).
 */
export function prereleaseVersion(version: string, existing: readonly string[]): string {
  const prefix = `${version}-dev.`;
  const highest = Math.max(
    0,
    ...existing
      .filter((other) => other.startsWith(prefix))
      .map((other) => Number(other.slice(prefix.length)))
      .filter(Number.isInteger),
  );
  return `${prefix}${highest + 1}`;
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
