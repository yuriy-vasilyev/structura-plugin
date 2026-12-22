<?php

namespace Structura\Core;

use Structura\Channels\Channel_Event_Forwarder;

if ( ! defined('ABSPATH')) {
    exit;
}

/**
 * Keeps the cloud's list of this site's published posts the site's own.
 *
 * The plugin pushes because the cloud often cannot read the site: many hosts
 * answer it with a bot check. A full sync sends every post when the site
 * connects and once after the update that brought this class; afterwards one
 * background event sends what changed. Every call runs in Action Scheduler,
 * never in a request someone waits for. A failure is retried and never shown:
 * without the list, runs behave as they did before.
 *
 * On a copy of the site nothing here can tell that it is one, and the copy
 * holds the live site's token. So the cloud, which knows the site's hosts,
 * decides: every call says which WordPress sends it, and a sync the cloud
 * ignored stops, because its last call would delete every row it did not
 * name. For the same reason a post that left is named by its address and not
 * by its id, which is the same on the copy.
 *
 * Wire contract: `functions/src/site-posts/endpoints.ts`.
 * Spec: specs/site-post-index.md §4.2.
 */
final class Site_Post_Sync
{
    private const ENDPOINT = '/syncSitePosts';

    /** Action Scheduler hooks: begin a full sync, send one page of it, send the changes. */
    private const START_HOOK   = 'structura_site_posts_sync_start';
    private const PAGE_HOOK    = 'structura_site_posts_sync_page';
    private const CHANGES_HOOK = 'structura_site_posts_sync_changes';

    /** Option: the newest full sync, `{sync_id, ids, done}`. `ids` are the posts it sends, newest first. */
    private const STATE_OPTION = 'structura_site_posts_sync';

    /** Option: changed posts not sent yet, post id => the address the cloud may know it by, or ''. */
    private const CHANGES_OPTION = 'structura_site_posts_changes';

    /** The post types campaigns publish: `Task_Runner::insert_wordpress_post()` writes no other. */
    private const POST_TYPES = ['post'];

    /** The cloud's limit for `posts` and for `removed`. */
    private const POSTS_PER_CALL = 200;

    /** Posts the cloud keeps per site. Older ones would be sent only to be dropped. */
    private const POSTS_MAX = 5000;

    private const EXCERPT_MAX = 300;

    /** Seconds in which further changes join a queued event. Also keeps events under half of the cloud's 120 calls an hour. */
    private const CHANGES_DELAY = MINUTE_IN_SECONDS;

    /** Seconds before a failed call is sent again; after the last one it is given up. */
    private const RETRY_DELAYS = [60, 300, 1800, 7200, 43200, 86400];

    /** @var array<int, string> Changes of this request, as in {@see self::CHANGES_OPTION}. */
    private static array $changes = [];

    /** Registers the background actions and what counts as a change. */
    public function init(): void
    {
        add_action(self::START_HOOK, [self::class, 'start']);
        add_action(self::PAGE_HOOK, [self::class, 'send_page'], 10, 3);
        add_action(self::CHANGES_HOOK, [self::class, 'send_changes'], 10, 1);

        // Fires in the background once per new plugin version.
        add_action(License_Manager::VERSION_SYNC_HOOK, [self::class, 'queue_full_sync_unless_done']);

        // Core hooks, because a person editing a post has no Structura event.
        // `post_updated` has the post as it was; the transition covers posts
        // published at their insert or by their schedule, which fire no update.
        add_action('transition_post_status', [self::class, 'on_transition_post_status'], 10, 3);
        add_action('post_updated', [self::class, 'on_post_updated'], 10, 3);
        // Not `deleted_post`: by then the categories an address can contain are gone.
        add_action('before_delete_post', [self::class, 'on_before_delete_post'], 10, 2);
    }

    /** Queues a full sync, unless one waits to begin. A sync that runs is replaced. */
    public static function queue_full_sync(): void
    {
        if ( ! function_exists('as_enqueue_async_action') || self::is_queued(self::START_HOOK)) {
            return;
        }
        as_enqueue_async_action(self::START_HOOK, [], STRUCTURA_AS_GROUP);
    }

    /** Queues a full sync on a connected site that never finished one. */
    public static function queue_full_sync_unless_done(): void
    {
        if (empty(self::state()['done']) && self::is_connected()) {
            self::queue_full_sync();
        }
    }

