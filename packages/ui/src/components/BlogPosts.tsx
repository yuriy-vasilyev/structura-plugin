import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from "react";
import {
  CircleAlert,
  Clock,
  CloudOff,
  ExternalLink,
  Info,
  ListX,
  Lock,
  MapPin,
  Newspaper,
  Pencil,
  Plug,
  RefreshCw,
  Shield,
  Sprout,
  TimerOff,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { cn } from "../utils";
import { formFieldGroupVariants } from "../variants/form-field";
import { Button } from "./Button";
import { Favicon } from "./Favicon";
import { InputField } from "./InputField";
import { OptionCardGroup } from "./OptionCardGroup";
import { usePendingFocus } from "./PendingFocus";
import { Skeleton } from "./Skeleton";
import { StatusLine } from "./StatusLine";

/** What a found list may lack: read only in part, or kept from an earlier read. */
export type BlogPostsNote = "capped" | "partial" | "noSitemap" | "refreshProtected" | "refreshFailed";

/** Why no posts are known, when that is not the customer's answer to give. */
export type BlogPostsProblem = "protected" | "unreachable" | "noList" | "slow";

/** The one state {@link BlogPosts} shows. The consumer derives it from the stored read. */
export type BlogPostsView =
  | { kind: "wordpress"; /** The plugin is connected and has sent nothing yet. */ waiting: boolean }
  /** The plugin reported that the site has no published posts. */
  | { kind: "wordpressEmpty" }
  | {
      kind: "reading";
      stage: "finding" | "posts";
      /** The site's own plugin sends the posts, so there is no blog to find. */
      plugin: boolean;
      /** Posts read so far. */
      count: number;
      /** Posts this read will fetch, when known. */
      total?: number;
      blogUrl?: string;
    }
  | {
      kind: "found";
      count: number;
      /** `count` is the newest posts of a larger blog. */
      capped: boolean;
      note?: BlogPostsNote;
      blogUrl: string;
      /** The customer gave the blog's address. */
      given: boolean;
      /** The list comes from the site's own plugin. */
      plugin: boolean;
      readAt: Date | null;
      /** A later read runs; the posts stay on screen. */
      rereading: boolean;
    }
  | { kind: "noBlog" }
  | { kind: "none" }
  | { kind: "problem"; problem: BlogPostsProblem };

/** One of the newest posts. */
export interface BlogPostItem {
  title: string;
  url: string;
  /** ISO date; null when the site gives none. */
  publishedAt: string | null;
}

/** Where Read again stands: untouched, running, ended with that many new posts, or not started. */
export type BlogPostsAgain = "idle" | "busy" | { added: number } | { error: string };

/** Every string {@link BlogPosts} shows, translated by the consumer. */
export interface BlogPostsLabels {
  found: (count: number) => string;
  foundCapped: (count: number) => string;
  since: (year: number) => string;
  /** What the list is for. */
  purpose: string;
  /** Overline of the five newest, and of a list that shows every post. */
  newest: string;
  all: string;
  more: (count: number) => string;
  privacy: string;
  /** Accessible name of the list. */
  list: string;
  postDate: (date: Date) => string;
  /** "Read 3 days ago", and the full date and time behind it. */
  lastRead: (date: Date) => string;
  lastReadTitle: (date: Date) => string;
  readAgain: string;
  againBusy: string;
  againDone: (added: number) => string;
  notes: Record<BlogPostsNote, string>;
  problems: Record<BlogPostsProblem, { title: string; body: string }>;
  problemHelp: string;
  noneTitle: string;
  noneBody: string;
  noneTitleAt: (address: string) => string;
  noneBodyAt: string;
  /** Accessible name of the two answers. */
  choices: string;
  noBlog: string;
  noBlogSaved: string;
  elsewhere: string;
  addressLabel: string;
  addressPlaceholder: string;
  addressSubmit: string;
  addressHelp: string;
  cancel: string;
  wordpressTitle: string;
  wordpressBody: string;
  waitingTitle: string;
  waitingBody: string;
  emptyTitle: string;
  emptyBody: string;
  cardCount: (count: number) => string;
  cardCountCapped: (count: number) => string;
  changeAddress: string;
  /** Accessible name of that button, naming the site. */
  changeAddressLabel: string;
  markedNoBlogTitle: string;
  markedNoBlogBody: string;
  changeAnswer: string;
  /** The card's line during the first read. */
  reading: (count: number) => string;
  /** "(opens in a new tab)" */
  newTab: string;
}

export interface BlogPostsProps {
  /** `step`: the wizard's block, with the titles. `card`: inside a `Card`, with the number. */
  size: "step" | "card";
  view: BlogPostsView;
  /** The newest posts (step only): undefined while loading, null when they could not be loaded. */
  posts?: BlogPostItem[] | null;
  /** Year of the oldest post, when worth saying. */
  since?: number;
  again: BlogPostsAgain;
  address: {
    /** Why the last address was refused. The field keeps its text and takes focus. */
    error?: string;
    /** The address is being handed over. */
    busy?: boolean;
    /** The address given in this visit where nothing was found. */
    given?: string;
  };
  /** Why the answer "no blog yet" was not saved. */
  choiceError?: string;
  /** Left out where reading again is not possible: the action is then not shown. */
  onReadAgain?: () => void;
  onChooseNoBlog: () => void;
  onReadAddress: (address: string) => void;
  /** The customer edits the address, so its error no longer applies. */
  onAddressChange?: () => void;
  /** Help page of the protection problem; no link without it. */
  docsHref?: string;
  labels: BlogPostsLabels;
  className?: string;
}

/** Posts listed in the step. */
const SHOWN = 5;

const PROBLEM_ICON: Record<BlogPostsProblem, LucideIcon> = {
  protected: Shield,
  unreachable: CloudOff,
  noList: ListX,
  slow: TimerOff,
};

const LINK_CLASS =
  "text-neutral-900 underline decoration-current/30 underline-offset-3 hover:decoration-current dark:text-white";
const TEXT_ACTION_CLASS =
  "inline-flex cursor-pointer items-center gap-1 rounded text-xs font-bold text-brand-600 underline-offset-3 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-brand-500/40 max-sm:min-h-11 dark:text-brand-400";

/** Returns an address without scheme, `www.` and trailing slash. */
function bare(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, "");
}

