/**
 * The robots.txt checker's parser and matcher: reads a file into groups,
 * sitemap lines and validator notes, and decides whether a crawler may fetch
 * a path. Runs in the visitor's browser on the file the cloud fetched, so the
 * tester answers as the visitor types.
 *
 * Semantics follow RFC 9309 and Google's robots.txt documentation, quoted in
 * specs/robots-txt-checker-sources.md §1 and §2; the vectors in
 * `www/lib/__tests__/tools-robots.test.ts` come from there.
 *
 * Spec: specs/robots-txt-checker.md §4.2.
 */

/** An `allow` or `disallow` line inside a group. */
export interface RobotsRule {
  /** Which kind of rule the line is. */
  type: "allow" | "disallow";
  /** The pattern as written in the file; never empty. */
  path: string;
  /** 1-based line number in the file. */
  line: number;
}

/** A `user-agent` line that names a crawler, or every crawler. */
export interface RobotsAgent {
  /** The product token, lower-cased; `*` for the wildcard. */
  token: string;
  /** 1-based line number in the file. */
  line: number;
}

/** User-agent lines and the rules that follow them (RFC 9309 §2.1). */
export interface RobotsGroup {
  /** The crawlers the group is for, in file order. */
  agents: RobotsAgent[];
  /** The group's rules in file order; none means the group allows everything. */
  rules: RobotsRule[];
}

/** What a validator note says about a line. */
export type RobotsNoteCode =
  /** A `field: value` line whose field no crawler is known to read, such as `Noindex`. */
  | "unknown_field"
  /** A field Google's parser reads although it is misspelled (`Dissalow`, `Useragent`, `Disallowed`); RFC 9309 does not define it, so crawlers disagree. Not applied to verdicts. */
  | "misspelled_field"
  /** A field and one value with no colon between them (`Disallow /x`), which Google's parser also reads. Not applied to verdicts. */
  | "missing_colon"
  /** Any other non-empty, non-comment line without a colon. */
  | "not_a_rule"
  /** An allow or disallow line outside any group, such as before the first user-agent line; ignored (RFC 9309 §2.2.2). */
  | "rule_outside_group"
  /** An allow or disallow value that starts with neither `/` nor `*`; ignored. */
  | "path_without_slash"
  /** A user-agent line with no product token. */
  | "empty_user_agent"
  /** A crawl-delay line, which Google does not support. */
  | "crawl_delay"
  /** About the whole file, at line 0: it lists no sitemap. */
  | "no_sitemap";

/** A field Google's parser reads; the four RFC 9309 and Google define. */
export type RobotsField = "user-agent" | "allow" | "disallow" | "sitemap";

/** A line the parser ignored or that a crawler may read differently, for the validator notes. */
export interface RobotsNote {
  /** What the note says. */
  code: RobotsNoteCode;
  /** 1-based line number; 0 for a note about the whole file. */
  line: number;
  /** The raw line, trimmed and cut to 200 characters; empty for a note about the whole file. */
  text: string;
  /** On `misspelled_field` and `missing_colon` only: the field Google's parser reads the line as, so the page can name it. */
  field?: RobotsField;
}

/** A robots.txt file as the checker reads it. */
export interface ParsedRobots {
  /** Every group in file order, a last group without rules included. */
  groups: RobotsGroup[];
  /** Every sitemap line with a value, wherever it stands. */
  sitemaps: { url: string; line: number }[];
  /** Validator notes: the file-level `no_sitemap` first, then by line. */
  notes: RobotsNote[];
  /** Lines in the file; a final line break ends the last line and adds none. */
  lineCount: number;
}

/** How long a note's text may get, in characters. */
const NOTE_TEXT_MAX = 200;

/**
 * Field spellings Google's parser reads as user-agent, allow, disallow or
 * sitemap, in the order it tries them: it matches by prefix and accepts a
 * list of frequent typos (`KeyIsUserAgent`, `KeyIsAllow`, `KeyIsDisallow`
 * and `KeyIsSitemap` in robots.cc of github.com/google/robotstxt, read
 * 2026-12-22). The first prefix that matches names the field.
 */
const GOOGLE_FIELD_PREFIXES: readonly (readonly [string, RobotsField])[] = [
  ["user-agent", "user-agent"],
  ["useragent", "user-agent"],
  ["user agent", "user-agent"],
  ["allow", "allow"],
  ["disallow", "disallow"],
  ["dissallow", "disallow"],
  ["dissalow", "disallow"],
  ["disalow", "disallow"],
  ["diasllow", "disallow"],
  ["disallaw", "disallow"],
  ["sitemap", "sitemap"],
  ["site-map", "sitemap"],
];