    /** Begins a full sync: lists the posts and queues the first page. */
    public static function start(): void
    {
        if ( ! self::is_connected()) {
            return;
        }
        // Stored before the posts are listed: from here on a change is kept
        // for an event, and one made earlier is in the list.
        $state = ['sync_id' => wp_generate_uuid4(), 'ids' => [], 'done' => false];
        update_option(self::STATE_OPTION, $state, false);
        // Exists from now on, so `fresh_option()` never meets a cached "no such option".
        add_option(self::CHANGES_OPTION, [], '', false);

        // The whole list at once: pages read later by offset would skip a post
        // whenever one before it goes away, and `done` would then delete its row.
        $state['ids'] = self::public_posts([
            'fields'      => 'ids',
            'orderby'     => ['date' => 'DESC', 'ID' => 'DESC'],
            'numberposts' => self::POSTS_MAX,
        ]);
        update_option(self::STATE_OPTION, $state, false);
        self::queue_page($state['sync_id'], 0);
    }

    /**
     * Sends one page of a full sync and queues the next one. The page after
     * the last post is the call that ends the sync.
     *
     * @param string $sync_id  The sync the page belongs to; a replaced one stops here.
     * @param int    $page     Zero-based.
     * @param int    $failures How often this page failed before.
     */
    public static function send_page($sync_id, $page, $failures = 0): void
    {
        $state = self::state();
        if (($state['sync_id'] ?? '') !== $sync_id || ! self::is_connected()) {
            return;
        }

        $ids   = array_slice($state['ids'], $page * self::POSTS_PER_CALL, self::POSTS_PER_CALL);
        $done  = $ids === [];
        $posts = $done ? [] : array_values(self::rows($ids));
        if ( ! $done && $posts === []) {
            self::queue_page($sync_id, $page + 1);
            return;
        }

        $result = self::post(['syncId' => $sync_id, 'done' => $done, 'posts' => $posts]);
        if ( ! self::is_accepted($result)) {
            self::retry(self::PAGE_HOOK, [$sync_id, $page], (int)$failures, $result);
            return;
        }
        if ( ! empty($result['body']['ignored'])) {
            // The cloud does not know this WordPress as the site: a copy.
            Log_Service::add('warning', '[site-posts] The cloud ignored the call; full sync stopped.', 0, 'site_posts.sync');
            return;
        }
        if ($done) {
            if ((self::state()['sync_id'] ?? '') === $sync_id) {
                update_option(self::STATE_OPTION, ['sync_id' => $sync_id, 'ids' => [], 'done' => true], false);
            }
            return;
        }
        self::queue_page($sync_id, $page + 1);
    }

    /**
     * Sends the changed posts: the public ones as they are now, the others by
     * the address they had.
     *
     * @param int $failures How often the event failed before.
     */
    public static function send_changes($failures = 0): void
    {
        $changes = self::changes();
        $batch   = array_slice($changes, 0, self::POSTS_PER_CALL, true);
        if ($batch === []) {
            return;
        }
        // Taken out first, so a change made during the call is not lost with them.
        update_option(self::CHANGES_OPTION, array_slice($changes, self::POSTS_PER_CALL, null, true), false);
        $sync_id = self::state()['sync_id'] ?? '';
        if ($sync_id === '' || ! self::is_connected()) {
            return;
        }

        $rows    = self::rows(array_keys($batch));
        $removed = array_values(array_unique(array_filter(array_diff_key($batch, $rows))));
        if ($rows !== [] || $removed !== []) {
            $result = self::post(['syncId' => $sync_id, 'done' => false, 'posts' => array_values($rows), 'removed' => $removed]);
            if ( ! self::is_accepted($result)) {
                update_option(self::CHANGES_OPTION, self::merge($batch, self::changes()), false);
                self::retry(self::CHANGES_HOOK, [], (int)$failures, $result);
                return;
            }
        }
        if (self::changes() !== []) {
            self::queue_changes();
        }
    }

    /**
     * Notes a post that becomes public.
     *
     * @param string         $new_status
     * @param string         $old_status
     * @param \WP_Post|mixed $post
     */
    public static function on_transition_post_status($new_status, $old_status, $post): void
    {
        if ($old_status !== 'publish' && $post instanceof \WP_Post && self::is_public($post)) {
            self::note_change($post->ID);
        }
    }

