<?php
/**
 * The answer to "why are you deactivating Searcio": sent from the server, with
 * the keys, only when somebody chose to send it, and never in a way that could
 * stop the plugin from being switched off.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Routing;

use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Feedback_Endpoint_Test extends Integration_Test_Case {
	private const ROUTE = '/searcio/v1/feedback';

	private WP_REST_Server $server;

	/** @var array<int,array<string,mixed>> */
	private array $sent = [];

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

	/**
	 * Somebody who may deactivate plugins: an administrator, and on a network
	 * a super admin, since a site's administrator may not unless the network
	 * has given sites the Plugins menu.
	 */
	private function as_plugin_manager(): int {
		$user = $this->acting_as();

		if ( is_multisite() ) {
			grant_super_admin( $user );
		}

		return $user;
	}

	/**
	 * @param array<string,mixed> $body
	 */
	private function post( array $body ): WP_REST_Response {
		$request = new WP_REST_Request( 'POST', self::ROUTE );
		$request->set_header( 'content-type', 'application/json' );
		$request->set_body( (string) wp_json_encode( $body ) );

		return $this->server->dispatch( $request );
	}

	/**
	 * @param array<string,mixed>|WP_Error $answer
	 */
	private function searcio_answers( int $status, array|WP_Error $answer = [ 'status' => 'received' ] ): void {
		$this->sent = [];

		$this->fake_http(
			function ( string $url, array $args ) use ( $status, $answer ): array|WP_Error {
				$this->sent[] = [
					'method'  => (string) ( $args['method'] ?? '' ),
					'url'     => $url,
					'headers' => (array) ( $args['headers'] ?? [] ),
					'timeout' => $args['timeout'] ?? null,
					'body'    => (array) json_decode( (string) ( $args['body'] ?? '[]' ), true ),
				];

				return $answer instanceof WP_Error ? $answer : $this->http_ok( $answer, $status );
			}
		);
	}

	public function test_the_route_is_registered(): void {
		$this->assertArrayHasKey( self::ROUTE, $this->server->get_routes() );
	}

	public function test_somebody_who_is_not_signed_in_may_not_use_it(): void {
		$this->acting_as( '' );
		$this->connect_client();
		$this->searcio_answers( 201 );

		$this->assertContains( $this->post( [ 'reason' => 'other' ] )->get_status(), [ 401, 403 ] );
		$this->assertSame( [], $this->sent );
	}

	public function test_somebody_who_may_not_deactivate_plugins_may_not_use_it(): void {
		$this->acting_as( 'editor' );
		$this->connect_client();
		$this->searcio_answers( 201 );

		$this->assertSame( 403, $this->post( [ 'reason' => 'other' ] )->get_status() );
		$this->assertSame( [], $this->sent );
	}

	public function test_it_sends_the_answer_with_the_keys_and_the_version_of_the_plugin(): void {
		$this->as_plugin_manager();
		$this->connect_client();
		$this->searcio_answers( 201 );

		$response = $this->post( [ 'reason' => 'found_better', 'comment' => 'Easier to set up.' ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'sent' => true ], $response->get_data() );

		$this->assertCount( 1, $this->sent );
		$this->assertSame( 'POST', $this->sent[0]['method'] );
		$this->assertStringEndsWith( '/api/v1/feedback', $this->sent[0]['url'] );
		$this->assertSame( 'test-write-key', $this->sent[0]['headers']['X-Write-Key'] );
		$this->assertSame(
			[
				'event'          => 'deactivated',
				'reason'         => 'found_better',
				'comment'        => 'Easier to set up.',
				'plugin_version' => \Webhead\WP\SearchCloud\VERSION,
			],
			$this->sent[0]['body']
		);
	}

	/** Nothing else about the person or the site goes with it. */
	public function test_it_sends_nothing_but_the_answer(): void {
		$this->as_plugin_manager();
		$this->connect_client();
		$this->searcio_answers( 201 );

		$this->post( [ 'reason' => 'other', 'name' => 'Anna', 'email' => 'anna@example.com', 'site' => home_url(), 'event' => 'disconnected' ] );

		$this->assertSame( [ 'event', 'reason', 'plugin_version' ], array_keys( $this->sent[0]['body'] ) );
		$this->assertSame( 'deactivated', $this->sent[0]['body']['event'] );
	}

	public function test_a_comment_that_is_none_is_left_out(): void {
		$this->as_plugin_manager();
		$this->connect_client();
		$this->searcio_answers( 201 );

		$this->post( [ 'reason' => 'temporary', 'comment' => "   \n " ] );

		$this->assertArrayNotHasKey( 'comment', $this->sent[0]['body'] );
	}

	public function test_a_comment_is_plain_text_and_at_most_as_long_as_searcio_keeps(): void {
		$this->as_plugin_manager();
		$this->connect_client();
		$this->searcio_answers( 201 );

		$this->post( [ 'reason' => 'other', 'comment' => '<b>Bold</b> <script>alert(1)</script>' . str_repeat( 'ä', 1200 ) ] );

		$comment = $this->sent[0]['body']['comment'];

		$this->assertStringNotContainsString( '<', $comment );
		$this->assertSame( 1000, mb_strlen( $comment ) );
	}

	public function test_a_reason_that_is_not_on_the_list_is_refused_and_nothing_is_sent(): void {
		$this->as_plugin_manager();
		$this->connect_client();
		$this->searcio_answers( 201 );

		$this->assertSame( 400, $this->post( [ 'reason' => 'because' ] )->get_status() );
		$this->assertSame( 400, $this->post( [ 'reason' => '' ] )->get_status() );
		$this->assertSame( 400, $this->post( [] )->get_status() );
		$this->assertSame( [], $this->sent );
	}

	/** A switch-off waits for Searcio three seconds at most, and asks once. */
	public function test_it_waits_three_seconds_and_asks_once(): void {
		$this->as_plugin_manager();
		$this->connect_client();
		$this->searcio_answers( 503, [ 'message' => 'Unavailable' ] );

		$this->post( [ 'reason' => 'other' ] );

		$this->assertCount( 1, $this->sent );
		$this->assertSame( 3, $this->sent[0]['timeout'] );
	}

	/** Whatever Searcio says, the person is not shown an error for a question they chose to answer. */
	public function test_a_failure_is_not_an_error_for_the_person(): void {
		$this->as_plugin_manager();
		$this->connect_client();

		foreach ( [ 401, 422, 429, 500 ] as $status ) {
			$this->searcio_answers( $status, [ 'message' => 'No.' ] );

			$response = $this->post( [ 'reason' => 'other' ] );

			$this->assertSame( 200, $response->get_status(), (string) $status );
			$this->assertSame( [ 'sent' => false ], $response->get_data(), (string) $status );
		}

		$this->searcio_answers( 0, new WP_Error( 'http_request_failed', 'cURL error 28: Operation timed out' ) );

		$response = $this->post( [ 'reason' => 'other' ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'sent' => false ], $response->get_data() );
	}

	public function test_a_site_that_is_not_connected_sends_nothing(): void {
		$this->as_plugin_manager();
		$this->searcio_answers( 201 );

		$response = $this->post( [ 'reason' => 'other' ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'sent' => false ], $response->get_data() );
		$this->assertSame( [], $this->sent );
	}
}
