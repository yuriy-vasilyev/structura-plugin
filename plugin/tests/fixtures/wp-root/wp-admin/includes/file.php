<?php
/**
 * Stands in for WordPress's `wp-admin/includes/file.php` in unit tests, whose
 * ABSPATH is `tests/fixtures/wp-root/`. The real file defines
 * `wp_handle_sideload()`, which `media_handle_sideload()` calls.
 */

if ( ! function_exists('wp_handle_sideload')) {
    /**
     * @param array<string, mixed> $file
     * @param array<string, mixed>|false $overrides
     * @return array<string, string>
     */
    function wp_handle_sideload($file, $overrides = false)
    {
        return ['file' => (string) $file['tmp_name'], 'type' => 'image/png'];
    }
}