    /**
     * Notes a public post whose title or address changed, and one that is no
     * longer public. Any other save ends at these comparisons.
     *
     * @param int            $post_id
     * @param \WP_Post|mixed $after
     * @param \WP_Post|mixed $before
     */
    public static function on_post_updated($post_id, $after, $before): void
    {
        if ( ! $after instanceof \WP_Post || ! $before instanceof \WP_Post) {
            return;
        }
        $was_public = self::is_public($before);
        $is_public  = self::is_public($after);
        if ($was_public && ( ! $is_public || $before->post_name !== $after->post_name)) {
            self::note_change((int)$post_id, self::address($before));
        } elseif ($is_public && ( ! $was_public || $before->post_title !== $after->post_title)) {
            self::note_change((int)$post_id);
        }
    }

    /**
     * Notes a public post that is deleted without the trash.
     *
     * @param int            $post_id
     * @param \WP_Post|mixed $post
     */
    public static function on_before_delete_post($post_id, $post): void
    {
        if ($post instanceof \WP_Post && self::is_public($post)) {
            self::note_change((int)$post_id, self::address($post));
        }
    }

    /** Stores the changes of this request and queues their event. Runs on `shutdown`, once for a bulk edit. */
    public static function flush_changes(): void
    {
        $changes       = self::$changes;
        self::$changes = [];
        // Before the first full sync there is nothing to correct; it lists the post as it is then.
        if ($changes === [] || (self::state()['sync_id'] ?? '') === '' || ! self::is_connected()) {
            return;
        }
        update_option(self::CHANGES_OPTION, self::merge(self::changes(), $changes), false);
        self::queue_changes();
    }

    private static function note_change(int $post_id, string $address = ''): void
    {
        if (self::$changes === []) {
            add_action('shutdown', [self::class, 'flush_changes']);
        }
        self::$changes = self::merge(self::$changes, [$post_id => $address]);
    }

    /**
     * Returns both sets of changes. The first address of a post stays: it is
     * the one the cloud was told, whatever the post was called in between.
     *
     * @param array<int, string> $older
     * @param array<int, string> $newer
     *
     * @return array<int, string>
     */
    private static function merge(array $older, array $newer): array
    {
        foreach ($newer as $post_id => $address) {
            if (($older[$post_id] ?? '') === '') {
                $older[$post_id] = $address;
            }
        }

        return $older;
    }

    /** Queues the event that sends the changes, unless one waits. */
    private static function queue_changes(): void
    {
        if (function_exists('as_schedule_single_action') && ! self::is_queued(self::CHANGES_HOOK)) {
            as_schedule_single_action(time() + self::CHANGES_DELAY, self::CHANGES_HOOK, [], STRUCTURA_AS_GROUP);
        }
    }

    private static function queue_page(string $sync_id, int $page): void
    {
        as_enqueue_async_action(self::PAGE_HOOK, [$sync_id, $page], STRUCTURA_AS_GROUP);
    }

    /** Returns whether an action of the hook waits to run. One that runs does not count: it may have read its data already. */
    private static function is_queued(string $hook): bool
    {
        return as_get_scheduled_actions([
            'hook'     => $hook,
            'group'    => STRUCTURA_AS_GROUP,
            'status'   => \ActionScheduler_Store::STATUS_PENDING,
            'per_page' => 1,
        ], 'ids') !== [];
    }

    /**
     * Queues a failed call again, not before the cloud takes calls when it
     * said so, or gives it up. Changes stay stored for the next event.
     *
     * @param array<int, mixed> $args   The action's arguments without the number of failures.
     * @param array|\WP_Error   $result
     */
    private static function retry(string $hook, array $args, int $failures, $result): void
    {
        // The code only: never the token, an address or a title.
        Log_Service::add('warning', '[site-posts] Sync call failed.', 0, 'site_posts.sync', [
            'code'     => is_wp_error($result) ? $result->get_error_code() : $result['code'],
            'failures' => $failures + 1,
        ]);
        if ( ! isset(self::RETRY_DELAYS[$failures])) {
            return;
        }
        $resets_at = is_wp_error($result) ? 0 : (int)(($result['body']['resetsAt'] ?? 0) / 1000) + 1;
        as_schedule_single_action(
            max(time() + self::RETRY_DELAYS[$failures], $resets_at),
            $hook,
            array_merge($args, [$failures + 1]),
            STRUCTURA_AS_GROUP
        );
    }

    /**
     * @param array<string, mixed> $payload
     *
     * @return array|\WP_Error
     */
    private static function post(array $payload)
    {
        // The cloud ignores a call from a WordPress that is not the site's own (a copy).
        $payload = ['siteUrl' => Public_Site_Profile::load()->homeUrl] + $payload;

        return Cloud_Client::post(self::ENDPOINT, $payload, ['timeout' => 60]);
    }