/** Returns the field Google's parser would read a lower-cased `field` as, or null when it reads none. */
function googleField(field: string): RobotsField | null {
  return GOOGLE_FIELD_PREFIXES.find(([prefix]) => field.startsWith(prefix))?.[1] ?? null;
}

const LINE_BREAK = /\r\n|\r|\n/;
const PRODUCT_TOKEN = /^[A-Za-z_-]*/;

/** Returns the raw line trimmed and cut to {@link NOTE_TEXT_MAX} characters, never inside a surrogate pair. */
function noteText(raw: string): string {
  const text = raw.trim();
  return text.length > NOTE_TEXT_MAX ? Array.from(text).slice(0, NOTE_TEXT_MAX).join("") : text;
}

/**
 * Returns the product token of a user-agent value: its leading run of
 * letters, `_` and `-`, lower-cased (RFC 9309 §2.2.1), so `Googlebot/1.2` and
 * `googlebot*` both give `googlebot` (Google). Exactly `*` is the wildcard;
 * a value that starts with anything else gives "".
 */
export function productToken(userAgentValue: string): string {
  const value = userAgentValue.trim();
  if (value === "*") return "*";
  return PRODUCT_TOKEN.exec(value)![0].toLowerCase();
}

/**
 * Reads a robots.txt file into groups, sitemap lines and validator notes.
 * Lines end at CR, CRLF or LF; a leading BOM is ignored; `#` starts a
 * comment anywhere; field names are case-insensitive. Never throws: an HTML
 * page or any other text gives notes, not an error.
 */
export function parseRobots(text: string): ParsedRobots {
  const lines = text.replace(/^\uFEFF/, "").split(LINE_BREAK);
  if (lines[lines.length - 1] === "") lines.pop();

  const groups: RobotsGroup[] = [];
  const sitemaps: { url: string; line: number }[] = [];
  const notes: RobotsNote[] = [];
  let group: RobotsGroup | null = null;
  // Whether `group` has had a rule line, kept or dropped: the next
  // user-agent line then starts a new group instead of joining this one.
  let groupHasRule = false;

  for (let index = 0; index < lines.length; index++) {
    const raw = lines[index]!;
    const line = index + 1;
    const note = (code: RobotsNoteCode, field?: RobotsField) =>
      notes.push({ code, line, text: noteText(raw), ...(field ? { field } : {}) });

    const hash = raw.indexOf("#");
    const content = (hash < 0 ? raw : raw.slice(0, hash)).trim();
    if (content === "") continue;
    const colon = content.indexOf(":");
    if (colon < 0) {
      // Google's parser takes whitespace for the colon when the line is
      // exactly a field and one value.
      const words = content.split(/[ \t]+/);
      const read = words.length === 2 ? googleField(words[0]!.toLowerCase()) : null;
      if (read) note("missing_colon", read);
      else note("not_a_rule");
      continue;
    }
    const field = content.slice(0, colon).trim().toLowerCase();
    const value = content.slice(colon + 1).trim();

    switch (field) {
      case "user-agent": {
        const token = productToken(value);
        if (token === "") {
          note("empty_user_agent");
          // Still a user-agent line, so it ends a group that has rules, as
          // in Google's parser; the rules after it then bind no crawler.
          if (groupHasRule) group = null;
          break;
        }
        if (group === null || groupHasRule) {
          group = { agents: [], rules: [] };
          groups.push(group);
          groupHasRule = false;
        }
        group.agents.push({ token, line });
        break;
      }
      case "allow":
      case "disallow": {
        if (group === null) {
          if (value !== "") note("rule_outside_group");
          break;
        }
        // Every rule line ends the user-agent list, even one dropped below.
        // `Disallow:` is a rule in RFC 9309's grammar (`empty-pattern`), and
        // Google's parser ends the list at any allow or disallow line; read
        // as no line at all, "let this crawler in, close the rest" files
        // would merge the named crawler into the `*` group.
        groupHasRule = true;
        // Google: "Crawlers ignore rules without a [path]."
        if (value === "") break;
        if (!value.startsWith("/") && !value.startsWith("*")) {
          note("path_without_slash");
          break;
        }
        group.rules.push({ type: field, path: value, line });
        break;
      }
      case "sitemap":
        if (value !== "") sitemaps.push({ url: value, line });
        break;
      case "crawl-delay":
        note("crawl_delay");
        break;
      default: {
        const read = googleField(field);
        if (read) note("misspelled_field", read);
        else note("unknown_field");
      }
    }
  }

  if (sitemaps.length === 0) notes.unshift({ code: "no_sitemap", line: 0, text: "" });
  return { groups, sitemaps, notes, lineCount: lines.length };
}

