<?php
/**
 * The technical diagnostics report: what it carries, when it goes, and how it
 * believes what Searcio answers.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Diagnostics;

use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Diagnostics\Reporter;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Reporter_Test extends Integration_Test_Case {
	/** @var array<int,array{method:string,url:string,headers:array<string,string>,body:array<string,mixed>}> */
	private array $sent = [];

	private function log(): Error_Log {
		return $this->service( 'error_log' );
	}

	private function reporter(): Reporter {
		return $this->service( 'reporter' );
	}

	private function opt_in(): void {
		$this->connect_client();
		$this->log()->set_enabled( true );
	}

	/**
	 * Answers every request with the next of `$answers`, the last one for any
	 * after it, and keeps what was sent.
	 *
	 * @param array<int,array<string,mixed>> $answers
	 */
	private function answer_with( array $answers ): void {
		$this->sent = [];

		$this->fake_http(
			function ( string $url, array $args ) use ( $answers ): array {
				$this->sent[] = [
					'method'  => (string) ( $args['method'] ?? '' ),
					'url'     => $url,
					'headers' => (array) ( $args['headers'] ?? [] ),
					'body'    => (array) json_decode( (string) ( $args['body'] ?? '[]' ), true ),
				];

				return $answers[ min( count( $this->sent ), count( $answers ) ) - 1 ];
			}
		);
	}

	/**
	 * @param  array<string,mixed>  $body
	 * @param  array<string,string> $headers
	 * @return array<string,mixed>
	 */
	private function respond( int $status, array $body = [], array $headers = [] ): array {
		$response            = $this->http_ok( $body, $status );
		$response['headers'] = $headers;

		return $response;
	}

	public function test_a_report_carries_the_environment_and_the_problems_and_clears_them_once_taken(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::PhpError, 'Undefined array key "price"', 'searcio/includes/A.php:88' );
		$this->log()->record( Diagnostic_Kind::ApiError, 'POST /documents answered 422', 'searcio/includes/B.php:12' );
		$this->answer_with( [ $this->respond( 201, [ 'status' => 'received', 'errors_stored' => 2 ] ) ] );

		$this->reporter()->report();

		$this->assertCount( 1, $this->sent );
		$this->assertSame( 'POST', $this->sent[0]['method'] );
		$this->assertStringEndsWith( '/api/v1/diagnostics', $this->sent[0]['url'] );
		$this->assertSame( 'test-write-key', $this->sent[0]['headers']['X-Write-Key'] );

		$body = $this->sent[0]['body'];

		$this->assertSame( PHP_MAJOR_VERSION . '.' . PHP_MINOR_VERSION . '.' . PHP_RELEASE_VERSION, $body['environment']['php_version'] );
		$this->assertSame( get_bloginfo( 'version' ), $body['environment']['wp_version'] );
		$this->assertSame( \Webhead\WP\SearchCloud\VERSION, $body['environment']['plugin_version'] );
		$this->assertContains( $body['environment']['db_engine'], [ 'mysql', 'mariadb' ] );
		// The number alone, as the framework reads it from the server.
		$this->assertMatchesRegularExpression( '/^\d+\.\d+(\.\d+)?$/', $body['environment']['db_version'] );
		$this->assertSame( is_multisite(), $body['environment']['is_multisite'] );

		$this->assertSame( [ 'php_error', 'api_error' ], array_column( $body['errors'], 'kind' ) );
		$this->assertSame( 'Undefined array key "price"', $body['errors'][0]['message'] );
		$this->assertSame( 'searcio/includes/A.php:88', $body['errors'][0]['location'] );
		$this->assertSame( 1, $body['errors'][0]['count'] );
		$this->assertArrayHasKey( 'occurred_at', $body['errors'][0] );

		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_a_report_names_only_what_searcio_takes(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::Other, 'Something', '' );
		$this->answer_with( [ $this->respond( 201 ) ] );

		$this->reporter()->report();

		$allowed = [ 'plugin_version', 'wp_version', 'php_version', 'wc_version', 'db_engine', 'db_version', 'locale', 'is_multisite', 'memory_limit_mb' ];

		$this->assertSame( [], array_diff( array_keys( $this->sent[0]['body']['environment'] ), $allowed ) );
		$this->assertSame( [ 'environment', 'errors' ], array_keys( $this->sent[0]['body'] ) );
		$this->assertArrayNotHasKey( 'location', $this->sent[0]['body']['errors'][0], 'A problem with no place names none.' );
	}

	public function test_with_no_problems_only_the_environment_goes(): void {
		$this->opt_in();
		$this->answer_with( [ $this->respond( 201 ) ] );

		$this->reporter()->report();

		$this->assertSame( [ 'environment' ], array_keys( $this->sent[0]['body'] ) );
	}

	public function test_nothing_goes_while_the_site_has_not_chosen_to_send_it(): void {
		$this->connect_client();
		$this->answer_with( [ $this->respond( 201 ) ] );

		$this->reporter()->report();

		$this->assertSame( [], $this->sent );
	}

	public function test_nothing_goes_from_a_site_that_is_not_connected(): void {
		$this->log()->set_enabled( true );
		$this->answer_with( [ $this->respond( 201 ) ] );

		$this->reporter()->report();

		$this->assertSame( [], $this->sent );
	}

	public function test_at_most_twenty_problems_go_in_a_report_and_the_rest_in_the_next(): void {
		$this->opt_in();

		for ( $i = 1; $i <= 25; $i++ ) {
			$this->log()->record( Diagnostic_Kind::Other, str_repeat( 'x', $i ) );
		}

		$this->answer_with( [ $this->respond( 201 ) ] );

		$this->reporter()->report();

		$this->assertCount( 20, $this->sent[0]['body']['errors'] );
		$this->assertSame( str_repeat( 'x', 1 ), $this->sent[0]['body']['errors'][0]['message'] );
		$this->assertSame(
			array_map( static fn ( int $length ): string => str_repeat( 'x', $length ), range( 21, 25 ) ),
			array_column( $this->log()->pending( 10 ), 'message' )
		);

		$this->reporter()->report();

		$this->assertCount( 5, $this->sent[1]['body']['errors'] );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	/**
	 * Searcio says the site never opted in, for instance because the customer
	 * switched it off from somewhere else: the plugin believes it, empties the
	 * queue and stops.
	 */
	public function test_when_searcio_says_the_site_is_not_opted_in_the_choice_is_undone(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::Other, 'Something' );
		$this->answer_with( [ $this->respond( 403, [ 'reason' => 'diagnostics_not_enabled', 'message' => 'No.' ] ) ] );

		$this->reporter()->report();

		$this->assertFalse( $this->log()->is_enabled() );
		$this->assertSame( [], $this->log()->pending( 10 ) );

		$this->reporter()->report();

		$this->assertCount( 1, $this->sent, 'Nothing is sent once the choice is undone.' );
	}

	public function test_another_refusal_does_not_undo_the_choice(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::Other, 'Something' );
		$this->answer_with( [ $this->respond( 403, [ 'reason' => 'account_suspended' ] ) ] );

		$this->reporter()->report();

		$this->assertTrue( $this->log()->is_enabled() );
		$this->assertCount( 1, $this->log()->pending( 10 ) );
	}

	public function test_a_request_to_wait_is_waited_out(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::Other, 'Something' );
		$this->answer_with( [ $this->respond( 429, [], [ 'retry-after' => '120' ] ) ] );

		$this->reporter()->report();
		$this->reporter()->report();

		$this->assertCount( 1, $this->sent, 'The second run waited.' );
		$this->assertCount( 1, $this->log()->pending( 10 ), 'What was not taken is kept.' );
		$this->assertNotFalse( get_transient( Error_Log::WAIT ) );

		delete_transient( Error_Log::WAIT );
		$this->reporter()->report();

		$this->assertCount( 2, $this->sent );
	}

	/** A server error is left to the next scheduled run, and is not tried again in a loop. */
	public function test_a_server_error_is_left_to_the_next_run(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::Other, 'Something' );
		$this->answer_with( [ $this->respond( 500, [ 'message' => 'Server Error' ] ), $this->respond( 201 ) ] );

		$this->reporter()->report();

		$this->assertCount( 1, $this->sent );
		$this->assertCount( 1, $this->log()->pending( 10 ) );

		$this->reporter()->report();

		$this->assertCount( 2, $this->sent );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_a_field_that_does_not_match_is_left_out_and_the_rest_is_sent_once_more(): void {
		$this->opt_in();
		add_filter( 'locale', static fn (): string => 'de_DE' );
		$this->log()->record( Diagnostic_Kind::Other, 'Something' );
		$this->answer_with(
			[
				$this->respond( 422, [ 'message' => 'Invalid.', 'errors' => [ 'environment.locale' => [ 'The locale format is invalid.' ] ] ] ),
				$this->respond( 201 ),
			]
		);

		$this->reporter()->report();

		$this->assertCount( 2, $this->sent );
		$this->assertSame( 'de_DE', $this->sent[0]['body']['environment']['locale'] );
		$this->assertArrayNotHasKey( 'locale', $this->sent[1]['body']['environment'] );
		$this->assertArrayHasKey( 'php_version', $this->sent[1]['body']['environment'] );
		$this->assertCount( 1, $this->sent[1]['body']['errors'] );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_what_is_refused_twice_is_let_go_and_the_same_body_is_not_sent_again(): void {
		$this->opt_in();
		$this->log()->record( Diagnostic_Kind::Other, 'Something' );
		$this->answer_with(
			[
				$this->respond( 422, [ 'errors' => [ 'environment.locale' => [ 'x' ] ] ] ),
				$this->respond( 422, [ 'errors' => [ 'errors.0.kind' => [ 'y' ] ] ] ),
			]
		);

		$this->reporter()->report();

		$this->assertCount( 2, $this->sent );
		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_a_report_whose_every_part_was_refused_sends_nothing_more(): void {
		$this->opt_in();
		$this->answer_with( [ $this->respond( 422, [ 'errors' => [ 'environment' => [ 'x' ] ] ] ) ] );

		$this->reporter()->report();

		$this->assertCount( 1, $this->sent );
	}

	/** Failed calls to Searcio are not noted while the report that carries the notes is sent. */
	public function test_a_report_that_fails_adds_nothing_to_the_problems_it_reports(): void {
		$this->opt_in();
		$this->answer_with( [ $this->respond( 500, [ 'message' => 'Server Error' ] ) ] );

		$this->reporter()->report();

		$this->assertSame( [], $this->log()->pending( 10 ) );
	}

	public function test_the_first_report_is_scheduled_and_not_sent_in_the_request_that_asked_for_it(): void {
		$this->opt_in();
		$this->answer_with( [ $this->respond( 201 ) ] );
		wp_clear_scheduled_hook( Reporter::HOOK );

		$this->reporter()->schedule_first_report();

		$this->assertSame( [], $this->sent );
		$this->assertNotFalse( wp_next_scheduled( Reporter::HOOK ) );
	}

	public function test_the_daily_report_is_a_job_of_the_plugin(): void {
		$this->assertNotFalse( has_action( Reporter::HOOK ) );
		$this->assertSame( 'searcio_diagnostics_report', Reporter::HOOK );
	}
}
