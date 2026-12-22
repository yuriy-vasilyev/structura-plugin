import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";

import {
  BlogPosts,
  type BlogPostItem,
  type BlogPostsLabels,
  type BlogPostsProps,
  type BlogPostsView,
} from "../BlogPosts";

/** Design handoff Blog step: one component, the wizard step's block and the profile card. */
const LABELS: BlogPostsLabels = {
  found: (n) => `We found ${n} posts on your blog`,
  foundCapped: (n) => `We read the newest ${n} posts on your blog`,
  since: (year) => `Since ${year}`,
  purpose: "New posts link to the posts you already have.",
  newest: "Newest posts",
  all: "Your posts",
  more: (n) => `and ${n} more`,
  privacy: "Drafts are never read.",
  list: "Posts found on claranovak.com",
  postDate: (date) => `on ${date.toISOString().slice(0, 10)}`,
  lastRead: () => "Read 3 days ago",
  lastReadTitle: () => "December 19, 2026",
  readAgain: "Read again",
  againBusy: "Reading your blog again…",
  againDone: (n) => (n > 0 ? `Read again. ${n} new posts.` : "Read again. Nothing new."),
  notes: {
    capped: "note capped",
    partial: "note partial",
    noSitemap: "note noSitemap",
    refreshProtected: "note refreshProtected",
    refreshFailed: "note refreshFailed",
  },
  problems: {
    protected: { title: "Protection stopped us", body: "protected body" },
    unreachable: { title: "Couldn’t read it", body: "unreachable body" },
    noList: { title: "No list", body: "noList body" },
    slow: { title: "Took too long", body: "slow body" },
  },
  problemHelp: "How to let Structura read your site",
  noneTitle: "We didn’t find a blog",
  noneBody: "That’s normal.",
  noneTitleAt: (address) => `Nothing at ${address}`,
  noneBodyAt: "Check the address.",
  choices: "About your blog",
  noBlog: "This site has no blog yet",
  noBlogSaved: "Then new posts start the list.",
  elsewhere: "My blog is at a different address",
  addressLabel: "Blog address",
  addressPlaceholder: "https://claranovak.com/news",
  addressSubmit: "Read this address",
  addressHelp: "On claranovak.com.",
  cancel: "Cancel",
  wordpressTitle: "When the plugin connects",
  wordpressBody: "Nothing to do.",
  waitingTitle: "Waiting for the plugin",
  waitingBody: "A few minutes.",
  emptyTitle: "No published posts yet",
  emptyBody: "New posts start your list.",
  cardCount: (n) => `${n} posts`,
  cardCountCapped: (n) => `Newest ${n} posts`,
  changeAddress: "Change address",
  changeAddressLabel: "Change the blog address of Clara Novak",
  markedNoBlogTitle: "Marked as having no blog yet",
  markedNoBlogBody: "New posts start the list.",
  changeAnswer: "Change this answer",
  reading: (n) => (n > 0 ? `Reading… ${n} read so far` : "Reading…"),
  newTab: "(opens in a new tab)",
};

const POSTS: BlogPostItem[] = [
  { title: "How to prune roses", url: "https://claranovak.com/blog/roses", publishedAt: "2026-12-18T00:00:00Z" },
  { title: "No date here", url: "https://claranovak.com/blog/none", publishedAt: null },
];

type Found = Extract<BlogPostsView, { kind: "found" }>;
const FOUND: Found = {
  kind: "found",
  count: 452,
  capped: false,
  blogUrl: "https://claranovak.com/blog",
  given: false,
  plugin: false,
  readAt: new Date("2026-12-19T10:00:00Z"),
  rereading: false,
};

function props(overrides: Partial<BlogPostsProps> = {}): BlogPostsProps {
  return {
    size: "step",
    view: FOUND,
    posts: POSTS,
    again: "idle",
    address: {},
    onReadAgain: vi.fn(),
    onChooseNoBlog: vi.fn(),
    onReadAddress: vi.fn(),
    onAddressChange: vi.fn(),
    labels: LABELS,
    ...overrides,
  };
}

