<?php

namespace Structura\Tests\Unit\Scheduler;

use Brain\Monkey\Actions;
use Brain\Monkey\Functions;
use Mockery;
use Structura\Scheduler\Task_Runner;
use Structura\Tests\Unit\TestCase;

/**
 * An article stored in the customer portal reaches WordPress through the
 * delivery poller (specs/free-first-article.md §7).
 *
 * The payload is `plugin/tests/fixtures/portal-handover-payload.json`, made
 * by the cloud's real `buildWpPayloadFromPost` from a post edited in the
 * portal; `functions/src/headless/posts/__tests__/wpHandover.test.ts` fails
 * when the builder and the fixture drift apart. The real `apply_blueprint`,
 * `Block_Serializer` and image sideload run; WordPress, the media library
 * and the network are faked at their functions.
 *
 * @covers \Structura\Scheduler\Task_Runner
 *
 * @runTestsInSeparateProcesses
 * @preserveGlobalState disabled
 */
class PortalHandoverTest extends TestCase
{
    private const FIXTURE = __DIR__ . '/../../fixtures/portal-handover-payload.json';

    private const POST_ID = 101;

    /** @var string */
    private $upload_dir = '';

    protected function tearDown(): void
    {
        if ($this->upload_dir !== '' && is_dir($this->upload_dir)) {
            array_map('unlink', glob($this->upload_dir . '/*') ?: []);
            rmdir($this->upload_dir);
        }
        Mockery::close();
        parent::tearDown();
    }

    /** @test */
    public function a_portal_article_inserts_as_a_draft_once_with_its_images_and_sections(): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        $this->assertIsArray($payload, 'The fixture must be the JSON the cloud builder writes.');
        $wp = $this->fake_wordpress();

        $runner = new Task_Runner();
        $first  = $runner->apply_blueprint($payload);
        // The poller pulls the same queue item again (a lost acknowledgment,
        // or the button pressed twice): the run id finds the post.
        $second = $runner->apply_blueprint($payload);

        $this->assertSame(self::POST_ID, $first['post_id']);
        $this->assertSame([], $first['image_failures']);
        $this->assertSame(self::POST_ID, $second['post_id']);
        $this->assertSame([], $second['image_failures'], 'Both images were saved the first time.');
        $this->assertCount(1, $wp->inserts, 'One draft, however often it is pulled.');

        $insert = $wp->inserts[0];
        $this->assertSame('draft', $insert['post_status']);
        $this->assertSame($payload['ai_output']['title'], $insert['post_title']);
        $this->assertSame('keep-sourdough-starter-alive-holiday', $insert['post_name']);
        $this->assertSame(7, $insert['post_author']);
        $this->assertSame('run-handover-1', $insert['meta_input']['_structura_campaign_run_id']);

        $content = $wp->content;
        // The image added in the portal editor: printed as the builder wrote
        // it, a valid image block with its public URL, escaped alt and caption.
        $this->assertStringContainsString(
            '<!-- wp:image {"sizeSlug":"large","linkDestination":"none"} -->' . "\n"
            . '<figure class="wp-block-image size-large"><img src="https://storage.googleapis.com/structura-headless-media/headless-media/ws-1/act-1/editor-upload.webp" alt="The &quot;after&quot; jar &lt;fresh&gt;"/>'
            . '<figcaption class="wp-element-caption">Fed with <strong>rye</strong> &amp; water</figcaption></figure>' . "\n"
            . '<!-- /wp:image -->',
            $content
        );
        // The body image was copied into the media library and took the
        // placeholder's place.
        $this->assertStringNotContainsString('<!-- structura:image -->', $content);
        $this->assertStringContainsString(
            '<img class="wp-image-502" src="https://example.test/wp-content/uploads/502.png" alt="Bubbles in a fed starter"/>',
            $content
        );
        $this->assertLessThan(
            strpos($content, 'Feed it with equal weights'),
            strpos($content, 'wp-image-502'),
            'The body image stays where it was in the portal.'
        );
        // Featured image: fetched from its public URL and set as the thumbnail.
        $this->assertSame([
            $payload['images']['featured']['url'],
            $payload['images']['body']['url'],
        ], $wp->fetched);
        $this->assertSame([self::POST_ID => 501], $wp->thumbnails);

        // Lists keep every item, a leading year included.
        $this->assertStringContainsString('<li>2024 harvest flour, unbleached</li>', $content);
        $this->assertStringContainsString('<li>A kitchen scale</li>', $content);
        // Action steps, FAQ and references once each, in the plugin's own markup.
        $this->assertSame(1, substr_count($content, 'Before you leave'));
        $this->assertSame(1, substr_count($content, 'How long can a starter go unfed?'));
        $this->assertSame(1, substr_count($content, 'Wild yeast'));
        $this->assertStringContainsString('<ol class="wp-block-list structura-howto">', $content);
        $this->assertStringContainsString('<div class="wp-block-group structura-faq">', $content);
        $this->assertStringContainsString('About two weeks in the fridge, longer if you feed it first.', $content);
        $this->assertLessThan(strpos($content, 'References'), strpos($content, 'structura-faq'));
        $this->assertStringNotContainsString('wp-block-structura-disclosure', $content);

