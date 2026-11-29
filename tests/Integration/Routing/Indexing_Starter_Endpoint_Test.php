<?php
/**
 * The two routes of the Indexing endpoint that the first steps use: what a sync
 * would send, and the button that switches on posts and products for a site that
 * has chosen nothing.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Routing;

use WP_REST_Request;
use WP_REST_Server;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Indexing_Starter_Endpoint_Test extends Integration_Test_Case {
	private const SUMMARY = '/searcio/v1/indexing/summary';

	private const STARTER = '/searcio/v1/indexing/starter';

	private WP_REST_Server $server;

	public function set_up(): void {
		parent::set_up();

		global $wp_rest_server;
		$wp_rest_server = new WP_REST_Server();
		$this->server   = $wp_rest_server;
		do_action( 'rest_api_init' );
	}

	public function tear_down(): void {
		global $wp_rest_server;
		$wp_rest_server = null;

		parent::tear_down();
	}

	private function as_admin(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
	}

	private function call( string $method, string $route ): \WP_REST_Response {
		return $this->server->dispatch( new WP_REST_Request( $method, $route ) );
	}

	/** @return array<int,string> */
	private function expected_labels(): array {
		$woo = $this->service( 'woo' );

		return $woo->is_active() && $woo->meets_minimum() && post_type_exists( 'product' ) ? [ 'Posts', 'Products' ] : [ 'Posts' ];
	}

	public function test_the_routes_are_registered(): void {
		$routes = $this->server->get_routes();

		$this->assertArrayHasKey( self::SUMMARY, $routes );
		$this->assertArrayHasKey( self::STARTER, $routes );
	}

	public function test_a_subscriber_may_do_neither(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$this->assertSame( 403, $this->call( 'POST', self::STARTER )->get_status() );
		$this->assertSame( 403, $this->call( 'GET', self::SUMMARY )->get_status() );
	}

	public function test_somebody_who_may_only_view_may_read_the_summary_and_not_switch_anything_on(): void {
		$user = self::factory()->user->create( [ 'role' => 'subscriber' ] );

		get_userdata( $user )->add_cap( \Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities::VIEW );
		wp_set_current_user( $user );

		$this->assertSame( 200, $this->call( 'GET', self::SUMMARY )->get_status() );
		$this->assertSame( 403, $this->call( 'POST', self::STARTER )->get_status() );
		$this->assertSame( [], $this->service( 'index_config' )->indexable_post_types() );
	}

	public function test_the_summary_of_a_site_with_nothing_on_names_what_the_button_would_switch_on(): void {
		$this->as_admin();

		$data = $this->call( 'GET', self::SUMMARY )->get_data();

		$this->assertSame( [], $data['types'] );
		$this->assertSame( $this->expected_labels(), $data['starter'] );
	}

	/** An admin who switched every type off has chosen: the Sync tab does not offer a button that would do nothing. */
	public function test_the_summary_of_a_site_that_switched_every_type_off_offers_nothing(): void {
		$this->as_admin();
		$config = $this->service( 'index_config' );

		$config->save( [ 'post' => $config->defaults_for( 'post' ) ] );

		$data = $this->call( 'GET', self::SUMMARY )->get_data();

		$this->assertSame( [], $data['types'] );
		$this->assertSame( [], $data['starter'] );
	}

	public function test_the_starter_switches_the_types_on_and_says_what_they_hold(): void {
		$this->as_admin();
		self::factory()->post->create_many( 2, [ 'post_status' => 'publish' ] );

		$response = $this->call( 'POST', self::STARTER );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertTrue( $data['applied'] );
		$this->assertSame( $this->expected_labels(), array_column( $data['types'], 'label' ) );
		$this->assertGreaterThanOrEqual( 2, $data['types'][0]['count'] );
		$this->assertSame( 'post', $data['types'][0]['slug'] );
		$this->assertSame( $data['types'], $this->call( 'GET', self::SUMMARY )->get_data()['types'] );
	}

	public function test_the_starter_changes_nothing_for_a_site_that_has_chosen(): void {
		$this->as_admin();
		$config = $this->service( 'index_config' );

		$config->save( [ 'page' => array_merge( $config->defaults_for( 'page' ), [ 'enabled' => true ] ) ] );

		$data = $this->call( 'POST', self::STARTER )->get_data();

		$this->assertFalse( $data['applied'] );
		$this->assertSame( [ 'page' ], $config->indexable_post_types() );
		$this->assertSame( [ 'Pages' ], array_column( $data['types'], 'label' ) );
	}

	/** Starting the sync is the next step, and the admin's. */
	public function test_the_starter_does_not_start_a_sync(): void {
		$this->as_admin();
		$this->connect_client();

		$this->call( 'POST', self::STARTER );

		$this->assertNull( $this->sync_state()->active() );
	}
}