describe("BlogPosts, step", () => {
  it("found: the sentence, the address, the titles as links with their dates, and how many more", () => {
    render(<BlogPosts {...props({ since: 2017 })} />);
    expect(screen.getByRole("heading", { level: 3, name: "We found 452 posts on your blog" })).toBeVisible();
    expect(screen.getByRole("link", { name: /claranovak\.com\/blog/ })).toHaveAttribute(
      "href",
      "https://claranovak.com/blog",
    );
    expect(screen.getByText("Since 2017")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Posts found on claranovak.com" });
    const link = within(list).getByRole("link", { name: "How to prune roses (opens in a new tab)" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(within(list).getByText("on 2026-12-18").closest("time")).toHaveAttribute("datetime", POSTS[0].publishedAt!);
    expect(list.querySelectorAll("time")).toHaveLength(1);
    expect(within(list).getByText("and 450 more")).toBeInTheDocument();
    expect(screen.getByText("Newest posts")).toBeInTheDocument();
    expect(screen.getByText("Drafts are never read.")).toBeInTheDocument();
    expect(screen.getByText("Read 3 days ago")).toHaveAttribute("title", "December 19, 2026");
  });

  it("found, all posts shown: headed as theirs, without a more line", () => {
    render(<BlogPosts {...props({ view: { ...FOUND, count: 2 } })} />);
    expect(screen.getByText("Your posts")).toBeInTheDocument();
    expect(screen.queryByText(/^and /)).toBeNull();
  });

  it("five placeholder rows while the titles load, no list when they could not", () => {
    const { container, rerender } = render(<BlogPosts {...props({ posts: undefined })} />);
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(5);
    rerender(<BlogPosts {...props({ posts: null })} />);
    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(0);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText("Newest posts")).toBeNull();
    expect(screen.getByRole("button", { name: "Read again" })).toBeInTheDocument();
  });

  it("a very large blog says newest, and that older posts may be missing", () => {
    render(<BlogPosts {...props({ view: { ...FOUND, count: 5000, capped: true } })} />);
    expect(screen.getByRole("heading", { name: "We read the newest 5000 posts on your blog" })).toBeVisible();
    expect(screen.getByText("note capped")).toBeInTheDocument();
  });

  it.each(["partial", "noSitemap", "refreshProtected", "refreshFailed"] as const)("shows the %s note", (note) => {
    render(<BlogPosts {...props({ view: { ...FOUND, note } })} />);
    expect(screen.getByText(`note ${note}`)).toBeInTheDocument();
  });

  it("reading again: the list stays and the status line takes the button's place and its focus", () => {
    const onReadAgain = vi.fn();
    const { rerender } = render(<BlogPosts {...props({ onReadAgain })} />);
    fireEvent.click(screen.getByRole("button", { name: "Read again" }));
    expect(onReadAgain).toHaveBeenCalledTimes(1);
    rerender(<BlogPosts {...props({ again: "busy" })} />);
    const line = screen.getByText("Reading your blog again…").closest("p")!;
    expect(line).toHaveFocus();
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Read again" })).toBeNull();
    rerender(<BlogPosts {...props({ again: { added: 3 } })} />);
    const done = screen.getByText("Read again. 3 new posts.").closest("p")!;
    expect(done).toHaveFocus();
  });

  it("a start that failed says so and offers Read again", () => {
    const onReadAgain = vi.fn();
    render(<BlogPosts {...props({ again: { error: "We couldn’t start." }, onReadAgain })} />);
    expect(screen.getByText("We couldn’t start.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Read again" }));
    expect(onReadAgain).toHaveBeenCalledTimes(1);
  });

  it("has no Read again where the site's plugin reports the posts", () => {
    render(<BlogPosts {...props({ onReadAgain: undefined })} />);
    expect(screen.queryByRole("button", { name: "Read again" })).toBeNull();
    expect(screen.getByText("Read 3 days ago")).toBeInTheDocument();
  });

  it("nothing found: two answers, none chosen; no blog yet is saved at once", () => {
    const onChooseNoBlog = vi.fn();
    const { rerender } = render(<BlogPosts {...props({ view: { kind: "none" }, onChooseNoBlog })} />);
    const group = screen.getByRole("radiogroup", { name: "About your blog" });
    for (const radio of within(group).getAllByRole("radio")) expect(radio).not.toBeChecked();
    const answer = within(group).getByRole("radio", { name: "This site has no blog yet" });
    answer.focus();
    fireEvent.click(answer);
    expect(onChooseNoBlog).toHaveBeenCalledTimes(1);
    rerender(<BlogPosts {...props({ view: { kind: "noBlog" }, onChooseNoBlog })} />);
    expect(screen.getByRole("radio", { name: "This site has no blog yet" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "This site has no blog yet" })).toHaveFocus();
    expect(screen.getByText("Then new posts start the list.")).toBeInTheDocument();
  });

  it("an answer that could not be saved springs back with the reason", () => {
    render(<BlogPosts {...props({ view: { kind: "none" }, choiceError: "We couldn’t start." })} />);
    expect(screen.getByText("We couldn’t start.")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "This site has no blog yet" })).not.toBeChecked();
  });

  it("a different address: opens and focuses the field, Enter reads it, an error returns focus with the text", () => {
    const onReadAddress = vi.fn();
    const { rerender } = render(<BlogPosts {...props({ view: { kind: "none" }, onReadAddress })} />);
    fireEvent.click(screen.getByRole("radio", { name: "My blog is at a different address" }));
    const field = screen.getByRole("textbox", { name: "Blog address" });
    expect(field).toHaveFocus();
    fireEvent.change(field, { target: { value: "https://claranovak.substack.com" } });
    fireEvent.keyDown(field, { key: "Enter" });
    expect(onReadAddress).toHaveBeenCalledWith("https://claranovak.substack.com");
    screen.getByRole("button", { name: "Read this address" }).focus();
    rerender(
      <BlogPosts {...props({ view: { kind: "none" }, onReadAddress, address: { error: "Different site." } })} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Different site.");
    expect(field).toHaveFocus();
    expect(field).toHaveValue("https://claranovak.substack.com");
    expect(field).toHaveAccessibleDescription("Different site. On claranovak.com.");
    expect(field).toHaveAttribute("aria-invalid", "true");
  });

  it("nothing at the address they gave: named in the title, the field kept", () => {
    render(
      <BlogPosts
        {...props({ view: { kind: "none" }, address: { given: "https://claranovak.com/journal" } })}
      />,
    );
    expect(screen.getByRole("heading", { name: "Nothing at claranovak.com/journal" })).toBeVisible();
    expect(screen.getByText("Check the address.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Blog address" })).toHaveValue("https://claranovak.com/journal");
  });

  it("wordpress before the plugin: nothing to press", () => {
    render(<BlogPosts {...props({ view: { kind: "wordpress", waiting: false } })} />);
    expect(screen.getByRole("heading", { name: "When the plugin connects" })).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("wordpress waiting for the plugin's list: Read again", () => {
    render(<BlogPosts {...props({ view: { kind: "wordpress", waiting: true } })} />);
    expect(screen.getByRole("heading", { name: "Waiting for the plugin" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Read again" })).toBeEnabled();
  });

  it.each(["step", "card"] as const)("the plugin reported no posts, %s: nothing to choose or press", (size) => {
    render(<BlogPosts {...props({ size, view: { kind: "wordpressEmpty" } })} />);
    expect(screen.getByRole("heading", { name: "No published posts yet" })).toBeVisible();
    expect(screen.getByText("New posts start your list.")).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("radio")).toBeNull();
  });

  it.each(["protected", "unreachable", "noList", "slow"] as const)(
    "problem %s: its title, text and Read again; only a missing list has the field",
    (problem) => {
      render(<BlogPosts {...props({ view: { kind: "problem", problem } })} />);
      expect(screen.getByRole("heading", { name: LABELS.problems[problem].title })).toBeVisible();
      expect(screen.getByText(`${problem} body`)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Read again" })).toBeInTheDocument();
      expect(screen.queryByRole("textbox") !== null).toBe(problem === "noList");
      expect(screen.queryByRole("link")).toBeNull();
    },
  );

  it("links the help page of the protection problem only when there is one", () => {
    render(
      <BlogPosts
        {...props({ view: { kind: "problem", problem: "protected" }, docsHref: "https://docs.example/help" })}
      />,
    );
    expect(screen.getByRole("link", { name: /How to let Structura read your site/ })).toHaveAttribute(
      "href",
      "https://docs.example/help",
    );
  });
});

describe("BlogPosts, card", () => {
  const card = (overrides: Partial<BlogPostsProps> = {}) => props({ size: "card", ...overrides });

  it("found: the number, the address and Read again, no titles", () => {
    render(<BlogPosts {...card()} />);
    expect(screen.getByText("452 posts")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.queryByText("Drafts are never read.")).toBeNull();
    expect(screen.getByRole("button", { name: "Read again" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Change the blog address/ })).toBeNull();
  });

  it("reading again: the number stays, the button is off", () => {
    render(<BlogPosts {...card({ again: "busy" })} />);
    expect(screen.getByText("452 posts")).toBeInTheDocument();
    expect(screen.getByText("Reading your blog again…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Read again" })).toBeDisabled();
  });

  it("the first read: one busy line with the count", () => {
    render(
      <BlogPosts {...card({ view: { kind: "reading", stage: "posts", plugin: false, count: 200 } })} />,
    );
    expect(screen.getByText("Reading… 200 read so far")).toBeInTheDocument();
  });

  it("a given address can be changed: the field opens with it, Cancel returns to the button", () => {
    render(<BlogPosts {...card({ view: { ...FOUND, given: true } })} />);
    fireEvent.click(screen.getByRole("button", { name: "Change the blog address of Clara Novak" }));
    const field = screen.getByRole("textbox", { name: "Blog address" });
    expect(field).toHaveFocus();
    expect(field).toHaveValue("https://claranovak.com/blog");
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByRole("button", { name: "Change the blog address of Clara Novak" })).toHaveFocus();
  });

  it("no blog yet: Change this answer opens the two answers on the chosen one", () => {
    render(<BlogPosts {...card({ view: { kind: "noBlog" } })} />);
    expect(screen.getByRole("heading", { level: 4, name: "Marked as having no blog yet" })).toBeVisible();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Change this answer" }));
    const chosen = screen.getByRole("radio", { name: "This site has no blog yet" });
    expect(chosen).toBeChecked();
    expect(chosen).toHaveFocus();
  });

  it("answering in the card keeps the answers open, so the click can be taken back", () => {
    const { rerender } = render(<BlogPosts {...card({ view: { kind: "none" } })} />);
    fireEvent.click(screen.getByRole("radio", { name: "This site has no blog yet" }));
    rerender(<BlogPosts {...card({ view: { kind: "noBlog" } })} />);
    expect(screen.getByRole("radio", { name: "This site has no blog yet" })).toBeChecked();
    expect(screen.getByText("Then new posts start the list.")).toBeInTheDocument();
  });
});