        // HowTo and FAQPage JSON-LD for <head>.
        $types = array_column($wp->meta[self::POST_ID]['_structura_schema'] ?? [], '@type');
        $this->assertSame(['HowTo', 'FAQPage'], $types);
        $this->assertSame('run-handover-1', $wp->meta[self::POST_ID]['_structura_generation_meta']['campaign_run_id']);
        $this->assertSame('sourdough starter holiday', $wp->meta[self::POST_ID]['_yoast_wpseo_focuskw']);
    }

    /**
     * 2026-12-20: a customer's two articles arrived without their images
     * while both runs read "succeeded". The site failed to save each image,
     * the plugin kept the reason to itself and reported no failure.
     *
     * @test
     */
    public function an_image_the_site_could_not_save_is_reported_with_its_reason(): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        $wp      = $this->fake_wordpress();
        // The site cannot download the featured image; the body image is fine.
        $featured_url = $payload['images']['featured']['url'];
        Functions\when('wp_remote_get')->alias(static function ($url) use ($featured_url) {
            return ['response' => ['code' => $url === $featured_url ? 403 : 200]];
        });
        Functions\when('wp_remote_retrieve_response_code')->alias(static function ($response) {
            return $response['response']['code'];
        });

        $result = (new Task_Runner())->apply_blueprint($payload);

        $this->assertSame(
            [['slot' => 'featured', 'reason' => 'signed URL returned HTTP 403']],
            $result['image_failures']
        );
        // The article and the image that could be saved are kept.
        $this->assertSame(self::POST_ID, $result['post_id']);
        $this->assertSame([], $wp->thumbnails);
        $this->assertStringContainsString('wp-image-501', $wp->content);
    }

    /**
     * 2026-12-21: the same customer's site answered the push with HTTP 500
     * while the featured image was added to the media library. Code hooked
     * into media uploads on that site threw an error the plugin did not
     * catch, so the request died and nothing was reported.
     *
     * @test
     */
    public function an_error_thrown_by_other_code_while_an_image_is_saved_is_reported_with_its_origin(): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        $wp      = $this->fake_wordpress();
        // Another plugin's upload hook, in a file of its own.
        $site = sys_get_temp_dir() . '/structura-site-' . uniqid();
        $hook = $site . '/wp-content/plugins/media-helper/hooks.php';
        mkdir(dirname($hook), 0777, true);
        file_put_contents($hook, "<?php\nthrow new \\TypeError('Unsupported operand types: string + int');\n");
        $featured_file = '';
        Functions\when('media_handle_sideload')->alias(function ($file) use ($wp, $hook, &$featured_file) {
            if ($featured_file === '') {
                $featured_file = $file['tmp_name'];
                require $hook;
            }
            return ++$wp->attachment;
        });

        try {
            $result = (new Task_Runner())->apply_blueprint($payload);
        } finally {
            unlink($hook);
            rmdir(dirname($hook));
            rmdir(dirname($hook, 2));
            rmdir(dirname($hook, 3));
            rmdir($site);
        }

        $this->assertSame([[
            'slot'   => 'featured',
            'reason' => 'Unsupported operand types: string + int (thrown in wp-content/plugins/media-helper/hooks.php:2)',
        ]], $result['image_failures']);
        // The article and the other image are kept; the half-saved file is not.
        $this->assertSame(self::POST_ID, $result['post_id']);
        $this->assertStringContainsString('wp-image-501', $wp->content);
        $this->assertFileDoesNotExist($featured_file);
    }

    /**
     * A site can also die without throwing: out of memory, out of time, or
     * another plugin ending the request. The cloud then pushes again, and
     * until 2026-12-21 the plugin answered that second push with "saved, no
     * image problems" because the post already existed.
     *
     * @test
     */
    public function a_repeated_push_reports_the_images_a_dead_first_attempt_never_saved(): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        $wp      = $this->fake_wordpress();
        // The first request dies inside the media library while the featured
        // image is saved: keep the stored state of that moment.
        $at_death = null;
        Functions\when('media_handle_sideload')->alias(function () use ($wp, &$at_death) {
            if ($at_death === null) {
                $at_death = $wp->meta;
            }
            return ++$wp->attachment;
        });
        $runner = new Task_Runner();
        $runner->apply_blueprint($payload);
        $wp->meta = $at_death;

        $generic = 'Your site stopped with an error while saving this image.';
        $this->assertSame([
            'post_id'        => self::POST_ID,
            'image_failures' => [
                ['slot' => 'featured', 'reason' => $generic],
                ['slot' => 'body', 'reason' => $generic],
            ],
        ], $runner->apply_blueprint($payload));

        // PHP names the fatal error as the request ends; the next push carries it.
        Task_Runner::record_interrupted_image_save(self::POST_ID, [
            'type'    => E_ERROR,
            'message' => 'Allowed memory size of 268435456 bytes exhausted (tried to allocate 20480 bytes)',
            'file'    => '/home/site/public_html/wp-includes/class-wp-image-editor-gd.php',
            'line'    => 118,
        ]);
        $detailed = $generic . ' PHP reported: Allowed memory size of 268435456 bytes exhausted'
            . ' (tried to allocate 20480 bytes) (wp-includes/class-wp-image-editor-gd.php:118)';
        $this->assertSame([
            ['slot' => 'featured', 'reason' => $detailed],
            ['slot' => 'body', 'reason' => $detailed],
        ], $runner->apply_blueprint($payload)['image_failures']);
        $this->assertCount(1, $wp->inserts);

        // A warning or notice is not what stopped the request.
        Task_Runner::record_interrupted_image_save(self::POST_ID, [
            'type' => E_WARNING, 'message' => 'Undefined variable $x', 'file' => '/tmp/x.php', 'line' => 1,
        ]);
        $this->assertSame($detailed, $runner->apply_blueprint($payload)['image_failures'][0]['reason']);
    }

    /**
     * 2026-12-21: every image of one site was lost to "Call to undefined
     * function wp_handle_sideload()". Another plugin there had loaded
     * WordPress's `media.php` without `file.php`, and this plugin loaded
     * all three admin files only when `media_handle_sideload()` was missing.
     *
     * @test
     */
    public function images_are_saved_when_other_code_loaded_only_part_of_the_media_library(): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        $wp      = $this->fake_wordpress();
        $this->assertFalse(function_exists('wp_handle_sideload'), 'file.php must not be loaded before the plugin runs.');
        Functions\when('media_handle_sideload')->alias(function ($file) use ($wp) {
            // What WordPress does first in `media_handle_sideload()`.
            \wp_handle_sideload($file, ['test_form' => false]);

            return ++$wp->attachment;
        });

        $result = (new Task_Runner())->apply_blueprint($payload);

        $this->assertSame([], $result['image_failures']);
        $this->assertSame([self::POST_ID => 501], $wp->thumbnails);
        $this->assertStringContainsString('wp-image-502', $wp->content);
    }

    /** @test */
    public function the_first_article_keeps_its_source_links_on_free(): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        $wp      = $this->fake_wordpress(false);

        (new Task_Runner())->apply_blueprint($payload);

        $this->assertStringContainsString('href="https://doi.org/10.1/x"', $wp->content);
    }

    /**
     * @test
     * @dataProvider payloads_that_do_not_keep_links
     *
     * @param mixed $flag
     */
    public function any_other_article_loses_its_external_links_on_free($flag): void
    {
        $payload = json_decode((string) file_get_contents(self::FIXTURE), true);
        unset($payload['keep_external_links']);
        if ($flag !== null) {
            $payload['keep_external_links'] = $flag;
        }
        // Campaign settings are the customer's: they cannot switch it on.
        $payload['campaign']['keep_external_links'] = true;
        $payload['ai_output']['keep_external_links'] = true;
        $wp = $this->fake_wordpress(false);

        (new Task_Runner())->apply_blueprint($payload);

        $this->assertStringContainsString('Wild yeast', $wp->content);
        $this->assertStringNotContainsString('href="https://doi.org', $wp->content);
    }

    /** @return array<string, array{0: mixed}> */
    public static function payloads_that_do_not_keep_links(): array
    {
        return ['no flag' => [null], 'false' => [false], 'not a boolean' => ['false']];
    }

    /**
     * Fakes the WordPress functions the insert path calls and records what
     * reaches them. `media_handle_sideload` numbers attachments from 501 in
     * the order the bundle is sideloaded: featured, then body.
     */
    private function fake_wordpress(bool $is_pro = true): object
    {
        $wp = new class {
            /** @var array<int, array<string, mixed>> */
            public $inserts = [];
            /** @var string */
            public $content = '';
            /** @var string[] */
            public $fetched = [];
            /** @var array<int, int> */
            public $thumbnails = [];
            /** @var array<int, array<string, mixed>> */
            public $meta = [];
            /** @var int */
            public $attachment = 500;
        };

        $this->upload_dir = sys_get_temp_dir() . '/structura-handover-' . uniqid();
        mkdir($this->upload_dir);
        if ( ! class_exists('WP_Query')) {
            class_alias(Handover_Run_Query::class, 'WP_Query');
        }
        Handover_Run_Query::$by_run = [];

        Mockery::mock('alias:Structura\Core\Log_Service')->shouldReceive('add')->zeroOrMoreTimes();
        Mockery::mock('alias:Structura\Core\License_Manager')->shouldReceive('is_pro')->andReturn($is_pro);
        Mockery::mock('alias:Structura\Core\Image_Processor')
            ->shouldReceive('process')
            ->andReturnUsing(static function ($tmp) {
                return $tmp;
            });

        Functions\when('sanitize_title')->returnArg();
        Functions\when('wp_kses')->returnArg();
        Functions\when('wp_insert_post')->alias(function ($args) use ($wp) {
            $wp->inserts[] = $args;
            $wp->content   = $args['post_content'];
            Handover_Run_Query::$by_run[$args['meta_input']['_structura_campaign_run_id']] = self::POST_ID;
            return self::POST_ID;
        });
        Functions\when('get_post')->alias(function ($id) use ($wp) {
            return (object) ['ID' => $id, 'post_content' => $wp->content];
        });
        Functions\when('wp_update_post')->alias(function ($args) use ($wp) {
            $wp->content = $args['post_content'];
            return $args['ID'];
        });
        Functions\when('update_post_meta')->alias(function ($id, $key, $value) use ($wp) {
            $wp->meta[$id][$key] = $value;
            return true;
        });
        Functions\when('get_post_meta')->alias(function ($id, $key = '', $single = false) use ($wp) {
            return $wp->meta[$id][$key] ?? '';
        });
        Functions\when('delete_post_meta')->alias(function ($id, $key) use ($wp) {
            unset($wp->meta[$id][$key]);
            return true;
        });
        Functions\when('wp_remote_get')->alias(function ($url) use ($wp) {
            $wp->fetched[] = $url;
            return ['response' => ['code' => 200]];
        });
        Functions\when('wp_remote_retrieve_response_code')->justReturn(200);
        Functions\when('wp_remote_retrieve_body')->justReturn($this->tiny_png());
        Functions\when('wp_upload_dir')->justReturn(['path' => $this->upload_dir]);
        Functions\when('wp_check_filetype')->justReturn(['ext' => 'png', 'type' => 'image/png']);
        Functions\when('media_handle_sideload')->alias(function () use ($wp) {
            return ++$wp->attachment;
        });
        Functions\when('wp_delete_file')->alias('unlink');
        Functions\when('set_post_thumbnail')->alias(function ($post_id, $attachment_id) use ($wp) {
            $wp->thumbnails[$post_id] = $attachment_id;
            return true;
        });
        Functions\when('wp_get_attachment_image_url')->alias(static function ($id) {
            return "https://example.test/wp-content/uploads/{$id}.png";
        });
        Functions\when('get_terms')->justReturn([]);
        Functions\when('wp_insert_term')->justReturn(['term_id' => 9]);
        Functions\when('wp_set_object_terms')->justReturn(true);
        Functions\when('get_bloginfo')->justReturn('en-US');
        Functions\when('get_post_field')->justReturn('draft');
        Functions\when('get_the_title')->justReturn('How to keep a sourdough starter alive on holiday');
        Functions\when('get_edit_post_link')->justReturn('https://example.test/wp-admin/post.php?post=101');
        Functions\when('get_locale')->justReturn('en_US');
        // Subscribers (channels, run signal) see one insert, as a draft.
        Actions\expectDone('structura/post/inserted')
            ->once()
            ->with(Mockery::on(static function ($context) {
                return $context['status'] === 'draft' && $context['campaign_run_id'] === 'run-handover-1';
            }));

        return $wp;
    }

    /** A PNG past the 100-byte floor `process_and_import_image` checks. */
    private function tiny_png(): string
    {
        $chunk = static function (string $type, string $data): string {
            return pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));
        };
        return "\x89PNG\r\n\x1a\n"
            . $chunk('IHDR', pack('NNCCCCC', 1, 1, 8, 6, 0, 0, 0))
            . $chunk('tEXt', "Comment\0" . str_repeat('x', 64))
            . $chunk('IDAT', (string) gzcompress("\0\0\0\0\0"))
            . $chunk('IEND', '');
    }
}

/**
 * Stands in for `\WP_Query` in `find_post_by_run_id`: finds a post once
 * the fake `wp_insert_post` has stored one for the run id.
 */
class Handover_Run_Query
{
    /** @var array<string, int> Run id → post id. */
    public static $by_run = [];

    /** @var int[] */
    public $posts = [];

    /**
     * @param array<string, mixed> $args
     */
    public function __construct(array $args = [])
    {
        $run_id = (string) ($args['meta_query'][0]['value'] ?? '');
        $this->posts = isset(self::$by_run[$run_id]) ? [self::$by_run[$run_id]] : [];
    }

    public function have_posts(): bool
    {
        return $this->posts !== [];
    }
}
