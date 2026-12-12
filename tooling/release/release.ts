/**
 * Versions, changelogs and release plans for each product (see products.ts).
 * CI runs it; locally, `bun run release` previews what the next release holds.
 *
 *   bun run release
 *     For each product: the version the next merge into main releases, and its
 *     changelog section, from the Conventional Commits since its last tag that
 *     touch it. Major for a breaking change, minor for a `feat`, else patch;
 *     before a product's first tag, its current version. Writes nothing.
 *
 *   release.ts apply
 *     CI, on main: bumps each product that has changes (its package.json and
 *     changelog) and prints the plan as JSON: tags, notes files and assets to
 *     publish once CI has committed the bump and built.
 *
 *   release.ts prerelease
 *     CI, on dev: the same plan as `X.Y.Z-dev.N` pre-releases. Sets the version
 *     in package.json for the build only (CI doesn't commit it); no changelog.
 *
 *   release.ts notes <product> X.Y.Z
 *     Prints that version's changelog section, e.g. to redo a GitHub Release.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  nextVersion,
  parseCommit,
  prependSection,
  prereleaseVersion,
  releasable,
  renderNotes,
  renderSection,
  sectionFor,
  suggestedBump,
  userFacing,
  type Change,
} from "./changelog";
import { PRODUCTS, product, type Asset, type Product } from "./products";

const ROOT = resolve(import.meta.dirname, "../..");
/** Where CI's notes files go (git-ignored). */
const NOTES_DIR = resolve(ROOT, "release");

/** What CI publishes for one product. */
export interface Publication {
  product: string;
  version: string;
  tag: string;
  /** The product's tag prefix, e.g. to find its pre-releases. */
  tagPrefix: string;
  title: string;
  prerelease: boolean;
  latest: boolean;
  /** Release notes, relative to the repository root. */
  notes: string;
  assets: Asset[];
}

interface Plan {
  product: Product;
  current: string;
  version: string;
  /** The last released version, if any. */
  previous?: string;
  changes: Change[];
}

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

