<?php
/**
 * Base class for the wp-env integration suite.
 *
 * Gives every integration test typed access to the booted plugin container and
 * its sync services, plus small helpers for the things sync tests repeatedly
 * need: a persisted run row, control over the tick cron schedule, faked
 * Searcio HTTP responses, and a connected/indexable configuration. Extends the
 * framework's `Framework_Test_Case`, which reaches the booted plugin, its
 * container and its settings, and through it `WP_UnitTestCase`, so each test
 * runs inside a rolled-back transaction and the `sync_runs` / `change_queue`
 * tables reset automatically between tests.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration;

use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Sync\Sync_Keys;
use Webhead\WP\SearchCloud\Sync\Sync_Service;
use Webhead\WP\SearchCloud\Sync\Sync_State;

abstract class Integration_Test_Case extends Framework_Test_Case {
	/**
	 * WooCommerce bundles the MCP adapter, and since 5 November 2026 the
	 * latest releases report it as deprecated the first time a test fires
	 * `rest_api_init`; whichever test does that first failed on it. It is
	 * WooCommerce's notice, so it is not counted. The same goes for
	 * `wpmu_new_blog`, which WordPress reports when a plugin still listens to
	 * it as a test makes a site of a network, and which a companion plugin
	 * does. Every other deprecation still fails the test that raises it.
	 *
	 * @param string $function_name
	 * @param string $replacement
	 * @param string $version
	 * @param string $message
	 */
	public function deprecated_function_run( $function_name, $replacement, $version, $message = '' ) {
		if ( is_string( $function_name ) && ( str_starts_with( $function_name, 'WP\\MCP\\' ) || 'wpmu_new_blog' === $function_name ) ) {
			return;
		}

		parent::deprecated_function_run( $function_name, $replacement, $version, $message );
	}

	protected function sync_service(): Sync_Service {
		return $this->service( 'sync_service' );
	}

	protected function sync_state(): Sync_State {
		return $this->service( 'sync_state' );
	}

	/* --------------------------------------------------------------------- */
	/* Fixtures                                                              */
	/* --------------------------------------------------------------------- */

	/**
	 * Persist a fresh run in the running state and return its id.
	 */
	protected function make_running_run( bool $force = false ): int {
		$id = $this->sync_state()->create(
			\Webhead\WP\SearchCloud\Enums\Sync_Trigger::Manual,
			1,
			$force,
			10,
			[ 'phase' => 'index', 'type_index' => 0, 'last_id' => 0 ]
		);

		$this->assertGreaterThan( 0, $id, 'Failed to create a sync run row.' );

		return $id;
	}

	/**
	 * Pretend a tick worker is alive by scheduling the tick cron a few seconds
	 * out (the default) or, with a negative offset, badly overdue to simulate a
	 * cron that stopped firing.
	 */
	protected function schedule_tick( int $offset_seconds = 5 ): void {
		wp_clear_scheduled_hook( Sync_Keys::HOOK_TICK );
		wp_schedule_single_event( time() + $offset_seconds, Sync_Keys::HOOK_TICK );
	}

	protected function clear_tick(): void {
		wp_clear_scheduled_hook( Sync_Keys::HOOK_TICK );
	}

	protected function tick_is_scheduled(): bool {
		return false !== wp_next_scheduled( Sync_Keys::HOOK_TICK );
	}

	/**
	 * Store working credentials so `Search_Cloud_Client::is_configured()` is true.
	 */
	protected function connect_client(): void {
		$this->settings()->set( Plugin_Settings::WRITE_KEY, Plugin_Settings::encrypt_secret( 'test-write-key' ) );
		$this->settings()->set( Plugin_Settings::WRITE_SECRET, Plugin_Settings::encrypt_secret( 'test-write-secret' ) );
	}

	/**
	 * Enable a single post type for indexing so sync has something to do.
	 * `$block` overrides parts of that type's mapping, such as
	 * `include_private`.
	 *
	 * @param  array<string,mixed>  $block
	 */
	protected function enable_indexing( string $post_type = 'post', array $block = [] ): void {
		$this->service( 'index_config' )->save(
			[ $post_type => array_merge( [ 'enabled' => true ], $block ) ]
		);
	}

	/**
	 * Intercept every outbound HTTP request and answer with a canned response so
	 * sync never touches the network. `$handler` receives ( $url, $args ) and
	 * returns a WP HTTP response array.
	 *
	 * @param  callable(string,array<string,mixed>):array<string,mixed>  $handler
	 */
	protected function fake_http( callable $handler ): void {
		add_filter(
			'pre_http_request',
			static function ( $preempt, $args, $url ) use ( $handler ) {
				return $handler( (string) $url, is_array( $args ) ? $args : [] );
			},
			10,
			3
		);
	}

	/**
	 * A 2xx JSON HTTP response array for {@see self::fake_http()}.
	 *
	 * @param  array<string,mixed>  $body
	 * @return array<string,mixed>
	 */
	/**
	 * The CSS the plugin handed WordPress to print inline, in the order it is
	 * printed. A test that reads it starts from empty styles ({@see self::reset_styles()}).
	 */
	protected function inline_styles(): string {
		$css = [];

		foreach ( wp_styles()->queue as $handle ) {
			$after = wp_styles()->get_data( $handle, 'after' );

			if ( str_starts_with( $handle, \Webhead\WP\SearchCloud\PLUGIN_SLUG . '-' ) && is_array( $after ) ) {
				$css = array_merge( $css, $after );
			}
		}

		return implode( "\n", $css );
	}

	protected function reset_styles(): void {
		$GLOBALS['wp_styles'] = null;
	}

	protected function http_ok( array $body = [], int $status = 200 ): array {
		return [
			'headers'  => [],
			'body'     => (string) wp_json_encode( $body ),
			'response' => [ 'code' => $status, 'message' => 'OK' ],
			'cookies'  => [],
			'filename' => null,
		];
	}
}
