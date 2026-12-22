=== StructuraWP – AI Autoblogging & Auto Blog Post Scheduler ===
Contributors: xerxio
Tags: autoblogging, auto-blog, ai-writer, content-automation, seo
Requires at least: 6.8
Tested up to: 7.0
Requires PHP: 7.4
Stable tag: 2.14.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

AI autoblogging for WordPress: researches, writes and auto-publishes SEO blog posts on a schedule. Gutenberg-native, no RSS scraping.

== Description ==

Structura is autoblogging done right. Instead of scraping RSS feeds and
spinning the results, it researches a keyword against live search
results, writes an original article, formats it as native Gutenberg
blocks, runs it through a 20+ point SEO protocol, and auto-publishes it
on your schedule. You keep editorial control; Structura handles the
repetitive work.

**Highlights**

* **Real Gutenberg blocks.** Output is serialized WordPress blocks,
  not Markdown or pasted HTML — clean in the editor, theme-agnostic,
  and portable if you ever switch tools.
* **Persona engine.** Author multiple writing voices and assign one
  per campaign so different post types sound like different writers.
* **20+ point SEO protocol.** Every post passes a structured technical
  SEO checklist (title, slug, meta description, internal linking,
  keyphrase placement, readability, E-E-A-T writing signals, SERP
  entity coverage) before it publishes. Compatible with Yoast and
  RankMath.
* **Channel fan-out.** When a post publishes, Structura can notify
  your team chat (Slack, Discord, Telegram, generic webhooks) or
  cross-post to social platforms with channel-specific copy.
* **Multi-language.** Generate content in any language. Language
  choice is not gated by tier — pick whichever language you want
  per campaign or per post.
* **Translation-ready UI.** The plugin admin ships in English, German,
  Spanish, and French.

**You can use Structura without creating an account.** A freshly
installed Structura starts in **Anonymous Mode** — bring your own
OpenAI, Gemini or Claude key (BYOK) and you can manually generate
posts inside wp-admin. The plugin sends nothing anywhere until you choose
**Connect to Structura Cloud** on its first screen; see *External
services* below for exactly what is shared after that. Anonymous Mode
is intentionally limited:

* Paragraph blocks only (no headings, lists, callouts, or images).
* Posts capped at 500 words (all non-paid tiers share this cap).
* A subset of the SEO protocol.
* Manual generation only — no campaigns, no schedules.