/**
 * BlogPosts — what Structura found on a site's blog (specs/site-post-index.md
 * §4.4): the count in a sentence with the newest titles, or why there is
 * none and the two answers a customer can give. The wizard's Blog step and
 * the site profile card share it, so both say the same. Presentational: the
 * state arrives as `view`, strings as `labels`.
 *
 * It owns what is only on screen: which answer is open, the text in the
 * address field, and where focus goes after each action. The step shows the
 * first read with the wizard's loader, so `reading` renders nothing there.
 */
export function BlogPosts({
  size,
  view,
  posts,
  since,
  again,
  address,
  choiceError,
  onReadAgain,
  onChooseNoBlog,
  onReadAddress,
  onAddressChange,
  docsHref,
  labels,
  className,
}: BlogPostsProps) {
  const card = size === "card";
  const headingId = useId();
  const [elsewhere, setElsewhere] = useState(address.given !== undefined);
  // The card's own views: the address field under the number, the two
  // answers under a stored one.
  const [changing, setChanging] = useState(false);
  const [answering, setAnswering] = useState(false);

  const lineRef = useRef<HTMLParagraphElement>(null);
  const fieldRef = useRef<HTMLInputElement>(null);
  const changeRef = useRef<HTMLElement>(null);
  const answersRef = useRef<HTMLDivElement>(null);
  const focusWhenReady = usePendingFocus<"line" | "field" | "change" | "answer">((target) =>
    target === "line"
      ? lineRef.current
      : target === "field"
        ? fieldRef.current
        : target === "change"
          ? changeRef.current
          : answersRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]'),
  );

  const readAgain = onReadAgain
    ? () => {
        focusWhenReady("line");
        onReadAgain();
      }
    : undefined;
  const readAddress = (value: string) => {
    if (card) focusWhenReady("line");
    onReadAddress(value);
  };

  // A read that started closes the card's address field.
  const running = view.kind === "reading" || (view.kind === "found" && view.rereading);
  const [wasRunning, setWasRunning] = useState(running);
  if (running !== wasRunning) {
    setWasRunning(running);
    if (running) setChanging(false);
  }

  const statusLine =
    again === "idle" ? null : again === "busy" ? (
      <StatusLine ref={lineRef} tone="busy" focusable>
        {labels.againBusy}
      </StatusLine>
    ) : "added" in again ? (
      <StatusLine ref={lineRef} tone="done" focusable>
        {labels.againDone(again.added)}
      </StatusLine>
    ) : (
      <StatusLine
        ref={lineRef}
        tone="error"
        focusable
        action={
          !card && view.kind === "found" && readAgain ? { label: labels.readAgain, onClick: readAgain, icon: "retry" } : undefined
        }
      >
        {again.error}
      </StatusLine>
    );

  const againButton = readAgain ? (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={again === "busy"}
      onClick={readAgain}
      className="max-sm:min-h-11"
    >
      <RefreshCw aria-hidden="true" />
      {labels.readAgain}
    </Button>
  ) : null;

  const addressField = (initial: string, onCancel?: () => void) => (
    <AddressField
      inputRef={fieldRef}
      initial={initial}
      error={address.error}
      busy={address.busy}
      labels={labels}
      onSubmit={readAddress}
      onChange={onAddressChange}
      onCancel={onCancel}
    />
  );

  /** The two answers and what the chosen one opens. */
  const answers = (
    <div key="answers" ref={answersRef} className={cn("mt-3.5", !(card && view.kind === "noBlog") && "ml-11 max-sm:ml-0")}>
      <OptionCardGroup<"" | "noBlog" | "elsewhere">
        layout="row"
        className="max-w-[560px] grid-cols-1"
        ariaLabel={labels.choices}
        value={elsewhere ? "elsewhere" : view.kind === "noBlog" ? "noBlog" : ""}
        onChange={(value) => {
          if (value === "elsewhere") {
            setElsewhere(true);
            focusWhenReady("field");
          } else {
            setElsewhere(false);
            setAnswering(true);
            onChooseNoBlog();
          }
        }}
        options={[
          { value: "noBlog", label: labels.noBlog, icon: Sprout },
          { value: "elsewhere", label: labels.elsewhere, icon: MapPin },
        ]}
      />
      {elsewhere ? (
        <div className="mt-3 max-w-[560px]">{addressField(address.given ?? "")}</div>
      ) : view.kind === "noBlog" ? (
        <StatusLine tone="done" className="mt-3! max-w-[560px]">
          {labels.noBlogSaved}
        </StatusLine>
      ) : choiceError ? (
        <StatusLine tone="error" className="mt-3! max-w-[560px]">
          {choiceError}
        </StatusLine>
      ) : null}
    </div>
  );

  let content: ReactNode;
  switch (view.kind) {
    case "reading":
      if (!card) return null;
      content = (
        <StatusLine ref={lineRef} tone="busy" focusable>
          {labels.reading(view.count)}
        </StatusLine>
      );
      break;

    case "found":
      content = card ? (
        <>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1.5">
            <span className="text-[22px] font-bold leading-tight tracking-[-0.015em] text-neutral-900 tabular-nums dark:text-white">
              {view.capped ? labels.cardCountCapped(view.count) : labels.cardCount(view.count)}
            </span>
            <BlogAddress url={view.blogUrl} newTab={labels.newTab} />
            {since !== undefined ? (
              <span className="text-[13px] text-neutral-500 dark:text-neutral-400">{labels.since(since)}</span>
            ) : null}
            {view.given && onReadAgain && !changing && !running ? (
              <Button
                ref={changeRef}
                type="button"
                variant="transparent"
                size="sm"
                aria-label={labels.changeAddressLabel}
                onClick={() => {
                  setChanging(true);
                  focusWhenReady("field");
                }}
                className="max-sm:min-h-11"
              >
                <Pencil aria-hidden="true" />
                {labels.changeAddress}
              </Button>
            ) : null}
          </div>
          {changing ? (
            <div className="mt-3.5 max-w-[560px]">
              {addressField(view.blogUrl, () => {
                setChanging(false);
                onAddressChange?.();
                focusWhenReady("change");
              })}
            </div>
          ) : null}
          {view.capped ? <Note note="capped" labels={labels} /> : null}
          {view.note ? <Note note={view.note} labels={labels} /> : null}
          <div className="mt-5 flex items-center gap-3 border-t border-neutral-100 pt-4 max-sm:flex-col max-sm:items-stretch dark:border-neutral-800">
            <div className="min-w-0 flex-1">{statusLine ?? <LastRead date={view.readAt} labels={labels} />}</div>
            {againButton}
          </div>
        </>
      ) : (
        <>
          <Head
            tile={<Tile icon={Newspaper} tone="found" />}
            headingId={headingId}
            large
            title={view.capped ? labels.foundCapped(view.count) : labels.found(view.count)}
          >
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-neutral-500 max-sm:flex-col max-sm:items-start dark:text-neutral-400">
              <BlogAddress url={view.blogUrl} newTab={labels.newTab} />
              {since !== undefined ? (
                <>
                  <span
                    aria-hidden="true"
                    className="size-[3px] rounded-full bg-neutral-400 max-sm:hidden dark:bg-neutral-500"
                  />
                  <span>{labels.since(since)}</span>
                </>
              ) : null}
            </div>
            <Body className="mt-2.5!">{labels.purpose}</Body>
            {view.capped ? <Note note="capped" labels={labels} /> : null}
          </Head>
          <div className="ml-[52px] max-sm:ml-0">
            {posts === null ? null : <PostList posts={posts} count={view.count} labels={labels} />}
            <p className="m-0! mt-3.5! flex max-w-[70ch] items-start gap-1.5 text-pretty text-[11.5px] leading-normal text-neutral-500 dark:text-neutral-400">
              <Lock size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
              <span>{labels.privacy}</span>
            </p>
            {view.note ? <Note note={view.note} labels={labels} /> : null}
            <div className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              {statusLine ?? (
                <>
                  <LastRead date={view.readAt} labels={labels} />
                  <span aria-hidden="true" className="flex-1" />
                  {readAgain ? (
                    <button type="button" onClick={readAgain} className={TEXT_ACTION_CLASS}>
                      <RefreshCw size={13} aria-hidden="true" />
                      {labels.readAgain}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </>
      );
      break;

    case "none":
    case "noBlog":
      if (card && view.kind === "noBlog" && !answering) {
        content = (
          <Head
            tile={<Tile icon={Sprout} tone="quiet" />}
            headingId={headingId}
            level={4}
            title={labels.markedNoBlogTitle}
          >
            <Body>{labels.markedNoBlogBody}</Body>
            <div className="mt-3.5">
              <Button
                type="button"
                variant="transparent"
                size="sm"
                onClick={() => {
                  setAnswering(true);
                  focusWhenReady("answer");
                }}
                className="-ml-3 max-sm:min-h-11"
              >
                <Pencil aria-hidden="true" />
                {labels.changeAnswer}
              </Button>
            </div>
          </Head>
        );
        break;
      }
      // The answers keep their place in the tree when one is stored, so the
      // chosen card keeps focus.
      content = [
        card && view.kind === "noBlog" ? null : (
          <Head
            key="head"
            tile={<Tile icon={Newspaper} tone="quiet" />}
            headingId={headingId}
            level={card ? 4 : 3}
            title={address.given ? labels.noneTitleAt(bare(address.given)) : labels.noneTitle}
          >
            <Body>{address.given ? labels.noneBodyAt : labels.noneBody}</Body>
          </Head>
        ),
        answers,
      ];
      break;

    case "wordpressEmpty":
      content = (
        <Head
          tile={<Tile icon={Sprout} tone="quiet" />}
          headingId={headingId}
          level={card ? 4 : 3}
          title={labels.emptyTitle}
        >
          <Body>{labels.emptyBody}</Body>
        </Head>
      );
      break;

    case "wordpress":
      content = (
        <Head
          tile={<Tile icon={Plug} tone="quiet" />}
          headingId={headingId}
          level={card ? 4 : 3}
          title={view.waiting ? labels.waitingTitle : labels.wordpressTitle}
        >
          <Body>{view.waiting ? labels.waitingBody : labels.wordpressBody}</Body>
          {view.waiting && againButton ? <Actions line={statusLine}>{againButton}</Actions> : null}
        </Head>
      );
      break;

    case "problem":
      content = (
        <Head
          tile={<Tile icon={PROBLEM_ICON[view.problem]} tone="problem" />}
          headingId={headingId}
          level={card ? 4 : 3}
          title={labels.problems[view.problem].title}
        >
          <Body>{labels.problems[view.problem].body}</Body>
          {view.problem === "noList" ? (
            <div className="mt-3.5 max-w-[560px]">{addressField(address.given ?? "")}</div>
          ) : null}
          <Actions line={statusLine}>
            {againButton}
            {view.problem === "protected" && docsHref ? (
              <a href={docsHref} target="_blank" rel="noopener noreferrer" className={TEXT_ACTION_CLASS}>
                {labels.problemHelp}
                <ExternalLink size={13} aria-hidden="true" />
                <span className="sr-only"> {labels.newTab}</span>
              </a>
            ) : null}
          </Actions>
        </Head>
      );
      break;
  }

  if (card) return <div className={cn("min-w-0", className)}>{content}</div>;
  return (
    <section
      aria-labelledby={headingId}
      className={cn(
        "min-w-0 rounded-2xl border border-neutral-200 bg-neutral-50 p-5 max-sm:p-4 dark:border-neutral-800 dark:bg-neutral-950/40",
        className,
      )}
    >
      {content}
    </section>
  );
}

/** The state's icon on its tile. */
function Tile({ icon: Icon, tone }: { icon: LucideIcon; tone: "found" | "quiet" | "problem" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center ring-1 ring-inset",
        tone === "found" ? "size-10 rounded-xl" : "size-8 rounded-[10px]",
        tone === "problem"
          ? "bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-950/30 dark:text-amber-400 dark:ring-amber-900/50"
          : "bg-white ring-neutral-200 dark:bg-neutral-900 dark:ring-neutral-800",
        tone === "found" && "text-brand-600 dark:text-brand-400",
        tone === "quiet" && "text-neutral-500 dark:text-neutral-400",
      )}
    >
      <Icon size={tone === "found" ? 20 : 16} />
    </span>
  );
}

/** Tile, title and what follows beside the tile. */
function Head({
  tile,
  headingId,
  title,
  level = 3,
  large = false,
  children,
}: {
  tile: ReactNode;
  headingId: string;
  title: string;
  level?: 3 | 4;
  /** The found sentence, the one large line of the step. */
  large?: boolean;
  children: ReactNode;
}) {
  const Heading = level === 3 ? "h3" : "h4";
  return (
    <div className="flex items-start gap-3 max-sm:flex-col max-sm:gap-2.5">
      {tile}
      <div className="w-full min-w-0 flex-1">
        <Heading
          id={headingId}
          className={cn(
            "m-0! font-bold text-neutral-900 wrap-anywhere dark:text-white",
            large
              ? "text-balance text-xl leading-tight tracking-[-0.01em] tabular-nums max-sm:text-lg"
              : "pt-[5px] text-[15px] leading-snug max-sm:pt-0",
          )}
        >
          {title}
        </Heading>
        {children}
      </div>
    </div>
  );
}

function Body({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p
      className={cn(
        "m-0! mt-[3px]! max-w-[62ch] text-pretty text-[13px] leading-relaxed text-neutral-600 dark:text-neutral-300",
        className,
      )}
    >
      {children}
    </p>
  );
}

/** The buttons under a title, and above them why the last press did nothing. */
function Actions({ line, children }: { line: ReactNode; children: ReactNode }) {
  return (
    <>
      {line ? <div className="mt-3.5">{line}</div> : null}
      <div className="mt-3.5 flex flex-wrap items-center gap-x-3.5 gap-y-2">{children}</div>
    </>
  );
}

function Note({ note, labels }: { note: BlogPostsNote; labels: BlogPostsLabels }) {
  const failed = note === "refreshProtected" || note === "refreshFailed";
  const Icon = failed ? TriangleAlert : Info;
  return (
    <p className="m-0! mt-3! flex max-w-[70ch] items-start gap-2 text-pretty text-[12.5px] leading-normal text-neutral-600 dark:text-neutral-300">
      <Icon
        size={15}
        aria-hidden="true"
        className={cn(
          "mt-0.5 shrink-0",
          failed ? "text-amber-700 dark:text-amber-400" : "text-neutral-500 dark:text-neutral-400",
        )}
      />
      <span>{labels.notes[note]}</span>
    </p>
  );
}

function LastRead({ date, labels }: { date: Date | null; labels: BlogPostsLabels }) {
  if (!date) return null;
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500 dark:text-neutral-400">
      <Clock size={13} aria-hidden="true" className="shrink-0" />
      <span title={labels.lastReadTitle(date)}>{labels.lastRead(date)}</span>
    </span>
  );
}

