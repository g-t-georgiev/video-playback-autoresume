/**
 * Prepares a release on dev, or prints a version's release notes.
 *
 *   bun run release [patch|minor|major|X.Y.Z] [--dry-run]
 *     On a clean, up-to-date dev: bumps apps/autoresume/package.json (the
 *     version the scriptlet, extensions and Safari app ship with), adds the
 *     version's section to CHANGELOG.md from the Conventional Commits since the
 *     last tag, and commits both as `chore(release): vX.Y.Z`. With no argument
 *     it bumps by what the commits call for (major, minor or patch); before the
 *     first tag it releases the current version as is. Then push dev and merge
 *     it into main: CI tags vX.Y.Z and publishes the GitHub Release.
 *
 *   bun tooling/release/release.ts notes X.Y.Z
 *     Prints that version's CHANGELOG.md section (CI's release notes).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  nextVersion,
  parseCommit,
  prependSection,
  renderSection,
  sectionFor,
  suggestedBump,
  userFacing,
  type Change,
} from "./changelog";

const ROOT = resolve(import.meta.dirname, "../..");
const PACKAGE = resolve(ROOT, "apps/autoresume/package.json");
const CHANGELOG = resolve(ROOT, "CHANGELOG.md");
const RELEASE_BRANCH = "dev";

const git = (...args: string[]) =>
  execFileSync("git", args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();

function fail(message: string): never {
  console.error(`release: ${message}`);
  process.exit(1);
}

/** `https://github.com/<owner>/<repo>` from origin, whether it's an SSH or HTTPS remote. */
function repoUrl(): string {
  const remote = git("remote", "get-url", "origin");
  const match = /github\.com[:/](.+?)(?:\.git)?$/.exec(remote);
  if (!match) fail(`origin isn't a GitHub remote: ${remote}`);
  return `https://github.com/${match[1]}`;
}

function lastTag(): string | undefined {
  try {
    return git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*.[0-9]*.[0-9]*");
  } catch {
    return undefined;
  }
}

function tagExists(tag: string): boolean {
  try {
    git("rev-parse", "--verify", "--quiet", `refs/tags/${tag}`);
    return true;
  } catch {
    return false;
  }
}

/** Conventional Commits since `tag` (all of history without one), newest first. */
function changesSince(tag: string | undefined): Change[] {
  const log = git("log", "--format=%H%x1f%s%x1f%b%x1e", ...(tag ? [`${tag}..HEAD`] : []));
  return log
    .split("\x1e")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [hash = "", subject = "", body = ""] = entry.split("\x1f");
      return parseCommit({ hash, subject, body });
    })
    .filter((change): change is Change => change !== undefined);
}

function checkBranch(): void {
  const branch = git("branch", "--show-current");
  if (branch !== RELEASE_BRANCH)
    fail(`run it on ${RELEASE_BRANCH}, not ${branch || "a detached HEAD"}.`);
  if (git("status", "--porcelain"))
    fail("the working tree has changes: commit or stash them first.");
  git("fetch", "--quiet", "--tags", "origin", RELEASE_BRANCH);
  if (git("rev-parse", "HEAD") !== git("rev-parse", `origin/${RELEASE_BRANCH}`)) {
    fail(`${RELEASE_BRANCH} isn't in step with origin/${RELEASE_BRANCH}: pull or push first.`);
  }
}

function prepare(args: string[]): void {
  const dryRun = args.includes("--dry-run");
  const target = args.find((arg) => !arg.startsWith("--"));
  if (!dryRun) checkBranch();

  const pkgText = readFileSync(PACKAGE, "utf8");
  const current = (JSON.parse(pkgText) as { version: string }).version;
  const tag = lastTag();
  const changes = userFacing(changesSince(tag));
  if (tag && changes.length === 0 && !target) fail(`nothing to release since ${tag}.`);

  // The first release ships the version the package already has, unless told otherwise.
  const version =
    !tag && !target ? current : nextVersion(current, target ?? suggestedBump(changes));
  const previous = tag?.slice(1);
  if (tagExists(`v${version}`)) fail(`v${version} is already tagged.`);

  const date = new Date().toISOString().slice(0, 10);
  const section = renderSection(changes, { version, previous, date, repoUrl: repoUrl() });

  console.log(`${current} → ${version}${tag ? ` (changes since ${tag})` : " (first release)"}\n`);
  console.log(section);
  if (dryRun) {
    console.log("Dry run: nothing written.");
    return;
  }

  writeFileSync(PACKAGE, pkgText.replace(`"version": "${current}"`, `"version": "${version}"`));
  const changelog = existsSync(CHANGELOG) ? readFileSync(CHANGELOG, "utf8") : undefined;
  writeFileSync(CHANGELOG, prependSection(changelog, section));
  git("add", PACKAGE, CHANGELOG);
  git("commit", "--quiet", "-m", `chore(release): v${version}`);

  console.log(`Committed chore(release): v${version} on ${RELEASE_BRANCH}. Next:`);
  console.log(`  git push origin ${RELEASE_BRANCH}`);
  console.log(`  gh pr create --base main --head ${RELEASE_BRANCH} --title "Release v${version}"`);
  console.log("Merging it into main tags the version and publishes the GitHub Release.");
}

function notes(version: string | undefined): void {
  if (!version) fail("usage: release.ts notes X.Y.Z");
  const section = existsSync(CHANGELOG)
    ? sectionFor(readFileSync(CHANGELOG, "utf8"), version)
    : undefined;
  if (section === undefined) fail(`CHANGELOG.md has no section for ${version}.`);
  console.log(section);
}

const [command, ...rest] = process.argv.slice(2);
if (command === "notes") notes(rest[0]);
else prepare(process.argv.slice(2));