/** The answer for one crawler and one path. */
export interface RobotsVerdict {
  /** Whether the file lets the crawler fetch the path. */
  allowed: boolean;
  /** Which group applied: the crawler's own token, a documented fallback token, the "*" group, or none. */
  source: "own" | "fallback" | "wildcard" | "none";
  /** The token of the group that applied, null for "none". */
  token: string | null;
  /** The rule that decided, null when no rule matched (allowed by default). */
  rule: RobotsRule | null;
}

/** A crawler's verdict for `/`, with the size of the group behind it. */
export interface CrawlerAccess extends RobotsVerdict {
  /** Disallow rules in the group that applies; 0 when none applies. */
  closedPaths: number;
  /** Allow rules in the group that applies; 0 when none applies. */
  openedPaths: number;
}

/** The group that applies to a crawler, its groups merged into one. */
interface AppliedGroup {
  source: RobotsVerdict["source"];
  token: string | null;
  rules: RobotsRule[];
}

/**
 * Returns the merged group for a crawler (RFC 9309 §2.2.1): every group of
 * the first token in `tokens` that has one, else every `*` group, else no
 * rules. Tokens compare exactly, never by prefix, and a named group is never
 * merged with `*` (Google).
 */
function appliedGroup(parsed: ParsedRobots, tokens: readonly string[]): AppliedGroup {
  const rulesFor = (token: string): RobotsRule[] | null => {
    const named = parsed.groups.filter((group) =>
      group.agents.some((agent) => agent.token === token)
    );
    return named.length === 0 ? null : named.flatMap((group) => group.rules);
  };
  for (const [index, raw] of tokens.entries()) {
    const token = raw.toLowerCase();
    const rules = rulesFor(token);
    if (rules) return { source: index === 0 ? "own" : "fallback", token, rules };
  }
  const wildcard = rulesFor("*");
  return wildcard
    ? { source: "wildcard", token: "*", rules: wildcard }
    : { source: "none", token: null, rules: [] };
}

const URL_SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;

