<?php
/**
 * What the plugin's own REST handlers throw is noted while technical
 * diagnostics are on, and nothing else about a request changes.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Diagnostics;

use RuntimeException;
use WP_REST_Request;
use WP_REST_Server;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Rest_Observer_Test extends Integration_Test_Case {
	private WP_REST_Server $server;

	/** How many times a probe's handler ran. */
	private int $runs = 0;

	public function set_up(): void {
		parent::set_up();

		$this->runs = 0;

		global $wp_rest_server;
		$wp_rest_server = new WP_REST_Server();
		$this->server   = $wp_rest_server;

		add_action(
			'rest_api_init',
			function (): void {
				register_rest_route(
					'searcio/v1',
					'/probe-throws',
					[
						'methods'             => 'GET',
						'permission_callback' => '__return_true',
						'callback'            => function (): never {
							$this->runs++;

							throw new RuntimeException( 'The probe failed' );
						},
					]
				);
				register_rest_route(
					'searcio/v1',
					'/probe-answers',
					[
						'methods'             => 'GET',
						'permission_callback' => '__return_true',
						'callback'            => function (): array {
							$this->runs++;

							return [ 'fine' => true ];
						},
					]
				);
				register_rest_route(
					'searcio/v1',
					'/probe-says-nothing',
					[
						'methods'             => 'GET',
						'permission_callback' => '__return_true',
						'callback'            => function () {
							$this->runs++;

							return null;
						},
					]
				);
				register_rest_route(
					'someone-else/v1',
					'/probe-throws',
					[
						'methods'             => 'GET',
						'permission_callback' => '__return_true',
						'callback'            => static function (): never {
							throw new RuntimeException( 'Raised on another plugin\'s route' );
						},
					]
				);
			}
		);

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

	private function get( string $route ): \WP_REST_Response {
		return $this->server->dispatch( new WP_REST_Request( 'GET', $route ) );
	}

	public function test_a_throwable_of_a_handler_is_noted_and_thrown_again_while_diagnostics_are_on(): void {
		$this->log()->set_enabled( true );

		try {
			$this->get( '/searcio/v1/probe-throws' );

			$this->fail( 'The throwable was swallowed.' );
		} catch ( RuntimeException $error ) {
			$this->assertSame( 'The probe failed', $error->getMessage() );
		}

		$this->assertSame( 1, $this->runs );
		$this->assertSame( [ 'RuntimeException: The probe failed' ], array_column( $this->log()->pending( 10 ), 'message' ) );
		$this->assertSame( [ 'php_error' ], array_column( $this->log()->pending( 10 ), 'kind' ) );
	}

	public function test_nothing_is_noted_while_diagnostics_are_off(): void {
		$this->expectException( RuntimeException::class );

		try {
			$this->get( '/searcio/v1/probe-throws' );
		} finally {
			$this->assertSame( 1, $this->runs );
			$this->assertSame( [], $this->log()->pending( 10 ) );
		}
	}

	public function test_a_route_of_another_plugin_is_left_alone(): void {
		$this->log()->set_enabled( true );

		try {
			$this->get( '/someone-else/v1/probe-throws' );

			$this->fail( 'The throwable was swallowed.' );
		} catch ( RuntimeException $error ) {
			$this->assertStringContainsString( 'another plugin', $error->getMessage() );
		}

		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/** The answer is the handler's, as it was. */
	public function test_an_answer_is_what_the_handler_gave(): void {
		$this->log()->set_enabled( true );

		$response = $this->get( '/searcio/v1/probe-answers' );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( [ 'fine' => true ], $response->get_data() );
		$this->assertSame( 1, $this->runs );
	}

	/** A handler that gives nothing is called once, as WordPress calls it. */
	public function test_a_handler_that_answers_nothing_runs_once(): void {
		$this->log()->set_enabled( true );

		$response = $this->get( '/searcio/v1/probe-says-nothing' );

		$this->assertSame( 200, $response->get_status() );
		$this->assertNull( $response->get_data() );
		$this->assertSame( 1, $this->runs );
	}

	public function test_a_handler_runs_once_when_the_observer_is_off_too(): void {
		$this->get( '/searcio/v1/probe-says-nothing' );
		$this->get( '/searcio/v1/probe-answers' );

		$this->assertSame( 2, $this->runs );
	}
}