    /** @param array|\WP_Error $result */
    private static function is_accepted($result): bool
    {
        return ! is_wp_error($result) && $result['code'] === 200 && ! empty($result['body']['success']);
    }

    /** Returns whether the site is connected with a key. An anonymous workspace has a token only. */
    private static function is_connected(): bool
    {
        $license = Key_Manager::get_license_payload();

        return is_array($license) && ! empty($license['key']) && ! empty($license['api_token']);
    }

    /** @return array{sync_id?: string, ids?: int[], done?: bool} */
    private static function state(): array
    {
        return self::fresh_option(self::STATE_OPTION);
    }

    /** @return array<int, string> */
    private static function changes(): array
    {
        return self::fresh_option(self::CHANGES_OPTION);
    }

    /** Returns an option as stored now: a queue run lasts long enough for another request to change it. */
    private static function fresh_option(string $name): array
    {
        wp_cache_delete($name, 'options');
        $value = get_option($name, []);

        return is_array($value) ? $value : [];
    }

    private static function is_public(\WP_Post $post): bool
    {
        return $post->post_status === 'publish'
            && $post->post_password === ''
            && in_array($post->post_type, self::POST_TYPES, true);
    }

    /**
     * Returns what {@see self::is_public()} says yes to, as a query.
     *
     * @param array<string, mixed> $args
     */
    private static function public_posts(array $args): array
    {
        return get_posts($args + [
            'post_type'    => self::POST_TYPES,
            'post_status'  => 'publish',
            'has_password' => false,
        ]);
    }

    /** Returns the address readers use, also for a post as it was before a save. */
    private static function address(\WP_Post $post): string
    {
        return esc_url_raw(Public_Site_Profile::load()->permalink_for_post($post));
    }

    /**
     * Returns the posts of these ids as the endpoint takes them, by id. Left
     * out: posts that are not public now, have no title or are on another host.
     *
     * @param int[] $ids
     *
     * @return array<int, array<string, mixed>>
     */
    private static function rows(array $ids): array
    {
        $profile = Public_Site_Profile::load();
        $hosts   = [self::host($profile->homeUrl), self::host($profile->publicUrl)];
        $rows    = [];
        foreach (self::public_posts(['include' => $ids, 'orderby' => 'post__in', 'numberposts' => count($ids)]) as $post) {
            $url   = esc_url_raw($profile->permalink_for_post($post));
            $title = sanitize_text_field(get_the_title($post));
            if ($title === '' || ! in_array(self::host($url), $hosts, true)) {
                continue;
            }
            $rows[$post->ID] = [
                'url'         => $url,
                'title'       => $title,
                'slug'        => $post->post_name,
                'wpPostId'    => $post->ID,
                'publishedAt' => (int)get_post_timestamp($post) * 1000,
                'modifiedAt'  => (int)get_post_timestamp($post, 'modified') * 1000,
            ] + array_filter([
                'excerpt'        => self::excerpt($post),
                // Known only for posts Structura wrote. Without one the post
                // counts for every language, so the site's own is not guessed.
                'language'       => sanitize_text_field((string)get_post_meta($post->ID, '_structura_content_language', true)),
                'focusKeyphrase' => self::focus_keyphrase($post->ID),
            ]);
        }

        return $rows;
    }

    private static function host(string $url): string
    {
        return (string)preg_replace('/^www\./', '', strtolower((string)wp_parse_url($url, PHP_URL_HOST)));
    }

    /** Returns the meta description, or the excerpt a person wrote. */
    private static function excerpt(\WP_Post $post): string
    {
        $text = Channel_Event_Forwarder::expanded_seo_meta($post->ID, '_yoast_wpseo_metadesc', 'rank_math_description');
        // A template stays unfilled when the SEO plugin that wrote it is gone.
        if ($text === '' || preg_match('/%%\w+%%|%\w+%/', $text)) {
            $text = $post->post_excerpt;
        }

        return mb_substr(sanitize_text_field($text), 0, self::EXCERPT_MAX);
    }

    /** Returns the main focus keyphrase; Rank Math stores further ones behind a comma. */
    private static function focus_keyphrase(int $post_id): string
    {
        $keyphrase = (string)get_post_meta($post_id, '_yoast_wpseo_focuskw', true);
        if ($keyphrase === '') {
            $keyphrase = explode(',', (string)get_post_meta($post_id, 'rank_math_focus_keyword', true))[0];
        }

        return sanitize_text_field($keyphrase);
    }
}
