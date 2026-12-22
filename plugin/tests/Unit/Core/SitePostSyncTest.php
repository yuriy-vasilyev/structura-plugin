<?php

namespace Structura\Tests\Unit\Core;

use Brain\Monkey\Functions;
use Structura\Core\Key_Manager;
use Structura\Core\License_Manager;
use Structura\Core\Site_Post_Sync;
use Structura\Tests\Unit\TestCase;

/**
 * The plugin reports the site's published posts to the cloud.
 *
 * WordPress is a small in-memory site here (options, posts, Action Scheduler's
 * queue) and the cloud is the answer to `wp_remote_post`. Everything between
 * the two is the real code. The wire contract is the one of
 * `functions/src/site-posts/endpoints.ts`. Spec: specs/site-post-index.md §4.2.
 *
 * @covers \Structura\Core\Site_Post_Sync
 *
 * @runTestsInSeparateProcesses
 * @preserveGlobalState disabled
 */
class SitePostSyncTest extends TestCase
{
    private const PUBLISHED = 1700000000;

    /** @var array<string, mixed> */
    private $options = [];
    /** @var array<int, \WP_Post> */
    private $posts = [];
    /** @var array<int, array<string, mixed>> */
    private $meta = [];
    /** @var array<int, array{hook: string, args: array, at: int}> */
    private $queue = [];
    /** @var array<string, array<int, array{0: callable, 1: int}>> */
    private $hooks = [];
    /** @var array<int, array<string, mixed>> Bodies of the calls to /syncSitePosts. */
    private $calls = [];
    /** @var array<int, array<string, mixed>> The arguments of those calls. */
    private $requests = [];
    /** @var callable */
    private $cloud;
    /** @var string */
    private $home = 'https://example.com';
    /** @var int */
    private $permalinks = 0;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['STRUCTURA_VERSION' => '2.54.0', 'STRUCTURA_API_BASE' => 'https://cloud.example.test'] as $name => $value) {
            if ( ! defined($name)) {
                define($name, $value);
            }
        }

        $this->cloud = static function (array $body): array {
            return [200, ['success' => true, 'stored' => count($body['posts']), 'skipped' => 0]];
        };

        $this->stub_storage();
        $this->stub_posts();
        $this->stub_action_scheduler();
        $this->stub_http();

        Key_Manager::save_license_payload($this->license());
        (new Site_Post_Sync())->init();
    }

    private function license(): array
    {
        return ['key' => 'ST-TEST', 'api_token' => 'secret-token', 'activation_id' => 'act-1', 'plan' => 'cloud', 'status' => 'active'];
    }

    private function stub_storage(): void
    {
        Functions\when('get_option')->alias(function ($key, $default = false) {
            return $this->options[$key] ?? $default;
        });
        Functions\when('update_option')->alias(function ($key, $value) {
            $this->options[$key] = $value;
            return true;
        });
        Functions\when('add_option')->alias(function ($key, $value) {
            $this->options[$key] = $this->options[$key] ?? $value;
            return true;
        });
        Functions\when('delete_option')->alias(function ($key) {
            unset($this->options[$key]);
            return true;
        });
        Functions\when('wp_cache_delete')->justReturn(true);
        Functions\when('maybe_serialize')->alias('serialize');
        Functions\when('maybe_unserialize')->alias('unserialize');
        Functions\when('wp_generate_password')->justReturn(str_repeat('k', 64));
        Functions\when('wp_generate_uuid4')->alias(static function () {
            static $n = 0;
            $n++;
            return "sync-$n";
        });
        Functions\when('add_action')->alias(function ($hook, $callback, $priority = 10, $args = 1) {
            $this->hooks[$hook][] = [$callback, $args];
            return true;
        });
        Functions\when('remove_action')->justReturn(true);
    }

    private function stub_posts(): void
    {
        Functions\when('home_url')->alias(function ($path = '') {
            return $this->home . $path;
        });
        Functions\when('get_site_url')->alias(function () {
            return $this->home;
        });
        Functions\when('get_bloginfo')->justReturn('Site');
        Functions\when('get_theme_mod')->justReturn(0);
        Functions\when('get_site_icon_url')->justReturn('');
        // The part of WP_Query the sync relies on; an argument it does not know is a failure.
        Functions\when('get_posts')->alias(function (array $args) {
            $known = ['post_type', 'post_status', 'has_password', 'orderby', 'order', 'numberposts', 'fields', 'include'];
            $this->assertSame([], array_diff(array_keys($args), $known));
            $found = array_filter($this->posts, static function ($post) use ($args) {
                return in_array($post->post_type, (array)$args['post_type'], true)
                    && $post->post_status === $args['post_status']
                    && ($args['has_password'] !== false || $post->post_password === '')
                    && ( ! isset($args['include']) || in_array($post->ID, $args['include'], true));
            });
            if (($args['orderby'] ?? '') === 'post__in') {
                $order = array_flip($args['include']);
                usort($found, static function ($a, $b) use ($order) {
                    return $order[$a->ID] <=> $order[$b->ID];
                });
            } else {
                $this->assertSame(['date' => 'DESC', 'ID' => 'DESC'], $args['orderby']);
                usort($found, static function ($a, $b) {
                    return [$b->published, $b->ID] <=> [$a->published, $a->ID];
                });
            }
            $found = array_slice($found, 0, $args['numberposts']);
            return ($args['fields'] ?? '') === 'ids' ? array_column($found, 'ID') : $found;
        });
        Functions\when('get_post')->alias(function ($post) {
            return $post instanceof \WP_Post ? $post : ($this->posts[$post] ?? null);
        });
        Functions\when('get_permalink')->alias(function ($post) {
            $this->permalinks++;
            $post = get_post($post);
            return $post->link ?? $this->home . '/' . $post->post_name . '/';
        });
        Functions\when('get_post_field')->alias(static function ($field, $post) {
            return get_post($post)->$field ?? '';
        });
        Functions\when('get_the_title')->alias(static function ($post) {
            return get_post($post)->post_title;
        });
        Functions\when('get_post_timestamp')->alias(static function ($post, $field = 'date') {
            return $field === 'modified' ? $post->modified : $post->published;
        });
        Functions\when('get_post_meta')->alias(function ($id, $key) {
            return $this->meta[$id][$key] ?? '';
        });
    }

    private function stub_action_scheduler(): void
    {
        $add = function ($at, $hook, $args) {
            $this->queue[] = ['hook' => $hook, 'args' => $args, 'at' => $at];
            return count($this->queue);
        };
        Functions\when('as_enqueue_async_action')->alias(static function ($hook, $args = [], $group = '') use ($add) {
            return $add(0, $hook, $args);
        });
        Functions\when('as_schedule_single_action')->alias(static function ($at, $hook, $args = [], $group = '') use ($add) {
            return $add($at, $hook, $args);
        });
        Functions\when('as_get_scheduled_actions')->alias(function (array $args) {
            $this->assertSame(\ActionScheduler_Store::STATUS_PENDING, $args['status']);
            return array_keys(array_filter($this->queue, static function ($action) use ($args) {
                return $action['hook'] === $args['hook'];
            }));
        });
    }

    private function stub_http(): void
    {
        Functions\when('wp_remote_post')->alias(function ($url, $args) {
            $body = json_decode($args['body'], true);
            if (substr($url, -strlen('/syncSitePosts')) !== '/syncSitePosts') {
                return ['code' => 200, 'body' => json_encode($this->other_answer($url))];
            }
            $this->calls[]    = $body;
            $this->requests[] = $args;
            $answer           = ($this->cloud)($body);
            return $answer instanceof \WP_Error ? $answer : ['code' => $answer[0], 'body' => json_encode($answer[1])];
        });
        Functions\when('wp_remote_retrieve_response_code')->alias(static function ($response) {
            return $response['code'];
        });
        Functions\when('wp_remote_retrieve_body')->alias(static function ($response) {
            return $response['body'];
        });
    }

    /** Returns what the cloud's other endpoints answer when a key is activated. */
    private function other_answer(string $url): array
    {
        return strpos($url, '/activateLicense') !== false
            ? ['success' => true, 'apiToken' => 'new-token', 'activationSecret' => 's', 'activationId' => 'act-2', 'plan' => 'cloud']
            : ['success' => true, 'personas' => [['id' => 'p']]];
    }

    private function add_post(int $id, array $over = []): \WP_Post
    {
        $post = new \WP_Post($id);
        $over += [
            'post_type'     => 'post',
            'post_status'   => 'publish',
            'post_password' => '',
            'post_title'    => "Post $id",
            'post_name'     => "post-$id",
            'post_excerpt'  => '',
            'published'     => self::PUBLISHED + $id,
            'modified'      => self::PUBLISHED + $id + 5,
        ];
        foreach ($over as $field => $value) {
            $post->$field = $value;
        }
        return $this->posts[$id] = $post;
    }

    private function fire(string $hook, ...$args): void
    {
        foreach ($this->hooks[$hook] ?? [] as [$callback, $accepted]) {
            call_user_func_array($callback, array_slice($args, 0, $accepted));
        }
    }

    /** Ends the request, as PHP does after the answer. */
    private function end_request(): void
    {
        $this->fire('shutdown');
        unset($this->hooks['shutdown']);
    }

    /** Runs the oldest action in the queue. */
    private function run_next(): void
    {
        $action = array_shift($this->queue);
        $this->fire($action['hook'], ...array_values($action['args']));
    }

    private function run_queue(): void
    {
        for ($runs = 0; $this->queue !== []; $runs++) {
            $this->assertLessThan(200, $runs, 'the queue never empties');
            $this->run_next();
        }
    }

    /** What WordPress does when a post is saved: writes it, then fires its hooks. */
    private function save(int $id, array $changes): void
    {
        $before = clone $this->posts[$id];
        foreach ($changes as $field => $value) {
            $this->posts[$id]->$field = $value;
        }
        $this->fire('transition_post_status', $this->posts[$id]->post_status, $before->post_status, $this->posts[$id]);
        $this->fire('post_updated', $id, $this->posts[$id], $before);
    }

    private function full_sync(): void
    {
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->calls = [];
    }

    private function ids(array $call): array
    {
        return array_column($call['posts'], 'wpPostId');
    }

    /** @test */
    public function a_full_sync_sends_the_newest_posts_first_and_ends_with_done(): void
    {
        for ($id = 1; $id <= 401; $id++) {
            $this->add_post($id);
        }

        Site_Post_Sync::queue_full_sync();
        $this->assertSame([], $this->calls, 'asking for a sync sends nothing itself');
        $this->run_queue();

        $this->assertSame([range(401, 202), range(201, 2), [1], []], array_map([$this, 'ids'], $this->calls));
        $this->assertSame([false, false, false, true], array_column($this->calls, 'done'));
        $this->assertSame(['sync-1'], array_unique(array_column($this->calls, 'syncId')));

        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertSame('sync-2', end($this->calls)['syncId']);
    }

    /** @test */
    public function a_post_is_sent_as_the_cloud_reads_it(): void
    {
        $this->add_post(7, ['post_title' => 'Dogs &amp; <em>cats</em>', 'post_excerpt' => 'About dogs.']);
        $this->meta[7] = [
            '_yoast_wpseo_focuskw'        => 'havanese puppy',
            '_structura_content_language' => 'de-AT',
        ];

        Site_Post_Sync::queue_full_sync();
        $this->run_queue();

        $this->assertSame([
            'siteUrl'       => 'https://example.com',
            'syncId'        => 'sync-1',
            'done'          => false,
            'posts'         => [[
                'url'            => 'https://example.com/post-7/',
                'title'          => 'Dogs &amp; cats',
                'slug'           => 'post-7',
                'wpPostId'       => 7,
                'publishedAt'    => (self::PUBLISHED + 7) * 1000,
                'modifiedAt'     => (self::PUBLISHED + 12) * 1000,
                'excerpt'        => 'About dogs.',
                'language'       => 'de-AT',
                'focusKeyphrase' => 'havanese puppy',
            ]],
            // What `Cloud_Client` adds to every call.
            'pluginVersion' => STRUCTURA_VERSION,
            'surface'       => 'wp',
            'activation_id' => 'act-1',
            'activationId'  => 'act-1',
            'licenseKey'    => 'ST-TEST',
        ], $this->calls[0]);
        $this->assertSame('Bearer secret-token', $this->requests[0]['headers']['Authorization']);
    }

    /** @test */
    public function fields_the_site_does_not_know_are_left_out(): void
    {
        $this->add_post(7);
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertSame(['url', 'title', 'slug', 'wpPostId', 'publishedAt', 'modifiedAt'], array_keys($this->calls[0]['posts'][0]));
    }

    /** @test */
    public function only_the_main_keyphrase_of_rank_math_is_sent(): void
    {
        $this->add_post(7);
        $this->meta[7] = ['rank_math_focus_keyword' => ' puppy cost ,puppy price'];
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertSame('puppy cost', $this->calls[0]['posts'][0]['focusKeyphrase']);
    }

    /** @test */
    public function the_meta_description_is_the_excerpt_unless_it_is_an_unfilled_template(): void
    {
        $this->add_post(8, ['post_excerpt' => 'Own excerpt']);
        $this->add_post(7, ['post_excerpt' => 'Own excerpt']);
        $this->add_post(6, ['post_excerpt' => str_repeat('ä', 400)]);
        $this->meta = [
            8 => ['_yoast_wpseo_metadesc' => 'Saves 20% on food'],
            7 => ['_yoast_wpseo_metadesc' => '%%title%% %%sep%% dogs'],
        ];
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertSame(
            ['Saves 20% on food', 'Own excerpt', str_repeat('ä', 300)],
            array_column($this->calls[0]['posts'], 'excerpt')
        );
    }

    /** @test */
    public function only_public_posts_on_the_sites_own_host_are_sent(): void
    {
        $this->add_post(1);
        $this->add_post(2, ['post_status' => 'draft']);
        $this->add_post(3, ['post_status' => 'private']);
        $this->add_post(4, ['post_type' => 'page']);
        $this->add_post(5, ['post_password' => 'x']);
        $this->add_post(6, ['link' => 'https://other.test/post-6/']);
        $this->add_post(7, ['link' => 'https://de.example.com/post-7/']);
        $this->add_post(8, ['link' => 'https://www.example.com/post-8/']);
        $this->add_post(9, ['post_title' => '']);

        Site_Post_Sync::queue_full_sync();
        $this->run_queue();

        $this->assertSame([[8, 1], []], array_map([$this, 'ids'], $this->calls));
    }

    /** @test */
    public function a_site_whose_public_pages_are_elsewhere_sends_those_addresses(): void
    {
        $this->options['structura_public_site_profile'] = ['isHeadless' => true, 'publicUrl' => 'https://www.shop.test', 'defaultPermalinkLang' => 'en'];
        $this->add_post(1);
        $this->full_sync();

        $this->save(1, ['post_status' => 'trash', 'post_name' => 'post-1__trashed']);
        $this->end_request();
        $this->run_queue();

        $this->assertSame(['https://www.shop.test/en/blog/post-1'], $this->calls[0]['removed']);
    }

    /** @test */
    public function a_failed_page_is_sent_again_before_the_next_one(): void
    {
        for ($id = 1; $id <= 201; $id++) {
            $this->add_post($id);
        }
        $answers     = [[500, ['success' => false]], new \WP_Error('http', 'timeout')];
        $ok          = $this->cloud;
        $this->cloud = static function (array $body) use (&$answers, $ok) {
            return array_shift($answers) ?? $ok($body);
        };

        Site_Post_Sync::queue_full_sync();
        $this->run_next();
        $this->run_next();
        $this->assertCount(1, $this->queue);
        $this->assertGreaterThan(time(), $this->queue[0]['at']);
        $this->run_queue();

        $this->assertSame([range(201, 2), range(201, 2), range(201, 2), [1], []], array_map([$this, 'ids'], $this->calls));
    }

    /** @test */
    public function a_cloud_without_the_endpoint_is_asked_a_few_times_and_the_next_plugin_version_tries_again(): void
    {
        $this->add_post(1);
        $this->cloud = static function () {
            return [404, null];
        };
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertCount(7, $this->calls);
        $this->assertNotContains(true, array_column($this->calls, 'done'));

        $this->fire(License_Manager::VERSION_SYNC_HOOK);
        $this->assertCount(1, $this->queue);
    }

    /** @test */
    public function a_full_hour_waits_until_the_cloud_takes_calls_again(): void
    {
        $this->add_post(1);
        $resets      = time() + 3000;
        $this->cloud = static function () use ($resets) {
            return [429, ['success' => false, 'error' => 'rate_limited', 'resetsAt' => $resets * 1000]];
        };
        Site_Post_Sync::queue_full_sync();
        $this->run_next();
        $this->run_next();
        $this->assertGreaterThanOrEqual($resets, $this->queue[0]['at']);
    }

    /** @test */
    public function a_huge_site_stops_at_what_the_index_keeps(): void
    {
        for ($id = 1; $id <= 5300; $id++) {
            $this->add_post($id);
        }
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertCount(26, $this->calls);
        $this->assertSame(range(5300, 5101), $this->ids($this->calls[0]));
        $this->assertSame(range(500, 301), $this->ids($this->calls[24]));
        $this->assertTrue($this->calls[25]['done']);
    }

    /** @test */
    public function a_copy_of_the_site_never_ends_a_sync_and_names_no_live_address(): void
    {
        // The copy holds the live site's token, and `done` would delete the live site's rows.
        $this->home = 'https://staging.example.com';
        for ($id = 1; $id <= 201; $id++) {
            $this->add_post($id);
        }
        // The cloud knows the site's hosts and says when the caller is not one of them.
        $this->cloud = static function (array $body) {
            return [200, ['success' => true, 'stored' => 0, 'skipped' => count($body['posts']), 'ignored' => true]];
        };
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertCount(1, $this->calls);
        $this->assertSame('https://staging.example.com', $this->calls[0]['siteUrl']);
        $this->assertFalse($this->calls[0]['done']);

        $this->calls = [];
        $this->save(1, ['post_status' => 'trash', 'post_name' => 'post-1__trashed']);
        $this->end_request();
        $this->run_queue();
        // An address on the copy matches no live row; a post id would.
        $this->assertSame(['https://staging.example.com/post-1/'], $this->calls[0]['removed']);
    }

    /** @test */
    public function a_sync_the_cloud_ignored_does_not_count_as_done(): void
    {
        // A copy without posts sends the last call at once. The next plugin version tries again.
        $this->cloud = static function () {
            return [200, ['success' => true, 'stored' => 0, 'skipped' => 0, 'ignored' => true]];
        };
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertCount(1, $this->calls);
        $this->assertTrue($this->calls[0]['done']);

        $this->calls = [];
        Site_Post_Sync::queue_full_sync_unless_done();
        $this->run_queue();
        $this->assertCount(1, $this->calls);
    }

    /** @test */
    public function a_page_of_which_the_cloud_took_no_post_does_not_stop_the_sync(): void
    {
        for ($id = 1; $id <= 201; $id++) {
            $this->add_post($id);
        }
        $this->cloud = static function (array $body) {
            return [200, ['success' => true, 'stored' => 0, 'skipped' => count($body['posts'])]];
        };
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();
        $this->assertCount(3, $this->calls);
        $this->assertTrue($this->calls[2]['done']);
    }

    /** @test */
    public function a_new_sync_ends_the_one_that_runs(): void
    {
        for ($id = 1; $id <= 300; $id++) {
            $this->add_post($id);
        }
        Site_Post_Sync::queue_full_sync();
        $this->run_next();
        $this->run_next();
        Site_Post_Sync::queue_full_sync();
        Site_Post_Sync::queue_full_sync();
        $this->queue = array_reverse($this->queue);
        $this->run_queue();
        $this->assertSame(['sync-1', 'sync-2', 'sync-2', 'sync-2'], array_column($this->calls, 'syncId'));
    }

    /** @test */
    public function many_saves_queue_one_event_with_the_id_of_the_last_full_sync(): void
    {
        foreach ([1, 2, 3, 4] as $id) {
            $this->add_post($id);
        }
        $this->add_post(5, ['post_status' => 'draft']);
        $this->full_sync();

        $this->save(1, ['post_title' => 'New title']);
        $this->save(1, ['post_title' => 'Newer title']);
        $this->save(2, ['post_name' => 'renamed']);
        $this->end_request();
        $this->save(3, ['post_status' => 'draft']);
        $this->save(4, ['post_status' => 'trash', 'post_name' => 'post-4__trashed']);
        $this->save(5, ['post_status' => 'publish']);
        $this->end_request();

        $this->assertSame([], $this->calls, 'nothing is sent while someone waits');
        $this->assertCount(1, $this->queue);
        $this->assertGreaterThan(time(), $this->queue[0]['at']);
        $this->run_queue();

        $this->assertCount(1, $this->calls);
        $this->assertSame('sync-1', $this->calls[0]['syncId']);
        $this->assertFalse($this->calls[0]['done']);
        $this->assertSame([1 => 'Newer title', 2 => 'Post 2', 5 => 'Post 5'], array_column($this->calls[0]['posts'], 'title', 'wpPostId'));
        $this->assertSame('https://example.com/renamed/', $this->calls[0]['posts'][1]['url']);
        $this->assertSame(['https://example.com/post-3/', 'https://example.com/post-4/'], $this->calls[0]['removed']);
    }

    /** @test */
    public function a_post_that_was_renamed_and_then_left_is_removed_at_the_address_the_cloud_knows(): void
    {
        $this->add_post(1);
        $this->full_sync();
        $this->save(1, ['post_name' => 'renamed']);
        $this->end_request();
        $this->save(1, ['post_status' => 'private']);
        $this->end_request();
        $this->run_queue();
        $this->assertSame([], $this->calls[0]['posts']);
        $this->assertSame(['https://example.com/post-1/'], $this->calls[0]['removed']);
    }

    /** @test */
    public function publishing_a_new_or_a_scheduled_post_is_a_change(): void
    {
        $this->full_sync();
        // Neither fires `post_updated`.
        $this->fire('transition_post_status', 'publish', 'new', $this->add_post(1));
        $this->fire('transition_post_status', 'publish', 'future', $this->add_post(2));
        $this->end_request();
        $this->run_queue();
        $this->assertSame([1, 2], $this->ids($this->calls[0]));
    }

    /** @test */
    public function deleting_a_post_for_good_is_a_change(): void
    {
        $post = $this->add_post(1);
        $this->full_sync();
        $this->fire('before_delete_post', 1, $post);
        unset($this->posts[1]);
        $this->end_request();
        $this->run_queue();
        $this->assertSame(['https://example.com/post-1/'], $this->calls[0]['removed']);
    }

    /** @test */
    public function a_save_that_changes_nothing_the_index_holds_costs_nothing(): void
    {
        $this->add_post(1);
        $this->add_post(2, ['post_status' => 'draft']);
        $this->add_post(3, ['post_type' => 'page']);
        $this->full_sync();
        $before           = $this->options;
        $this->permalinks = 0;

        $this->save(1, ['post_content' => 'New text']);
        $this->save(2, ['post_title' => 'Still a draft']);
        $this->save(3, ['post_title' => 'A page', 'post_status' => 'trash']);
        $this->fire('before_delete_post', 2, $this->posts[2]);
        $this->end_request();

        $this->assertSame([], $this->queue);
        $this->assertSame($before, $this->options);
        $this->assertSame(0, $this->permalinks);
    }

    /** @test */
    public function a_failed_change_event_keeps_its_posts_and_takes_later_ones_along(): void
    {
        $this->add_post(1);
        $this->add_post(2);
        $this->full_sync();
        $ok          = $this->cloud;
        $this->cloud = static function () {
            return [500, ['success' => false]];
        };
        $this->save(1, ['post_status' => 'draft']);
        $this->end_request();
        $this->run_next();
        $this->cloud = $ok;
        $this->save(2, ['post_title' => 'New']);
        $this->end_request();

        $this->assertCount(1, $this->queue);
        $this->run_queue();
        $this->assertCount(2, $this->calls);
        $this->assertSame(['https://example.com/post-1/'], $this->calls[1]['removed']);
        $this->assertSame([2], $this->ids($this->calls[1]));
    }

    /** @test */
    public function a_change_made_while_an_event_is_sent_gets_an_event_of_its_own(): void
    {
        $this->add_post(1);
        $this->add_post(2);
        $this->full_sync();
        $ok          = $this->cloud;
        $this->cloud = function (array $body) use ($ok) {
            if (count($this->calls) === 1) {
                $this->save(2, ['post_title' => 'New']);
                $this->end_request();
            }
            return $ok($body);
        };
        $this->save(1, ['post_title' => 'New']);
        $this->end_request();
        $this->run_queue();
        $this->assertSame([[1], [2]], array_map([$this, 'ids'], $this->calls));
    }

    /** @test */
    public function a_bulk_change_is_sent_in_calls_of_200(): void
    {
        for ($id = 1; $id <= 450; $id++) {
            $this->add_post($id);
        }
        $this->full_sync();
        for ($id = 1; $id <= 450; $id++) {
            $this->save($id, $id % 2 ? ['post_title' => 'New'] : ['post_status' => 'draft']);
        }
        $this->end_request();
        $this->run_queue();
        $this->assertCount(3, $this->calls);
        $this->assertSame(225, array_sum(array_map(static function ($call) {
            return count($call['posts']);
        }, $this->calls)));
        $this->assertSame(225, array_sum(array_map(static function ($call) {
            return count($call['removed']);
        }, $this->calls)));
    }

    /** @test */
    public function a_site_without_a_key_sends_and_stores_nothing(): void
    {
        $this->add_post(1);
        $this->full_sync();
        Key_Manager::save_license_payload(['api_token' => 'anonymous', 'plan' => 'none', 'status' => 'active']);
        $before = $this->options;

        $this->save(1, ['post_title' => 'New']);
        $this->end_request();
        $this->fire(License_Manager::VERSION_SYNC_HOOK);
        $this->assertSame([], $this->queue);
        Site_Post_Sync::queue_full_sync();
        $this->run_queue();

        $this->assertSame([], $this->calls);
        $this->assertSame($before, $this->options);
    }

    /** @test */
    public function a_change_before_the_first_full_sync_waits_for_it(): void
    {
        $this->add_post(1);
        $this->save(1, ['post_title' => 'New']);
        $this->end_request();
        $this->assertSame([], $this->queue);
    }

    /** @test */
    public function an_update_of_the_plugin_syncs_once(): void
    {
        $this->add_post(1);
        $this->fire(License_Manager::VERSION_SYNC_HOOK);
        $this->run_queue();
        $this->assertCount(2, $this->calls);

        $this->fire(License_Manager::VERSION_SYNC_HOOK);
        $this->assertSame([], $this->queue);
    }

    /** @test */
    public function connecting_the_site_with_its_key_queues_a_full_sync(): void
    {
        Functions\when('rest_url')->justReturn('https://example.com/wp-json/');
        $this->add_post(1);
        $this->full_sync();

        $this->assertTrue(License_Manager::activate('ST-NEW')['success']);

        $this->assertSame([], $this->calls, 'the person who connects does not wait for it');
        $this->run_queue();
        $this->assertSame([[1], []], array_map([$this, 'ids'], $this->calls));
        $this->assertSame('act-2', $this->calls[0]['activationId']);
    }
}
