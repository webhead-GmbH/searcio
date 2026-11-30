<?php
/**
 * Tours REST endpoint integration tests: where the settings screen notes that
 * a tour has been shown to the person who has it open.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Routing;

use WP_REST_Request;
use WP_REST_Server;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Tours_Endpoint_Test extends Integration_Test_Case {
	private const ROUTE = '/searcio/v1/tours/seen';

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

	private function post( array $body ): \WP_REST_Response {
		$request = new WP_REST_Request( 'POST', self::ROUTE );
		$request->set_body_params( $body );

		return $this->server->dispatch( $request );
	}

	public function test_the_route_is_registered(): void {
		$this->assertArrayHasKey( self::ROUTE, $this->server->get_routes() );
	}

	public function test_nobody_who_is_not_signed_in_may_use_it(): void {
		wp_set_current_user( 0 );

		$this->assertContains( $this->post( [ 'tour' => 'connect' ] )->get_status(), [ 401, 403 ] );
	}

	public function test_somebody_who_may_not_open_the_screen_may_not_use_it(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$this->assertSame( 403, $this->post( [ 'tour' => 'connect' ] )->get_status() );
	}

	public function test_it_notes_the_tour_for_the_person_who_was_shown_it(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		wp_set_current_user( $user );

		$response = $this->post( [ 'tour' => 'connect' ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'seen' => [ 'connect' ] ], $response->get_data() );
		$this->assertSame( [ 'connect' ], $this->service( 'tours' )->seen_by( $user ) );
	}

	public function test_it_notes_a_tour_for_the_person_who_asked_and_for_nobody_else(): void {
		$other = self::factory()->user->create( [ 'role' => 'administrator' ] );

		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
		$this->post( [ 'tour' => 'sync', 'user' => $other, 'user_id' => $other ] );

		$this->assertSame( [], $this->service( 'tours' )->seen_by( $other ) );
	}

	public function test_what_is_not_the_name_of_a_tour_is_refused_and_stored_nowhere(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		wp_set_current_user( $user );

		foreach ( [ 'Not A Tour', '../../x', '<script>', str_repeat( 'a', 41 ) ] as $name ) {
			$this->assertSame( 422, $this->post( [ 'tour' => $name ] )->get_status(), $name );
		}

		$this->assertSame( [], $this->service( 'tours' )->seen_by( $user ) );
	}

	public function test_a_request_without_a_tour_is_refused(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$this->assertSame( 400, $this->post( [] )->get_status() );
	}
}