/** Returns the path and query a crawler would request for a path, a path with a query or a full URL; "" is `/`. */
function requestPath(input: string): string {
  let value = input.trim();
  const scheme = URL_SCHEME.exec(value);
  if (scheme) {
    const rest = value.slice(scheme[0].length);
    const pathStart = rest.search(/[/?#]/);
    value = pathStart < 0 ? "" : rest.slice(pathStart);
  }
  const hash = value.indexOf("#");
  if (hash >= 0) value = value.slice(0, hash);
  return value.startsWith("/") ? value : `/${value}`;
}

const PERCENT_ESCAPE = /^%[0-9A-Fa-f]{2}$/;
const UNRESERVED = /^[A-Za-z0-9._~-]$/;
const utf8 = new TextEncoder();

/**
 * Brings a URL path or a rule pattern to the form both are compared in
 * (RFC 9309 §2.2.2): non-ASCII characters UTF-8 percent-encoded, escapes of
 * unreserved characters decoded, other escapes kept with upper-case hex.
 * In a path a literal `*` and `$` become `%2A` and `%24`, so the pattern
 * `/file-with-a-%2A.html` matches the path `/file-with-a-*.html`; in a
 * pattern `*` stays a wildcard and only a final `$` stays an anchor.
 */
function normalize(value: string, kind: "path" | "pattern"): string {
  let out = "";
  for (let i = 0; i < value.length; i++) {
    const char = value[i]!;
    const escape = value.slice(i, i + 3);
    if (char === "%" && PERCENT_ESCAPE.test(escape)) {
      const decoded = String.fromCharCode(parseInt(escape.slice(1), 16));
      out += UNRESERVED.test(decoded) ? decoded : escape.toUpperCase();
      i += 2;
    } else if (char.charCodeAt(0) > 0x7f) {
      const codePoint = String.fromCodePoint(value.codePointAt(i)!);
      for (const byte of utf8.encode(codePoint))
        out += `%${byte.toString(16).toUpperCase().padStart(2, "0")}`;
      i += codePoint.length - 1;
    } else if (kind === "path" && (char === "*" || char === "$")) {
      out += char === "*" ? "%2A" : "%24";
    } else if (kind === "pattern" && char === "$" && i < value.length - 1) {
      out += "%24";
    } else {
      out += char;
    }
  }
  return out;
}

/**
 * Returns whether a normalized pattern matches a normalized path: `*` is any
 * run of characters, a final `$` anchors the end, otherwise a prefix match
 * from the path's first octet. Each `*`-separated piece is searched once,
 * leftmost first, which is enough for `*`-only patterns and never
 * backtracks. Deliberately not a regular expression built from the pattern:
 * the file is the visitor's, and `/*a*a*a*a*a*b` would hang the tab.
 */
function patternMatches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith("$");
  const pieces = (anchored ? pattern.slice(0, -1) : pattern).split("*");
  const first = pieces[0]!;
  if (!path.startsWith(first)) return false;
  if (pieces.length === 1) return !anchored || path.length === first.length;
  let at = first.length;
  for (const piece of pieces.slice(1, -1)) {
    const found = path.indexOf(piece, at);
    if (found < 0) return false;
    at = found + piece.length;
  }
  const last = pieces[pieces.length - 1]!;
  return anchored
    ? path.length - last.length >= at && path.endsWith(last)
    : path.indexOf(last, at) >= 0;
}

/** A verdict with what the path tester explains about it. */
export interface ExplainedVerdict extends RobotsVerdict {
  /** A disallow rule that matches as closely as the allow rule that decided, null without such a tie. */
  tied: RobotsRule | null;
  /** How many rules of the group that applied match the path. */
  matched: number;
}

/**
 * Decides a path under a merged group (RFC 9309 §2.2.2): the longest
 * matching pattern wins, measured in octets of the normalized pattern;
 * `allow` wins a tie; no match allows. `/robots.txt` is always allowed.
 */
function decide({ source, token, rules }: AppliedGroup, path: string): ExplainedVerdict {
  const target = normalize(requestPath(path), "path");
  if (target.split("?", 1)[0] === "/robots.txt")
    return { allowed: true, source, token, rule: null, tied: null, matched: 0 };
  let rule: RobotsRule | null = null;
  let length = -1;
  let matched = 0;
  // The first matching disallow rule of each pattern length, for the tie.
  const disallowOfLength = new Map<number, RobotsRule>();
  for (const candidate of rules) {
    const pattern = normalize(candidate.path, "pattern");
    if (!patternMatches(pattern, target)) continue;
    matched += 1;
    if (candidate.type === "disallow" && !disallowOfLength.has(pattern.length))
      disallowOfLength.set(pattern.length, candidate);
    // On a full tie the earlier line stays, so the answer does not depend on group order.
    const wins =
      pattern.length > length ||
      (pattern.length === length && candidate.type === "allow" && rule!.type === "disallow");
    if (wins) {
      rule = candidate;
      length = pattern.length;
    }
  }
  const tied = rule?.type === "allow" ? (disallowOfLength.get(length) ?? null) : null;
  return { allowed: rule === null || rule.type === "allow", source, token, rule, tied, matched };
}

/**
 * Returns whether a crawler may fetch `path`, which group decided and the
 * rule that did. `tokens` is the crawler's own token followed by the
 * fallback tokens its operator documents; `path` may be a path, a path with
 * a query, or a full URL.
 */
export function robotsVerdict(
  parsed: ParsedRobots,
  tokens: readonly string[],
  path: string
): RobotsVerdict {
  const { allowed, source, token, rule } = decide(appliedGroup(parsed, tokens), path);
  return { allowed, source, token, rule };
}

/**
 * Returns the verdict of {@link robotsVerdict} with the tie it was decided
 * on, if any, and the number of rules that matched: what the path tester
 * says under its answer.
 */
export function explainVerdict(
  parsed: ParsedRobots,
  tokens: readonly string[],
  path: string
): ExplainedVerdict {
  return decide(appliedGroup(parsed, tokens), path);
}

/**
 * Returns a crawler's verdict for `/` with the number of disallow and allow
 * rules in the group that applies: the crawler table's row.
 */
export function crawlerAccess(parsed: ParsedRobots, tokens: readonly string[]): CrawlerAccess {
  const applied = appliedGroup(parsed, tokens);
  const { allowed, source, token, rule } = decide(applied, "/");
  return {
    allowed,
    source,
    token,
    rule,
    closedPaths: applied.rules.filter((rule) => rule.type === "disallow").length,
    openedPaths: applied.rules.filter((rule) => rule.type === "allow").length,
  };
}
