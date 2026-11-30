<?php
/**
 * The switch of technical diagnostics: Searcio is told first, and the site
 * keeps the choice only as Searcio confirmed it.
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
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Diagnostics\Reporter;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;
use Webhead\WP\SearchCloud\Settings\Plugin_Settings;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Diagnostics_Endpoint_Test extends Integration_Test_Case {
	private const ROUTE = '/searcio/v1/diagnostics/consent';

	private WP_REST_Server $server;

	/** @var array<int,array{method:string,url:string,headers:array<string,string>,body:array<string,mixed>}> */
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

	private function log(): Error_Log {
		return $this->service( 'error_log' );
	}

	private function put( array $body ): WP_REST_Response {
		$request = new WP_REST_Request( 'PUT', self::ROUTE );
		$request->set_header( 'content-type', 'application/json' );
		$request->set_body( (string) wp_json_encode( $body ) );

		return $this->server->dispatch( $request );
	}

	/**
	 * @param array<string,mixed>|WP_Error $answer
	 */
	private function searcio_answers( int $status, array|WP_Error $answer ): void {
		$this->sent = [];

		$this->fake_http(
			function ( string $url, array $args ) use ( $status, $answer ): array|WP_Error {
				$this->sent[] = [
					'method'  => (string) ( $args['method'] ?? '' ),
					'url'     => $url,
					'headers' => (array) ( $args['headers'] ?? [] ),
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

		$this->assertContains( $this->put( [ 'enabled' => true ] )->get_status(), [ 401, 403 ] );
	}

	public function test_somebody_who_may_not_manage_the_settings_may_not_use_it(): void {
		$this->acting_as( 'subscriber' );
		$this->connect_client();
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => true ] ] );

		$this->assertSame( 403, $this->put( [ 'enabled' => true ] )->get_status() );
		$this->assertSame( [], $this->sent );
	}

	public function test_it_takes_a_boolean_and_nothing_else(): void {
		$this->acting_as();
		$this->connect_client();
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => true ] ] );

		$this->assertSame( 400, $this->put( [] )->get_status() );
		$this->assertSame( 400, $this->put( [ 'enabled' => 'perhaps' ] )->get_status() );
		$this->assertSame( [], $this->sent );
	}

	public function test_a_site_that_is_not_connected_has_nobody_to_tell(): void {
		$this->acting_as();
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => true ] ] );

		$response = $this->put( [ 'enabled' => true ] );

		$this->assertSame( 409, $response->get_status() );
		$this->assertSame( 'Connect this site to Searcio first.', $response->get_data()['message'] );
		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertSame( [], $this->sent );
	}

	public function test_it_is_off_until_it_is_turned_on(): void {
		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertFalse( (bool) $this->settings()->get( Plugin_Settings::DIAGNOSTICS_ENABLED ) );
	}

	/** Searcio is told first, with the keys, and the choice is kept as it confirmed it. */
	public function test_turning_it_on_tells_searcio_and_keeps_what_searcio_confirmed(): void {
		$this->acting_as();
		$this->connect_client();
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => true, 'since' => '2026-11-30T09:15:00+00:00' ] ] );

		$response = $this->put( [ 'enabled' => true ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'enabled' => true ], $response->get_data() );

		$this->assertCount( 1, $this->sent );
		$this->assertSame( 'PUT', $this->sent[0]['method'] );
		$this->assertStringEndsWith( '/api/v1/diagnostics/consent', $this->sent[0]['url'] );
		$this->assertSame( [ 'enabled' => true ], $this->sent[0]['body'] );
		$this->assertSame( 'test-write-key', $this->sent[0]['headers']['X-Write-Key'] );

		$this->assertTrue( $this->log()->is_enabled() );
	}

	public function test_the_first_report_is_scheduled_and_not_sent_with_the_switch(): void {
		$this->acting_as();
		$this->connect_client();
		wp_clear_scheduled_hook( Reporter::HOOK );
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => true ] ] );

		$this->put( [ 'enabled' => true ] );

		$this->assertCount( 1, $this->sent, 'Only the consent call went.' );
		$this->assertNotFalse( wp_next_scheduled( Reporter::HOOK ) );
	}

	public function test_turning_it_off_tells_searcio_and_empties_what_was_kept(): void {
		$this->acting_as();
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->log()->record( Diagnostic_Kind::Other, 'Kept for the next report' );
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => false, 'since' => null ] ] );

		$response = $this->put( [ 'enabled' => false ] );

		$this->assertSame( [ 'enabled' => false ], $response->get_data() );
		$this->assertSame( [ 'enabled' => false ], $this->sent[0]['body'] );
		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/** Searcio is the authority: what it says is what is kept, not what was asked. */
	public function test_the_choice_kept_is_the_one_searcio_confirmed(): void {
		$this->acting_as();
		$this->connect_client();
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'enabled' => false ] ] );

		$response = $this->put( [ 'enabled' => true ] );

		$this->assertSame( [ 'enabled' => false ], $response->get_data() );
		$this->assertFalse( $this->log()->is_enabled() );
	}

	public function test_nothing_is_kept_when_searcio_could_not_be_reached(): void {
		$this->acting_as();
		$this->connect_client();
		$this->searcio_answers( 0, new WP_Error( 'http_request_failed', 'cURL error 28: Operation timed out' ) );

		$response = $this->put( [ 'enabled' => true ] );

		$this->assertSame( 502, $response->get_status() );
		$this->assertSame( 'Could not reach Searcio. Try again.', $response->get_data()['message'] );
		$this->assertFalse( $this->log()->is_enabled() );
	}

	public function test_nothing_is_kept_when_searcio_refused_the_choice(): void {
		$this->acting_as();
		$this->connect_client();

		foreach ( [ 401, 422, 429, 500 ] as $status ) {
			$this->searcio_answers( $status, [ 'message' => 'No.' ] );

			$response = $this->put( [ 'enabled' => true ] );

			$this->assertSame( 502, $response->get_status(), (string) $status );
			$this->assertSame( 'Searcio could not save this setting. Try again.', $response->get_data()['message'] );
			$this->assertFalse( $this->log()->is_enabled(), (string) $status );
		}
	}

	public function test_nothing_is_kept_when_searcio_answers_without_saying_where_it_stands(): void {
		$this->acting_as();
		$this->connect_client();
		$this->searcio_answers( 200, [ 'diagnostics' => [ 'since' => null ] ] );

		$this->assertSame( 502, $this->put( [ 'enabled' => true ] )->get_status() );
		$this->assertFalse( $this->log()->is_enabled() );
	}

	/** A failed consent call is not one of the problems the plugin reports. */
	public function test_a_call_that_failed_is_not_noted_as_a_problem(): void {
		$this->acting_as();
		$this->connect_client();
		$this->log()->set_enabled( true );
		$this->searcio_answers( 500, [ 'message' => 'Server Error' ] );

		$this->put( [ 'enabled' => false ] );

		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/**
	 * Only Searcio can say a site agreed: the generic settings screen has no
	 * way to write the choice.
	 */
	public function test_the_generic_settings_route_cannot_turn_it_on(): void {
		$this->acting_as();
		$this->connect_client();

		$request = new WP_REST_Request( 'POST', '/searcio/v1/settings' );
		$request->set_header( 'content-type', 'application/json' );
		$request->set_body( (string) wp_json_encode( [ 'settings' => [ 'diagnostics_enabled' => true ] ] ) );
		$this->server->dispatch( $request );

		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertArrayNotHasKey( 'diagnostics_enabled', (array) $this->server->dispatch( new WP_REST_Request( 'GET', '/searcio/v1/settings' ) )->get_data()['settings'] );
	}
}
