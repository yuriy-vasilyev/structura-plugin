/**
 * The crawlers the robots.txt checker reports on: search engines, AI search,
 * assistants fetching a page for a person, AI training and the open web
 * archive. One list in one place. Each entry cites the operator page that
 * states its robots.txt token; a crawler without such a page does not go in
 * (which is why Bytespider and cohere-ai are absent).
 *
 * Spec: specs/robots-txt-checker.md §4.3. The operators' own words for every
 * entry are in specs/robots-txt-checker-sources.md §3; re-read them before
 * each release of the tool and update `readAt`.
 */

/** What a crawler fetches pages for. */
export type CrawlerClass = "search" | "ai-search" | "ai-user" | "ai-training" | "dataset";

/** The classes in display order: the crawler table's sections. */
export const CRAWLER_CLASSES: readonly CrawlerClass[] = [
  "search",
  "ai-search",
  "ai-user",
  "ai-training",
  "dataset",
];

/** A crawler, or a control token, and what its operator documents about it. */
export interface CrawlerEntry {
  /** The robots.txt user-agent token as the operator writes it, e.g. `OAI-SearchBot`. */
  token: string;
  /** The company that runs it. */
  operator: string;
  /** What it fetches pages for. */
  class: CrawlerClass;
  /** Full https URL of the operator's page that states the token. */
  source: string;
  /** ISO day the source was last read. */
  readAt: string;
  /** The operator says it may not follow robots.txt, because a person asked for the page. */
  mayIgnoreRobots?: true;
  /** A token that only carries a setting; no crawler of that name fetches pages. */
  controlToken?: true;
  /** Tokens whose group the crawler follows when no group names it, in the operator's order. */
  fallbackTokens?: readonly string[];
}

const READ_AT = "2026-12-22";

const GOOGLE_CRAWLERS =
  "https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers";
const GOOGLE_EXTENDED = "https://developers.google.com/crawling/docs/google-extended";
const BING =
  "https://blogs.bing.com/webmaster/2012/05/03/to-crawl-or-not-to-crawl-that-is-bingbots-question/";
const APPLE = "https://support.apple.com/en-us/119829";
const OPENAI = "https://developers.openai.com/api/docs/bots";
const ANTHROPIC = "https://support.claude.com/en/articles/8896518";
const PERPLEXITY = "https://docs.perplexity.ai/docs/resources/perplexity-crawlers";
const DUCKDUCKGO = "https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot";
const META = "https://developers.facebook.com/documentation/sharing/webmasters/web-crawlers";
const AMAZON = "https://developer.amazon.com/docs/amazonbot/amazonbot";
const COMMON_CRAWL = "https://commoncrawl.org/ccbot";

/** Every crawler the checker reports on, in display order (by {@link CRAWLER_CLASSES}). */
export const CRAWLERS: readonly CrawlerEntry[] = [
  {
    token: "Googlebot",
    operator: "Google",
    class: "search",
    source: GOOGLE_CRAWLERS,
    readAt: READ_AT,
  },
  { token: "Bingbot", operator: "Microsoft", class: "search", source: BING, readAt: READ_AT },
  // Apple: "If robots instructions don't mention Applebot but mention
  // Googlebot, the Apple robot will follow Googlebot instructions."
  {
    token: "Applebot",
    operator: "Apple",
    class: "search",
    source: APPLE,
    readAt: READ_AT,
    fallbackTokens: ["Googlebot"],
  },
  {
    token: "OAI-SearchBot",
    operator: "OpenAI",
    class: "ai-search",
    source: OPENAI,
    readAt: READ_AT,
  },
  {
    token: "Claude-SearchBot",
    operator: "Anthropic",
    class: "ai-search",
    source: ANTHROPIC,
    readAt: READ_AT,
  },
  {
    token: "PerplexityBot",
    operator: "Perplexity",
    class: "ai-search",
    source: PERPLEXITY,
    readAt: READ_AT,
  },
  {
    token: "DuckAssistBot",
    operator: "DuckDuckGo",
    class: "ai-search",
    source: DUCKDUCKGO,
    readAt: READ_AT,
  },
  { token: "Meta-WebIndexer", operator: "Meta", class: "ai-search", source: META, readAt: READ_AT },
  {
    token: "Amzn-SearchBot",
    operator: "Amazon",
    class: "ai-search",
    source: AMAZON,
    readAt: READ_AT,
  },
  {
    token: "ChatGPT-User",
    operator: "OpenAI",
    class: "ai-user",
    source: OPENAI,
    readAt: READ_AT,
    mayIgnoreRobots: true,
  },
  {
    token: "Claude-User",
    operator: "Anthropic",
    class: "ai-user",
    source: ANTHROPIC,
    readAt: READ_AT,
  },
  {
    token: "Perplexity-User",
    operator: "Perplexity",
    class: "ai-user",
    source: PERPLEXITY,
    readAt: READ_AT,
    mayIgnoreRobots: true,
  },
  {
    token: "Meta-ExternalFetcher",
    operator: "Meta",
    class: "ai-user",
    source: META,
    readAt: READ_AT,
    mayIgnoreRobots: true,
  },
  {
    token: "Amzn-User",
    operator: "Amazon",
    class: "ai-user",
    source: AMAZON,
    readAt: READ_AT,
    mayIgnoreRobots: true,
  },
  { token: "GPTBot", operator: "OpenAI", class: "ai-training", source: OPENAI, readAt: READ_AT },
  {
    token: "ClaudeBot",
    operator: "Anthropic",
    class: "ai-training",
    source: ANTHROPIC,
    readAt: READ_AT,
  },
  {
    token: "Google-Extended",
    operator: "Google",
    class: "ai-training",
    source: GOOGLE_EXTENDED,
    readAt: READ_AT,
    controlToken: true,
  },
  {
    token: "Applebot-Extended",
    operator: "Apple",
    class: "ai-training",
    source: APPLE,
    readAt: READ_AT,
    controlToken: true,
  },
  {
    token: "Meta-ExternalAgent",
    operator: "Meta",
    class: "ai-training",
    source: META,
    readAt: READ_AT,
  },
  { token: "Amazonbot", operator: "Amazon", class: "ai-training", source: AMAZON, readAt: READ_AT },
  {
    token: "CCBot",
    operator: "Common Crawl",
    class: "dataset",
    source: COMMON_CRAWL,
    readAt: READ_AT,
  },
];

/** Returns the crawler's own token then its fallback tokens, lower-cased, ready for `robotsVerdict`. */
export function crawlerTokens(entry: CrawlerEntry): string[] {
  return [entry.token, ...(entry.fallbackTokens ?? [])].map((token) => token.toLowerCase());
}

/** Every catalog entry that is not a search engine, in catalog order: the "N of M AI crawlers" headline's M. */
export const AI_CRAWLERS: readonly CrawlerEntry[] = CRAWLERS.filter(
  (entry) => entry.class !== "search"
);