function BlogAddress({ url, newTab }: { url: string; newTab: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(LINK_CLASS, "inline-flex min-w-0 items-center gap-1.5 text-[13px] font-semibold wrap-anywhere")}
    >
      <Favicon domain={bare(url).split("/")[0]} size={16} />
      <span className="min-w-0">{bare(url)}</span>
      <ExternalLink size={11} aria-hidden="true" className="shrink-0 text-neutral-500 dark:text-neutral-400" />
      <span className="sr-only"> {newTab}</span>
    </a>
  );
}

/** The newest titles with their dates, or placeholder rows while they load. */
function PostList({
  posts,
  count,
  labels,
}: {
  posts: BlogPostItem[] | undefined;
  count: number;
  labels: BlogPostsLabels;
}) {
  const shown = posts?.slice(0, SHOWN);
  if (shown?.length === 0) return null;
  const more = count - (shown?.length ?? SHOWN);
  return (
    <div className="mt-4 border-t border-neutral-200 pt-3.5 dark:border-neutral-800">
      <span className="mb-1.5 block text-[10px] font-black uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
        {more > 0 ? labels.newest : labels.all}
      </span>
      {shown ? (
        <ul
          aria-label={labels.list}
          className="m-0 grid list-none grid-cols-[minmax(0,1fr)_max-content] gap-x-5 p-0 max-sm:grid-cols-1"
        >
          {shown.map((post, i) => (
            <li
              key={`${i}-${post.url}`}
              className="col-span-full grid grid-cols-subgrid items-baseline border-t border-neutral-100 py-[7px] first:border-t-0 first:pt-0.5 max-sm:gap-y-px max-sm:py-[9px] dark:border-neutral-800"
            >
              <span className="min-w-0 max-sm:col-span-full">
                <PostLink post={post} newTab={labels.newTab} />
              </span>
              {post.publishedAt ? (
                <time
                  dateTime={post.publishedAt}
                  className="whitespace-nowrap text-right text-[12.5px] text-neutral-500 tabular-nums max-sm:text-left dark:text-neutral-400"
                >
                  {labels.postDate(new Date(post.publishedAt))}
                </time>
              ) : null}
            </li>
          ))}
          {more > 0 ? (
            <li className="col-span-full border-t border-neutral-100 pt-[7px] text-[12.5px] text-neutral-500 tabular-nums dark:border-neutral-800 dark:text-neutral-400">
              {labels.more(more)}
            </li>
          ) : null}
        </ul>
      ) : (
        <div className="flex flex-col gap-3 py-1.5">
          {Array.from({ length: Math.min(count, SHOWN) }, (_, i) => (
            <Skeleton key={i} className="h-4 w-full max-w-md" />
          ))}
        </div>
      )}
    </div>
  );
}

