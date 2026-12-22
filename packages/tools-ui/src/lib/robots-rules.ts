/**
 * The robots.txt checker's "Rules to add": the lines a visitor appends to
 * their own robots.txt to set one AI-crawler policy, skipping every crawler
 * the file already settles that way and reporting the ones an appended block
 * cannot fix. Search engines are never touched.
 *
 * Spec: specs/robots-txt-checker.md §3.6 and §4.2.
 */
import { AI_CRAWLERS, crawlerTokens, type CrawlerClass, type CrawlerEntry } from "./ai-crawlers";
import {
  crawlerAccess,
  robotsVerdict,
  type CrawlerAccess,
  type ParsedRobots,
  type RobotsGroup,
  type RobotsRule,
} from "./robots";

/** An AI-crawler policy the page offers. */
export type AiPolicy = "allow-all" | "search-only" | "block-all";

/** The policies in the order the page offers them. */
export const AI_POLICIES: readonly AiPolicy[] = ["allow-all", "search-only", "block-all"];

/** The AI crawler classes each policy lets in; it closes the others. */
const ALLOWED_CLASSES: Record<AiPolicy, readonly CrawlerClass[]> = {
  "allow-all": ["ai-search", "ai-user", "ai-training", "dataset"],
  "search-only": ["ai-search", "ai-user"],
  "block-all": [],
};

/** The block to append for a policy, and what it leaves alone. */
export interface AiRulesResult {
  /** Text to append to the file; "" when nothing needs adding. */
  text: string;
  /** Tokens (as the operator writes them) the block sets, in catalog order. */
  added: string[];
  /** Crawlers the file already handles the way the policy wants. */
  alreadySet: string[];
  /** Crawlers an appended block cannot fix because rules of their own group stand in the way; the visitor has to edit these lines. */
  conflicts: { token: string; lines: number[] }[];
}

/** A crawler the block would set, and whether the policy lets it in. */
interface Wanted {
  entry: CrawlerEntry;
  allowed: boolean;
}

/**
 * Returns whether a crawler is where the policy wants it. Allowed: `/` is
 * open, so a file that closes a few paths still counts. Blocked: `/` is
 * closed and the group opens no path.
 */
function reached(access: CrawlerAccess, allowed: boolean): boolean {
  return allowed ? access.allowed : !access.allowed && access.openedPaths === 0;
}

/** Returns the group the block would add for `wanted`, to check it against the file; its line numbers are not lines of the file. */
function addedGroup(wanted: readonly Wanted[], type: RobotsRule["type"]): RobotsGroup {
  return {
    agents: wanted.map(({ entry }) => ({ token: crawlerTokens(entry)[0]!, line: 0 })),
    rules: [{ type, path: "/", line: 0 }],
  };
}

/**
 * Returns the lines of the crawler's own rules that keep it from the wanted
 * state in `file`. To block: every allow rule of its own groups, since each
 * opens a path. To allow: each disallow rule that closes `/`, found by
 * taking away the deciding rule until `/` is open.
 */
function obstacleLines(file: ParsedRobots, tokens: readonly string[], allowed: boolean): number[] {
  const lines: number[] = [];
  if (!allowed) {
    for (const group of file.groups) {
      if (!group.agents.some((agent) => agent.token === tokens[0])) continue;
      for (const rule of group.rules) if (rule.type === "allow") lines.push(rule.line);
    }
  } else {
    let groups = file.groups;
    for (;;) {
      const { allowed: open, rule } = robotsVerdict({ ...file, groups }, tokens, "/");
      if (open || rule === null) break;
      lines.push(rule.line);
      groups = groups.map((group) => ({
        ...group,
        rules: group.rules.filter((candidate) => candidate !== rule),
      }));
    }
  }
  return lines.sort((a, b) => a - b);
}

/** Returns one group of the block: a user-agent line per crawler, then the rule. */
function groupText(wanted: readonly Wanted[], rule: string): string {
  return [...wanted.map(({ entry }) => `User-agent: ${entry.token}`), rule].join("\n");
}

/**
 * Returns the block that sets `policy` for every AI crawler the file does
 * not already settle that way: one group of `Disallow: /` and one of
 * `Allow: /`, each crawler's user-agent line in catalog order. The block is
 * checked against the file before it is returned; a crawler whose own rules
 * would still win is left out of the text and listed in `conflicts`.
 *
 * A crawler a group of its own closes is a conflict and never gets
 * `Allow: /` (spec §13.5): merged into that group, `Allow: /` would open
 * `/` only through the tie with `Disallow: /`, which RFC 9309 §2.2.2
 * merely recommends, and never against a longer rule such as `Disallow: /*`.
 * A crawler closed only through `*` or a fallback group gets a group of its
 * own, which it then follows alone.
 */
export function aiRules(policy: AiPolicy, parsed: ParsedRobots): AiRulesResult {
  const alreadySet: string[] = [];
  const pending: Wanted[] = [];
  const conflictLines = new Map<CrawlerEntry, number[]>();
  for (const entry of AI_CRAWLERS) {
    const allowed = ALLOWED_CLASSES[policy].includes(entry.class);
    const tokens = crawlerTokens(entry);
    const access = crawlerAccess(parsed, tokens);
    if (reached(access, allowed)) alreadySet.push(entry.token);
    else if (allowed && access.source === "own") conflictLines.set(entry, obstacleLines(parsed, tokens, true));
    else pending.push({ entry, allowed });
  }

  // Appended groups for a crawler merge with the groups the file already has
  // for it (RFC 9309 §2.2.1), and those rules can still win, so the check
  // runs on the merged structure.
  const toBlock = pending.filter((wanted) => !wanted.allowed);
  const toOpen = pending.filter((wanted) => wanted.allowed);
  const withBlock: ParsedRobots = {
    ...parsed,
    groups: [...parsed.groups, addedGroup(toBlock, "disallow"), addedGroup(toOpen, "allow")],
  };
  const added: Wanted[] = [];
  for (const wanted of pending) {
    const tokens = crawlerTokens(wanted.entry);
    if (reached(crawlerAccess(withBlock, tokens), wanted.allowed)) added.push(wanted);
    else conflictLines.set(wanted.entry, obstacleLines(withBlock, tokens, wanted.allowed));
  }
  const conflicts = AI_CRAWLERS.flatMap((entry) => {
    const lines = conflictLines.get(entry);
    return lines ? [{ token: entry.token, lines }] : [];
  });

  const blocks: string[] = [];
  const blocked = added.filter((wanted) => !wanted.allowed);
  const opened = added.filter((wanted) => wanted.allowed);
  if (blocked.length > 0) blocks.push(groupText(blocked, "Disallow: /"));
  if (opened.length > 0) blocks.push(groupText(opened, "Allow: /"));
  // A file that ends in user-agent lines without rules would take the
  // block's user-agent lines into that last group (a group ends only at a
  // user-agent line after a rule, RFC 9309 §2.1), and `User-agent: *` or
  // `User-agent: Googlebot` would get `Disallow: /`. An empty Disallow ends
  // the group and changes nothing in it: it still allows everything.
  const last = parsed.groups[parsed.groups.length - 1];
  const lastGroupHasNoRules = last !== undefined && last.rules.length === 0;
  if (blocks.length > 0 && lastGroupHasNoRules) blocks.unshift("Disallow:");

  return {
    text: blocks.join("\n\n"),
    added: added.map(({ entry }) => entry.token),
    alreadySet,
    conflicts,
  };
}
