<?php

namespace Structura\Tests\Unit\Core;

use Brain\Monkey\Functions;
use Mockery;
use Structura\Core\License_Manager;
use Structura\Core\Loader;
use Structura\Tests\Unit\TestCase;

/**
 * The cloud learns the plugin's new version after an update.
 *
 * 2026-12-21: every report sent after an update carried the version from
 * before it. `upgrader_process_complete` runs in the request that performs
 * the update, where the old code is still loaded, and the report was sent
 * from there. The activation record caught up at the next daily license
 * check. The report is now queued by the first request that runs the new
 * code.
 *
 * @covers \Structura\Core\License_Manager
 * @covers \Structura\Core\Loader::on_plugin_updated
 *
 * @runTestsInSeparateProcesses
 * @preserveGlobalState disabled
 */
class PluginVersionReportTest extends TestCase
{
    private const REPORTED_OPTION = 'structura_reported_plugin_version';

    /** @var array<string, mixed> */
    private $options = [];

    /** @var array<int, array<int, mixed>> */
    private $queued = [];

    protected function setUp(): void
    {
        parent::setUp();

        if ( ! defined('STRUCTURA_VERSION')) {
            define('STRUCTURA_VERSION', '2.52.0');
        }
        if ( ! defined('STRUCTURA_PATH')) {
            define('STRUCTURA_PATH', '/site/wp-content/plugins/structura/');
        }
        $this->options = [];
        $this->queued  = [];
        Functions\when('get_option')->alias(function ($key, $default = false) {
            return $this->options[$key] ?? $default;
        });
        Functions\when('update_option')->alias(function ($key, $value) {
            $this->options[$key] = $value;
            return true;
        });
        Functions\when('as_enqueue_async_action')->alias(function (...$args) {
            $this->queued[] = $args;
            return 1;
        });
    }

    protected function tearDown(): void
    {
        Mockery::close();
        parent::tearDown();
    }

    /** @test */
    public function the_request_that_performs_the_update_reports_nothing(): void
    {
        // That request still runs the old code: all it could send is the old version.
        Functions\when('plugin_basename')->justReturn('structura/structura.php');
        Functions\when('wp_clear_scheduled_hook')->justReturn(0);
        Functions\when('delete_option')->justReturn(true);
        Functions\when('get_bloginfo')->justReturn('7.2');
        Mockery::mock('alias:Structura\Core\Log_Service')->shouldReceive('drop_table');
        Mockery::mock('alias:Structura\Core\Key_Manager')
            ->shouldReceive('get_license_payload')
            ->andReturn(['key' => 'ST-TEST']);
        $cloud = Mockery::mock('alias:Structura\Core\Cloud_Client');
        $cloud->shouldNotReceive('post');

        Loader::on_plugin_updated(null, [
            'type'    => 'plugin',
            'action'  => 'update',
            'plugins' => ['structura/structura.php'],
        ]);

        $this->assertSame([], $this->queued);
    }

    /** @test */
    public function the_first_request_on_a_new_version_queues_one_report(): void
    {
        $this->options[self::REPORTED_OPTION] = '2.51.1';

        // Two requests on the new version.
        License_Manager::queue_version_sync_on_new_version();
        License_Manager::queue_version_sync_on_new_version();

        $this->assertSame([[License_Manager::VERSION_SYNC_HOOK, [], STRUCTURA_AS_GROUP]], $this->queued);
        $this->assertSame(STRUCTURA_VERSION, $this->options[self::REPORTED_OPTION]);
    }

    /** @test */
    public function a_request_on_the_version_already_reported_queues_nothing(): void
    {
        $this->options[self::REPORTED_OPTION] = STRUCTURA_VERSION;

        License_Manager::queue_version_sync_on_new_version();

        $this->assertSame([], $this->queued);
    }

    /** @test */
    public function the_hooks_carry_a_new_version_from_the_first_request_to_the_cloud(): void
    {
        $hooks = [];
        Functions\when('add_action')->alias(static function ($hook, $callback) use (&$hooks) {
            $hooks[$hook][] = $callback;
            return true;
        });
        Functions\when('get_bloginfo')->justReturn('7.2');
        Mockery::mock('alias:Structura\Core\Key_Manager')
            ->shouldReceive('get_license_payload')
            ->andReturn(['key' => 'ST-TEST']);
        // `Cloud_Client::post` adds the running version to every body itself.
        Mockery::mock('alias:Structura\Core\Cloud_Client')
            ->shouldReceive('post')
            ->once()
            ->with('/syncPluginVersion', ['wpVersion' => '7.2'], Mockery::any());
        $this->options[self::REPORTED_OPTION] = '2.51.1';

        License_Manager::register_version_sync();
        // The first request on the new version...
        foreach ($hooks['init'] ?? [] as $callback) {
            call_user_func($callback);
        }
        // ...and the job it queued.
        $this->assertCount(1, $this->queued);
        foreach ($hooks[$this->queued[0][0]] ?? [] as $callback) {
            call_user_func($callback);
        }
    }
}