/** The product's last release tag reachable from HEAD; pre-releases don't count. */
function lastTag({ tagPrefix }: Product): string | undefined {
  try {
    return git(
      "describe",
      "--tags",
      "--abbrev=0",
      "--match",
      `${tagPrefix}[0-9]*.[0-9]*.[0-9]*`,
      "--exclude",
      `${tagPrefix}*-*`,
    );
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

/**
 * Conventional Commits since `tag` (all of history without one) that touch `paths`,
 * newest first. `--full-history` follows every branch of a merge, so no squashed
 * commit is skipped; merges themselves aren't Conventional Commits.
 */
function changesSince(tag: string | undefined, paths: string[]): Change[] {
  const range = tag ? [`${tag}..HEAD`] : [];
  const log = git(
    "log",
    "--full-history",
    "--no-merges",
    "--format=%H%x1f%s%x1f%b%x1e",
    ...range,
    "--",
    ...paths,
  );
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

const packagePath = (p: Product) => resolve(ROOT, p.dir, "package.json");

function readVersion(p: Product): string {
  return (JSON.parse(readFileSync(packagePath(p), "utf8")) as { version: string }).version;
}

function writeVersion(p: Product, from: string, to: string): void {
  const text = readFileSync(packagePath(p), "utf8");
  writeFileSync(packagePath(p), text.replace(`"version": "${from}"`, `"version": "${to}"`));
}

/** What the product's next release holds, or `undefined` with nothing to release. */
function planFor(p: Product): Plan | undefined {
  const current = readVersion(p);
  const tag = lastTag(p);
  const changes = userFacing(changesSince(tag, p.paths), p.hiddenScopes);
  if (!releasable(changes)) return undefined;

  // The first release ships the version the package already has.
  const version = tag ? nextVersion(current, suggestedBump(changes)) : current;
  if (tagExists(`${p.tagPrefix}${version}`)) fail(`${p.tagPrefix}${version} is already tagged.`);
  return { product: p, current, version, previous: tag?.slice(p.tagPrefix.length), changes };
}

function plans(): Plan[] {
  return PRODUCTS.map(planFor).filter((plan): plan is Plan => plan !== undefined);
}

const today = () => new Date().toISOString().slice(0, 10);

function section(plan: Plan): string {
  return renderSection(plan.changes, {
    version: plan.version,
    previous: plan.previous,
    date: today(),
    repoUrl: repoUrl(),
    tagPrefix: plan.product.tagPrefix,
  });
}

function writeNotes(p: Product, version: string, notes: string): string {
  mkdirSync(NOTES_DIR, { recursive: true });
  const file = resolve(NOTES_DIR, `${p.id}-${version}.md`);
  writeFileSync(file, `${notes}\n`);
  return `release/${p.id}-${version}.md`;
}

function publication(p: Product, version: string, notes: string, prerelease: boolean): Publication {
  return {
    product: p.id,
    version,
    tag: `${p.tagPrefix}${version}`,
    tagPrefix: p.tagPrefix,
    title: `${p.titlePrefix}${version}`,
    prerelease,
    latest: p.latest && !prerelease,
    notes,
    assets: p.assets(version),
  };
}

function preview(): void {
  for (const p of PRODUCTS) {
    const plan = planFor(p);
    if (!plan) {
      console.log(`${p.id}: nothing to release since ${lastTag(p) ?? "the start"}.\n`);
      continue;
    }
    const since = plan.previous ? `changes since ${p.tagPrefix}${plan.previous}` : "first release";
    console.log(`${p.id}: ${plan.current} → ${plan.version} (${since})\n`);
    console.log(section(plan));
  }
  console.log("Preview only: merging dev into main releases these.");
}

function apply(): void {
  const published = plans().map((plan) => {
    const p = plan.product;
    const text = section(plan);
    const file = resolve(ROOT, p.changelog);
    const changelog = existsSync(file) ? readFileSync(file, "utf8") : undefined;
    writeFileSync(file, prependSection(changelog, text, p.intro));
    writeVersion(p, plan.current, plan.version);
    return publication(
      p,
      plan.version,
      writeNotes(p, plan.version, sectionFor(text, plan.version)!),
      false,
    );
  });
  console.log(JSON.stringify(published, null, 2));
}

function prerelease(): void {
  const published = plans().map((plan) => {
    const p = plan.product;
    const tags = git("tag", "--list", `${p.tagPrefix}${plan.version}-dev.*`).split("\n");
    const existing = tags.filter(Boolean).map((tag) => tag.slice(p.tagPrefix.length));
    const version = prereleaseVersion(plan.version, existing);

    writeVersion(p, plan.current, version);
    const since = plan.previous ? `since ${p.tagPrefix}${plan.previous}` : "so far";
    const notes =
      `Development build of ${p.tagPrefix}${plan.version}, from \`dev\`: changes ${since}.\n\n` +
      renderNotes(plan.changes, repoUrl());
    return publication(p, version, writeNotes(p, version, notes), true);
  });
  console.log(JSON.stringify(published, null, 2));
}

function notes(id: string | undefined, version: string | undefined): void {
  if (!id || !version) fail("usage: release.ts notes <product> X.Y.Z");
  const p = product(id);
  const file = resolve(ROOT, p.changelog);
  const found = existsSync(file) ? sectionFor(readFileSync(file, "utf8"), version) : undefined;
  if (found === undefined) fail(`${p.changelog} has no section for ${version}.`);
  console.log(found);
}

const [command, ...rest] = process.argv.slice(2);
if (command === undefined || command === "preview") preview();
else if (command === "apply") apply();
else if (command === "prerelease") prerelease();
else if (command === "notes") notes(rest[0], rest[1]);
else fail(`unknown command: ${command} (preview, apply, prerelease, notes)`);