To unlock more, sign in (free) at **[app.structurawp.com](https://app.structurawp.com/)** and
get a free license:

* **Free license** — adds heading blocks, the persona engine, more SEO
  rules, and featured-image generation.
* **BYOK** (paid) — full Gutenberg block library, body-image
  generation, the full 20+ point SEO protocol, scheduled campaigns,
  channel fan-out, and
  authority-link verification.
* **Cloud** (paid) — Structura provisions the AI provider for you,
  with one bill from Structura instead of separate provider charges.
  You pick the posts per site per month (30 or 100); images and AI
  video generation (Shorts/TikTok/Reels) scale with it. See
  [structurawp.com/pricing](https://www.structurawp.com/pricing) for
  details.

The plugin's compiled JavaScript at `assets/structura.js` is built
from TypeScript sources hosted publicly at
[github.com/yuriy-vasilyev/structura-plugin](https://github.com/yuriy-vasilyev/structura-plugin)
— see that
repository's README for reproducible build instructions.

== Installation ==

1. Upload the plugin ZIP via *Plugins → Add New → Upload Plugin*, or
   install directly from the WordPress.org plugin directory.
2. Activate *Structura* through the *Plugins* menu.
3. Open *Structura* in the admin sidebar. The first screen explains
   what the plugin shares with Structura Cloud and asks for your OK —
   click **Connect to Structura Cloud** to continue (nothing is sent
   before that). The plugin then starts in **Anonymous Mode**, which
   lets you bring your own OpenAI, Gemini or Claude key and manually
   generate posts right away.
4. (Optional, recommended) To unlock the persona engine, more block
   types, image generation, and scheduled campaigns, click *Account &
   License* and connect to
   [app.structurawp.com](https://app.structurawp.com/). A free
   license takes a minute to claim and gates several features.

== Frequently Asked Questions ==

= Do I need a Structura account to use the plugin? =

No. The plugin runs in **Anonymous Mode** out of the box: bring your
own OpenAI, Gemini or Claude key and manually generate posts. The trade-off is that
Anonymous Mode is intentionally minimal (paragraph blocks only, no
images, no campaigns). A free license unlocks meaningfully more.

= Does this plugin send data to external services? =

Yes — but only after you opt in. The plugin is a client for
**Structura Cloud** (the AI service that runs every generation). The
first time you open the Structura admin page it shows a consent screen
listing what will be shared; until you click **Connect to Structura
Cloud** (or enter a license key) no request leaves your site. After
that it also makes a small number of auxiliary calls (license
verification, optional cache pings to the marketing site). Full
disclosure of every endpoint and what is sent is in *External
services* below.

= What languages can I generate content in? =

Any language. Language choice is per-campaign (or per-post in manual
generation) and is not gated by your plan tier.

= How do I disconnect the plugin from Structura Cloud? =

*Structura → Account & License → Deactivate*. The plugin clears its
locally-stored credentials and the cloud marks the activation slot as
disconnected. The site can be reactivated later, or the activation
slot can be re-used on a different site.

= What happens to my data when I uninstall? =

By default, **the plugin keeps your data** (campaigns, personas, logs,
settings) when you delete it from WordPress, so you can reinstall and
pick up where you left off.

If you want WordPress to wipe everything on uninstall, turn on
*Structura → Settings → Wipe all data on uninstall* before deleting
the plugin. The toggle is **off by default** for safety. Cloud-side
data (your account on [app.structurawp.com](https://app.structurawp.com/)) is owned by your
portal account and is not touched by the plugin uninstall — manage it
from the portal.

Posts the plugin generated are regular WordPress posts and stay in
your database regardless of which uninstall mode you choose.

= Does the plugin work on WordPress multisite? =

Single-site only. The plugin is not network-aware.

== External services ==

This plugin connects to several external services to function. The
plugin runs in Anonymous Mode without any of them, but most useful
features (campaigns, personas, channels, image generation) require
Structura Cloud.

**Structura Cloud** — `us-central1-structura-8d158.cloudfunctions.net`

What it does: runs all AI content generation, persona matching,
campaign scheduling, channel dispatch, and license verification.
Hosted on Google Cloud Firebase Functions and operated by Xerx (the
plugin author).

When it is first contacted: never on install or activation. The first
time you open the Structura admin page, the plugin shows a consent
screen that lists the data below and asks you to click **Connect to
Structura Cloud**. Until you do, no request of any kind leaves your
site. Entering a license key under *Account & License* counts as the
same opt-in. You can disconnect at any time from *Account & License*.

What is sent and when (all of it only after you opt in):

* **Anonymous workspace bootstrap (once, right after you opt in):** a
  random install ID generated locally by WordPress, your site's host
  name, site title, WordPress version, plugin version, and the site
  identity bundle (site title, tagline, language, logo URL, active
  theme name). This creates the workspace that Anonymous Mode
  generation runs in.
* **License activation:** license key, site URL, site name, WordPress
  version, plugin version, surface identifier (`wp`), site identity
  bundle.
* **Daily license health check:** license key, site URL, plugin
  version, WordPress version. Used to detect lapsed subscriptions.
* **Site identity sync:** the site identity bundle is re-sent when you
  change your site title, tagline, language, or logo, so generated
  content keeps referring to your brand correctly. Licensed installs
  only.
* **Published post list:** for each published, public post on your
  site: its address, title, slug, post ID, publish and modified dates,
  the meta description or excerpt, the focus keyphrase from your SEO
  plugin, and for posts Structura wrote their language. Sent in the
  background after you enter a license key, once after updating to the
  version that added this, and again for a post you publish, rename,
  unpublish or delete. Used so new posts link to the ones you already
  have and do not repeat them. No post content, drafts, private or
  password-protected posts, and no author names or emails. Licensed
  installs only.
* **Campaign run trigger:** campaign settings (persona reference,
  topic / keyword inputs, schedule), plugin trace ID. The cloud
  service generates the post body and pushes it back to the plugin
  via a signed webhook.
* **Post publish event:** post ID, campaign ID, post URL, post title,
  publish state, edit URL, locale. Used by the Channels feature to
  fan out notifications to connected channels (Slack, Discord, etc.).
* **Run acknowledgment and uploads:** generated post artifacts and
  per-step diagnostic metadata, so the post is associated with the
  cloud-side run history.
* **Generated images:** downloaded from Structura Cloud's storage
  (`storage.googleapis.com`, time-limited signed URLs) into your Media
  Library.
* **Every request** carries the plugin version and, once one exists,
  your activation's bearer token so the cloud can attribute the call to
  your workspace.

This service is provided by Xerx, the plugin author.

* Customer portal: [app.structurawp.com/](https://app.structurawp.com/)
* Terms of service: [www.structurawp.com/terms](https://www.structurawp.com/terms)
* Privacy policy: [www.structurawp.com/privacy](https://www.structurawp.com/privacy)

**Channel destinations** — Slack, Discord, Telegram, LinkedIn, IndexNow,
generic webhooks

What it does: when you connect a channel under *Structura → Channels*,
the webhook URL or OAuth grant you provide is sent to Structura Cloud,
which stores it encrypted and delivers your post announcements to that
destination on your behalf. The plugin itself never calls these
third-party APIs directly; it only forwards what you typed into the
connection form. No channel is connected by default.

What is sent to the destination, and when: a short announcement of
each post (title, link, channel-specific summary text and, where the
destination supports it, the featured image) every time a post
publishes through a campaign or manual run that has that channel
enabled.

* Slack — terms: [slack.com/terms-of-service](https://slack.com/terms-of-service), privacy:
  [slack.com/privacy-policy](https://slack.com/privacy-policy)
* Discord — terms: [discord.com/terms](https://discord.com/terms), privacy:
  [discord.com/privacy](https://discord.com/privacy)
* Telegram — terms: [telegram.org/tos](https://telegram.org/tos), privacy:
  [telegram.org/privacy](https://telegram.org/privacy)
* LinkedIn — terms: [www.linkedin.com/legal/user-agreement](https://www.linkedin.com/legal/user-agreement),
  privacy: [www.linkedin.com/legal/privacy-policy](https://www.linkedin.com/legal/privacy-policy)
* IndexNow (operated by Microsoft Bing) — FAQ / terms:
  [www.indexnow.org/faq](https://www.indexnow.org/faq), privacy:
  [www.microsoft.com/privacy/privacystatement](https://www.microsoft.com/privacy/privacystatement)
* Generic webhooks — a URL you own; its terms are yours.

**Structura customer portal** — `app.structurawp.com`

What it does: hosts your account, billing, license keys, invoices,
subscription management, and the per-workspace dashboards. The plugin
opens this URL in a browser tab when you click *Connect Account* /
*Activate License* so you can sign in and create or pick a license.

What is sent: standard browser navigation. The plugin itself does not
post data to the portal — it links you there for the OAuth-style
sign-in.

* Terms of service: [www.structurawp.com/terms](https://www.structurawp.com/terms)
* Privacy policy: [www.structurawp.com/privacy](https://www.structurawp.com/privacy)

**Structura marketing site** — `www.structurawp.com`

What it does: optional cache-revalidation pings sent from the plugin
to the marketing site so the public Structura blog can mirror selected
posts. Only fires if the marketing-site integration is connected from
the plugin's Settings page.

What is sent: post URL, revalidation tag identifiers. No content body.

* Terms of service: [www.structurawp.com/terms](https://www.structurawp.com/terms)
* Privacy policy: [www.structurawp.com/privacy](https://www.structurawp.com/privacy)

**WordPress.org plugin directory API** — `api.wordpress.org`

What it does: the plugin queries `api.wordpress.org/plugins/info` to
detect whether the running build came from the WordPress.org directory
(so the plugin's auto-update path can step aside cleanly when WP.org
is the source of truth).

What is sent: the plugin slug (`structura`). No site or user data.

* WordPress.org terms: [wordpress.org/about/license/](https://wordpress.org/about/license/)
* WordPress.org privacy: [wordpress.org/about/privacy/](https://wordpress.org/about/privacy/)

**Google Cloud Storage release manifest** — `storage.googleapis.com`

What it does: when the plugin is distributed outside the WordPress.org
directory (direct download, agency-internal use), the auto-update
component checks a JSON manifest hosted on Google Cloud Storage to
discover available updates. On WordPress.org-distributed builds this
code path is disabled and no request is made.

What is sent: a static GET to a public JSON file. No site or user
data is transmitted.

* Google Cloud Storage terms: [cloud.google.com/terms](https://cloud.google.com/terms)
* Google privacy policy: [policies.google.com/privacy](https://policies.google.com/privacy)

== Privacy ==

Nothing leaves your site until you accept the one-time **Connect to
Structura Cloud** screen in wp-admin (or enter a license key). If you
would rather not, deactivate the plugin — at that point it has sent
nothing.

The plugin defaults to **telemetry off**. Plugin behavior analytics
(if any) only fire after explicit opt-in from the *Settings → Privacy*
screen.

License credentials are stored in WordPress options. The plugin's log
table records operational metadata (run IDs, error codes, durations) —
not post bodies, prompts, or personally identifiable content.

The *Wipe all data on uninstall* setting (under *Settings*) is **off
by default**; uninstalling Structura keeps your campaigns, personas,
logs, and settings unless you explicitly turn the toggle on first.

== Screenshots ==

1. A real campaign run — the full process timeline from research and
   competitor analysis through writing, link validation, image
   generation, and publishing, with per-step durations.
2. The generated post in the Gutenberg editor — List View shows
   individually selectable blocks, not pasted HTML.
3. A generated post in Yoast SEO — focus keyphrase set, SEO and
   readability analysis both green.
4. The persona library — multiple writing voices with their own
   directives and reading-level targets.
5. Account & License — your tier, workspace, and license activation
   managed inside wp-admin.

== Changelog ==

= 2.54.0 =
* New: Structura knows the posts your site already has. A new post
  links to the ones that fit its topic, and a campaign skips a keyword
  you already published a post on. For this the plugin sends the list
  of your published posts (address, title, dates and focus keyphrase,
  never the text) in the background. The "External services" section
  lists every field.
* Changed: the notice for a used-up keyword bank now says that every
  keyword in it already has a post on your site.

= 2.53.0 =
* New: campaigns have an "Include key takeaways" option on paid plans.
  A post written with it has a short list of its main points right
  after the introduction, under a heading in the post's language. It is
  on for new campaigns and off for the ones you already have.
* Fixed: a list item that starts with a number keeps it. Before, "90
  days is the usual notice" arrived as "days is the usual notice".
* Fixed: after an update the plugin reports its new version at once.
  Before, the report could wait for the next daily check.

= 2.52.0 =
* Fixed: generated images were not saved on sites where another plugin
  loads part of the WordPress media library early. The article arrived
  without its featured image and its body image.

= 2.51.1 =
* Fixed: when another plugin's error stops an image from being saved,
  the article and its other image are kept, and the run shows a warning
  that names where the error came from. Before, the site answered with a
  server error and the run still read as successful.
* Fixed: when the site stops completely while saving images, the run
  shows a warning for the images that were not saved.

= 2.51.0 =
* Fixed: when your site cannot save a generated image, the run shows a
  warning with the reason. Before, the article arrived without the image
  and the run still read as successful.

= 2.50.0 =
* New: the free first article you write in the customer portal keeps the
  links to its sources when you send it to WordPress. Before, the plugin
  removed them on the Free plan.
* Changed: buttons are smaller on computers. On phones they keep a
  full-size tap target.
* Fixed: empty panels, such as "No campaigns yet", have a white
  background instead of the gray of the page behind them.

= 2.49.0 =
* New: your own signature has a Background choice, Light or Dark. Dark
  draws every image on the darkest color of your palette instead of the
  lightest. "Draft from images" sets it from your samples, so a series
  on a dark background stays dark.

= 2.48.0 =
* Improved: "Draft from images" on the Visuals page fills all five
  fields of your own signature, Motifs and Composition included, so the
  draft can be previewed and saved as it comes. A draft replaces what
  was typed in those fields.
* Fixed: the colors offered from your images are measured from the
  images. Before, the list could come back with a single color.

= 2.47.0 =
* Fixed: a site with one persona names it in the campaign form and on
  the campaigns list instead of "Random persona". The campaign starts
  rotating once a second persona writes for the site.
* Fixed: link-style buttons carry no padding and line up with the text
  around them.

= 2.46.0 =
* New: a site with no OpenAI or Gemini key says so. On plans that run on
  your own key, the campaign and one-off post forms and the Visuals page
  show "No images on this site yet" with a way to connect a key, the
  image switches are off and disabled, and the Regenerate buttons in the
  post editor box are disabled. Before, these controls stayed live and
  failed.
* Fixed: the Visuals preview is drawn by the image provider you have
  connected. With only an OpenAI key it failed with "Try again in a
  moment".
* Fixed: headings and light-only components are readable in dark mode.

= 2.45.0 =
* New: a recurring character works with OpenAI images. If OpenAI draws
  your images, you can now choose Person or Mascot on the Visuals page;
  before, this needed Google Gemini.
* Changed: you choose the AI provider, not the model. The model and
  tier choices are gone from the AI Engine settings, campaigns, one-off
  posts and the post editor box. Each provider runs a model we test and
  keep up to date, and screens name the provider only.
* Fixed: dashboard numbers, card titles and the queue card are readable
  in dark mode.

= 2.44.0 =
* New: Draft from images. In the signature builder on the Visuals page,
  upload up to three images in the style you want and get a draft of
  the medium, the technique and what to avoid. The colors the images
  share are offered too, and are applied only when you choose Use
  these colors. The images are not stored.
* Changed: the setup wizard's Visuals step now says where to write a
  look of your own after setup: the Visuals page, under Your own or
  Free prompt.

= 2.42.0 =
* New: References list. A post can end with a list of the studies and
  sources it cites, in full, under a heading in the post's language.
  Turn it on per campaign below Post length, Persona and Post status,
  or on the Generate a Post page. It is off by default and needs
  Outbound link authority.
* Fixed: a campaign created in the customer portal showed every SEO
  directive as off in wp-admin, and saving it there turned them off.
* Fixed: the campaign create and edit pages no longer scroll sideways
  on a phone.
* Fixed: section headings on the Generate a Post page are readable in
  dark mode.
* Fixed: the Spanish and French label of Outbound link authority.

= 2.40.0 =
* New: the campaign's Stock tab is now called Prepared. Each prepared
  post has a "Preview in customer portal" link, where you can read the
  post, edit it and send it early, before its scheduled run.
* Changed: prepared posts you edited are kept when you change the
  campaign. Changing the campaign's language still replaces all of them.
* Fixed: step and FAQ text that contains characters such as & or < now
  appears as plain text in the HowTo and FAQ structured data.

= 2.38.0 =
* Changed: the setup wizard's Visual signature step now waits for the
  scan of your site before it appears, so the recommended style and your
  brand colors are in place before you continue.

= 2.37.0 =
* New: "Regenerate" with an empty prompt now gives the post a new scene
  in your style instead of re-rendering the old one. The current scene
  is shown with a "Reuse" button, and a typed prompt renders as before.
* Fixed: the brand color scan sometimes came back with no colors for a
  site with a clear accent color.
* Changed: every label and message uses American English spelling.

= 2.36.1 =
* Fixed: finishing the setup wizard before the colour scan had returned
  saved the chosen style without your brand colours. The wizard now waits
  for the scan and falls back to the stored colours, and images use the
  site's scanned colours even when a style was saved without them.
* Fixed: "Re-scan site" refreshes your colours and keeps the recommended
  style instead of changing it.

= 2.36.0 =
* New: visual signatures. The Visuals page lets you pick the look every
  image on your site shares from a library of six styles, shown in
  neutral colours, or build your own from five fields. Your brand
  colours are read from your homepage and applied to the style you pick,
  in images and videos.
* New: preview a style with your own colours before you save. Each
  preview counts as one image.
* New: the setup wizard recommends a style for your brand and preselects
  it. Writing a style text is no longer required.
* Improved: the house style and your own text prompt stay on every plan;
  the library, the builder and the preview come with paid plans and show
  as locked cards until you upgrade.
* Improved: generated images now illustrate the point of each post with
  one clear subject instead of a desk with a laptop. Existing images are
  unchanged.
* Changed: existing style texts show as "Free prompt" with the text
  intact; the "Suggest image style" button on that text is gone.

= 2.35.0 =
* New: edit the recipient of an email, Telegram or WhatsApp channel in
  place instead of removing and re-adding the channel.
* New: a one-off post suggests and pre-picks the focus keyphrase once its
  topic settles.
* Fixed: the Email channel also fires when a post is held for review.

= 2.34.0 =
* New: the Account page shows your real plan, usage and billing links.
* New: deliveries record the HTTP status and latency of each attempt.

= 2.33.0 =
* New: upload author photos instead of pasting a photo URL.
* Improved: Cloud is one plan with a posts-per-site volume you choose.

= 2.32.0 =
* New: editor review notes. Leave notes in the WordPress editor and see
  them in the Structura post meta box; the owner email flags open notes.
* New: credit a real author per persona per site, with Person structured
  data on every post.
* Fixed: the cloud consent gate stays busy until the page reloads.

= 2.31.0 =
* New: campaigns no longer need keywords. Skip the keyword step and every
  post gets a fresh topic from your campaign objective, steering clear of
  topics the site has already covered. Adding keywords still gives you
  the most control.
* Improved: a campaign without keywords shows a one-time hint instead of a
  standing warning.
* Fixed: scheduled posts from a campaign with keywords always target the
  next keyword on its list.
* Fixed: when your AI provider account is out of credit, the run says so
  instead of asking you to wait and retry.
* Fixed: posts started from the customer portal are delivered to the site
  straight away instead of waiting for the next check-in.

= 2.30.0 =
* New: every own-key plan, including the plugin without an account, can
  connect OpenAI, Gemini and Claude. Claude is recommended for text and
  Gemini for images; the provider count limit is gone.
* New: Magic suggest works on every plan: persona, image style, campaign
  setup, positioning and keyword suggestions.
* New: the provider wizard keeps the recommended model for you ("Use
  recommended model"); switch it off to pick a model yourself.
* New: the Visuals page has the image medium cards back (photography,
  illustration, 3D render) and an AI label option that stamps the EU
  "AI generated" badge on every image we create. Campaigns with photo-style
  images in an EU language get a reminder.
* Improved: the Generate a Post page shows fewer locked rows, hides the AI
  engine when there is nothing to choose, and its single-persona note can
  be dismissed. Titles and headings are written in sentence case.
* Fixed: the setup wizard finishes on installs without a licence.
* Fixed: a partial save of a visual preset no longer resets its other
  fields; the plugin no longer syncs the licence plan dozens of times on
  page load; single posts generate images from the image switches rather
  than the image provider.

= 2.28.0 =
* New: on Cloud and Cloud Pro, your plan now counts posts per site per
  month (30 on Cloud, 100 on Cloud Pro) instead of tokens, and the usage
  card shows exactly that. A post counts when it is delivered to you.
* New: on own-key plans, the AI engine shows which provider and model we
  recommend, warns when a campaign writes with a provider we do not
  recommend, and offers a one-click switch with undo.
* New: New Campaign opens with an empty form. Magic suggest drafts the
  name and objective on request, on every plan.
* Improved: action steps in generated posts read "Name: text", and
  post titles stay short.
* Fixed: saving a campaign from the edit form no longer reactivates a
  paused campaign or resets its published-post count and keyword
  position.
* Fixed: Magic suggest works on PHP 7.4 again.
* Fixed: a site with no connected provider no longer sees a warning
  about a provider it never chose.
* Fixed: without an account, only an OpenAI key can be connected, as the
  Free plan screen already explained.

= 2.24.0 =
* Improved: the plugin's row on the Plugins screen — clearer
  description plus quick links to the dashboard, settings,
  documentation, and support.

= 2.23.0 =
* New: your weekly one-off post allowance is visible right on the
  Generate page ("X of N used this week"), and reaching it raises a
  clear notice in the Notification Center instead of a silent stop.
* New: Send Test Notification verifies your site's error-notification
  pipeline end to end — licensed sites get a real test notice.
* Fixed: upgrading your plan on the customer portal now reaches
  wp-admin immediately — no more stale "Free" badges after paying.
* Fixed: one-off generated posts honor your Post Status choice —
  "Publish" actually publishes (they always saved as drafts before).
* Fixed: gated buttons explain themselves everywhere — tooltips and
  upgrade prompts instead of dead clicks.
* Fixed: honest progress copy while a run waits for your site's cron,
  and no stray cron warnings after deactivating the plugin.
* Improved: Account & License offers "Create Free Account" directly,
  and the AI Engine no longer flashes "connect a provider" at sites
  whose provider is already connected.

= 2.22.0 =
* New: explicit opt-in screen before the plugin contacts Structura
  Cloud — nothing is sent until you consent.
* New: ranked keyword bank on the campaign wizard's Keywords step,
  with per-keyword search volume and difficulty.
* Improved: keyword discovery prefers informational blog topics,
  collapses reworded duplicates, and auto-refreshes the bank when it
  runs low.
* Improved: a two-stage duplicate-topic gate and more varied title
  shapes across a campaign's posts.
* Improved: tags now follow the same reuse-first governance as
  categories — no more tag sprawl.
* Fixed: the Structura admin menu sits right after Settings, admin
  notices load their assets properly, and JSON-LD output is hardened
  against markup injection.

= 2.21.0 =
* New: attach research documents (PDF, DOCX, TXT, MD, HTML) to a
  post generation — the article is grounded on them.
* New: model tier picker (Top / Standard) for every
  bring-your-own-key plan.
* New: Austrian and Swiss German campaign languages with
  variant-aware wording.
* Fixed: campaigns with an empty keyword bank warn instead of
  silently running off-topic.

= 2.20.0 =
* New: Top / Standard model tier picker on campaigns, single posts,
  and image regeneration.
* New: "Run again" asks for confirmation with a summary of what the
  run will do.
* Improved: the Search Console connect prompt moved to a dismissable
  dashboard banner.
* Fixed: the Personas page shows only this site's bound voices, and
  anonymous installs recover automatically from a revoked cloud
  connection.

= 2.19.0 =
* Improved: the weekly Search Console digest email only sends when
  there's a real story to tell, and stays short for agencies.

= 2.18.0 =
* New: Search performance page — trends, an opportunity queue, and a
  per-post table from your Search Console data.
* New: redesigned Search Console connect flow and a dashboard glance
  card.

= 2.17.0 =
* New: Google Search Console integration — connect your property and
  see how generated posts perform inside wp-admin.
* Fixed: notices render translated copy instead of raw message keys,
  and API key fields reject URL-shaped input before the live test.

= 2.16.0 =
* New: share preview links and post export (Markdown, HTML, DOCX).
* Fixed: free-tier weekly and monthly post caps are enforced
  correctly.
* Fixed: generated articles anchor to the current date and no longer
  cite your competitors as sources.
* Fixed: the campaign Posts tab includes draft posts.

= 2.15.0 =
* New: rebuilt video rendering with six polished templates and more
  natural narration voices.
* Improved: image generation falls back to a generic style instead
  of blocking when no visual preset is bound.
* Changed: generated posts default to draft — the "pending" status
  is retired.

= 2.14.0 =
* Campaign view now shows posts created vs posts published at a
  glance.

= 2.13.0 =
* Channels are now included with every paid plan — no separate
  add-on.
* Draft posts published after a manual review now count toward the
  campaign's published total.
* LinkedIn: connect multiple Pages, wait for uploaded images to
  finish processing before posting, and show clearer Page names.

= 2.12.0 =
* Weave your own referral or affiliate links into relevant posts
  (paid plans).
* AI-powered "Suggest competitors" on the site profile.

= 2.11.0 =
* Video channel (early access): store card, configuration, and
  per-platform caption packages in wp-admin.
* Visual presets now carry video styling alongside image styling.

= 2.10.0 =
* Keyword discovery tuned for realistic blog reach.
* Cleaner article headings (no keyword stuffing) and authority links
  are verified before they are inserted.

= 2.0.0 =
* Keywords, authority sources, and competitors now live on each
  campaign instead of the site, so every campaign can target its own
  niche.
* Channels can also be managed from the Structura customer portal.

For older entries, see the full changelog in the public source
repository:
[github.com/yuriy-vasilyev/structura-plugin/blob/main/CHANGELOG.md](https://github.com/yuriy-vasilyev/structura-plugin/blob/main/CHANGELOG.md)

== Upgrade Notice ==

= 2.54.0 =
New posts link to fitting posts already on your site, and campaigns
skip keywords you already covered. The plugin sends the list of your
published posts for this, never their text. Safe upgrade. No database
migrations.

= 2.53.0 =
Adds an "Include key takeaways" option for campaigns on paid plans and
fixes list items that lost a number at their start. Safe upgrade. No
database migrations.

= 2.52.0 =
Fixes generated images not being saved on some sites, depending on the
other plugins installed. Safe upgrade. No database migrations.

= 2.51.1 =
A run now warns you when an error on your site stops a generated image
from being saved, and names where the error came from. Safe upgrade. No
database migrations.

= 2.51.0 =
A run now warns you, with the reason, when your site cannot save a
generated image. Safe upgrade. No database migrations.

= 2.50.0 =
The free first article keeps its source links in WordPress, and buttons
are smaller on computers. Safe upgrade. No database migrations.

= 2.49.0 =
Your own signature can now draw on a dark background. Safe upgrade. No
database migrations.

= 2.48.0 =
"Draft from images" now fills all five fields of your own signature.
Safe upgrade. No database migrations.

= 2.47.0 =
A site with one persona now names it instead of "Random persona". Safe
upgrade. No database migrations.

= 2.46.0 =
Sites with no image key now say so instead of failing, and the Visuals
preview works with an OpenAI key. Safe upgrade. No database migrations.

= 2.45.0 =
Recurring characters now work with OpenAI images, and model choices are
replaced by a provider choice. Safe upgrade. No database migrations.

= 2.44.0 =
Adds Draft from images to the signature builder on the Visuals page.
Safe upgrade. No database migrations.

= 2.42.0 =
Adds the References list for posts that cite studies and sources, and
fixes campaigns from the customer portal losing their SEO directives
when saved in wp-admin. Safe upgrade. No database migrations.

= 2.40.0 =
The Stock tab is now Prepared, with a link to read and edit each
prepared post in the customer portal. Safe upgrade. No database
migrations.

= 2.38.0 =
The setup wizard waits for your brand colors before the Visual signature
step appears. Safe upgrade — no database migrations.

= 2.37.0 =
Regenerate with an empty prompt gives a post a new scene in your style.
Safe upgrade — no database migrations.

= 2.36.0 =
Pick an image style from a library, or build your own, with your brand
colors applied. Existing style texts keep working as before. Safe
upgrade — no database migrations.

= 2.24.0 =
Nicer Plugins-screen row with quick links. Safe upgrade — no database
migrations.

= 2.23.0 =
Plan upgrades now sync to wp-admin instantly, one-off posts honor the
Publish status, and weekly allowances are visible up front. Safe
upgrade — no database migrations.
