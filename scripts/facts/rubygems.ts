// Turns a RubyGems API payload, and the repository's files at the release tag, into a GemFact.
import type { GemEntry, ToolEntry } from "../../tools.config.ts";
import type { GemFact } from "./types.ts";

export interface GemPayload {
  name: string;
  version: string;
  info?: string | null;
  licenses?: string[] | null;
  dependencies?: {
    runtime?: { name: string }[];
    development?: { name: string }[];
  };
}

// What the repository holds at the tag of the published version. Most gems keep their
// development gems in the Gemfile, not the gemspec, so the payload alone misses the tools a
// gem is tested with. `lock` is null when the tag or its Gemfile.lock is not there.
export interface GemRelease {
  lock: string | null;
  readme: string | null;
}

// The names under the specs of each source in a Gemfile.lock. A spec sits four spaces deep;
// its own dependencies sit six deep and are left out, so a sibling counts only when this
// bundle resolves it as a gem of its own.
export function lockedGems(lock: string): string[] {
  return [...lock.matchAll(/^ {4}([A-Za-z0-9_.-]+) \(/gm)].map((match) => match[1] as string);
}

export function toGemFact(entry: GemEntry, payload: GemPayload, registry: readonly ToolEntry[], release: GemRelease = { lock: null, readme: null }): GemFact {
  for (const run of entry.runs ?? []) {
    if (release.readme === null || !release.readme.includes(run)) {
      throw new Error(`facts-error rubygems ${entry.slug}: the README at v${payload.version} does not name "${run}", which tools.config.ts says it runs`);
    }
  }
  const dependencies = new Set([
    ...[...(payload.dependencies?.runtime ?? []), ...(payload.dependencies?.development ?? [])].map((dependency) => dependency.name),
    ...(release.lock === null ? [] : lockedGems(release.lock)),
  ]);
  const runs = new Set(entry.runs ?? []);
  const uses = registry
    .filter((other) => other.source === "rubygems" && other.slug !== entry.slug && (dependencies.has(other.gem) || runs.has(other.slug)))
    .map((other) => other.slug)
    .sort();
  const licenses = payload.licenses ?? [];
  return {
    source: "rubygems",
    slug: entry.slug,
    name: payload.name,
    version: payload.version,
    description: payload.info ?? "",
    license: licenses.length > 0 ? licenses.join(" OR ") : null,
    repo: entry.repo,
    uses,
  };
}

export async function fetchGemPayload(name: string, fetchFn: typeof fetch): Promise<GemPayload> {
  const response = await fetchFn(`https://rubygems.org/api/v1/gems/${name}.json`);
  if (!response.ok) throw new Error(`RubyGems returned ${response.status} for ${name}`);
  return (await response.json()) as GemPayload;
}

export async function fetchGemRelease(entry: GemEntry, version: string, fetchFn: typeof fetch): Promise<GemRelease> {
  const base = `${entry.repo.replace("https://github.com/", "https://raw.githubusercontent.com/")}/v${version}`;
  const read = async (path: string): Promise<string | null> => {
    const response = await fetchFn(`${base}/${path}`);
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`facts-error rubygems ${entry.slug}: ${path} at v${version} returned ${response.status}`);
    return response.text();
  };
  const [lock, readme] = await Promise.all([read("Gemfile.lock"), read("README.md")]);
  return { lock, readme };
}