/** A title that wraps; its last word and the icon stay together. */
function PostLink({ post, newTab }: { post: BlogPostItem; newTab: string }) {
  const cut = post.title.lastIndexOf(" ") + 1;
  return (
    <a
      href={post.url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(LINK_CLASS, "text-[13.5px] font-semibold leading-snug wrap-anywhere")}
    >
      {post.title.slice(0, cut)}
      <span className={cut > 0 ? "whitespace-nowrap" : undefined}>
        {post.title.slice(cut)}
        <ExternalLink
          size={11}
          aria-hidden="true"
          className="ml-1 inline align-[-1px] text-neutral-500 dark:text-neutral-400"
        />
      </span>
      <span className="sr-only"> {newTab}</span>
    </a>
  );
}

/** The blog's address: under the second answer, in the "no list" problem and in the card. */
function AddressField({
  inputRef,
  initial,
  error,
  busy,
  labels,
  onSubmit,
  onChange,
  onCancel,
}: {
  inputRef: RefObject<HTMLInputElement>;
  initial: string;
  error?: string;
  busy?: boolean;
  labels: BlogPostsLabels;
  onSubmit: (value: string) => void;
  onChange?: () => void;
  onCancel?: () => void;
}) {
  const [value, setValue] = useState(initial);
  const errorId = useId();
  const helpId = useId();

  // A refused address is corrected in the field, not looked for.
  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error, inputRef]);

  const submit = () => {
    if (!busy) onSubmit(value);
  };

  return (
    <div>
      <div className="flex items-end gap-2 max-sm:flex-col max-sm:items-stretch">
        <div className="min-w-0 flex-1">
          <InputField
            ref={inputRef}
            label={labels.addressLabel}
            type="url"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder={labels.addressPlaceholder}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (error) onChange?.();
            }}
            onFocus={(e) => {
              // The address to replace arrives selected (handoff 2h).
              if (onCancel && value === initial) e.currentTarget.select();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submit();
              }
            }}
            invalid={!!error}
            aria-describedby={error ? `${errorId} ${helpId}` : helpId}
            className={cn("max-sm:min-h-11", error && formFieldGroupVariants({ intent: "error" }))}
          />
        </div>
        <Button type="button" variant="secondary" loading={busy} onClick={submit} className="max-sm:min-h-11">
          {labels.addressSubmit}
        </Button>
        {onCancel ? (
          <Button type="button" variant="transparent" onClick={onCancel} className="max-sm:min-h-11">
            {labels.cancel}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p
          id={errorId}
          role="alert"
          className="m-0! mt-2! flex items-start gap-1.5 text-xs font-medium leading-normal text-red-600 dark:text-red-400"
        >
          <CircleAlert size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      <p
        id={helpId}
        className="m-0! mt-1.5! text-pretty text-xs leading-normal text-neutral-500 dark:text-neutral-400"
      >
        {labels.addressHelp}
      </p>
    </div>
  );
}
