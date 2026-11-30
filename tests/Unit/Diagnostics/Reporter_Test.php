<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\Diagnostics;

use PHPUnit\Framework\TestCase;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Diagnostics\Reporter;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;

final class Reporter_Test extends TestCase {
	/**
	 * @return array<string,mixed>
	 */
	private function payload(): array {
		return [
			'environment' => [ 'plugin_version' => '1.5.0', 'locale' => 'de_DE', 'php_version' => '8.3.1' ],
			'errors'      => [
				[ 'kind' => 'php_error', 'message' => 'first', 'location' => 'searcio/a.php:1', 'count' => 2, 'occurred_at' => '2026-11-30T08:00:00+00:00' ],
				[ 'kind' => 'api_error', 'message' => 'second', 'location' => 'searcio/b.php:2', 'count' => 1, 'occurred_at' => '2026-11-30T08:05:00+00:00' ],
			],
		];
	}

	/**
	 * Searcio answers a `422` with the names of the fields it did not take, as
	 * `environment.locale` and `errors.0.message`. The plugin drops those and
	 * sends what is left, rather than the same body again.
	 */
	public function test_an_environment_field_searcio_refused_is_left_out(): void {
		$payload = Reporter::without_invalid( $this->payload(), [ 'environment.locale' => [ 'The locale format is invalid.' ] ] );

		$this->assertSame( [ 'plugin_version' => '1.5.0', 'php_version' => '8.3.1' ], $payload['environment'] );
		$this->assertCount( 2, $payload['errors'] );
	}

	public function test_a_problem_whose_message_or_kind_was_refused_is_left_out_whole(): void {
		$payload = Reporter::without_invalid( $this->payload(), [ 'errors.0.message' => [ 'too long' ] ] );

		$this->assertCount( 1, $payload['errors'] );
		$this->assertSame( 'second', $payload['errors'][0]['message'] );

		$payload = Reporter::without_invalid( $this->payload(), [ 'errors.1.kind' => [ 'invalid' ] ] );

		$this->assertCount( 1, $payload['errors'] );
		$this->assertSame( 'first', $payload['errors'][0]['message'] );
	}

	public function test_a_problem_whose_location_or_count_was_refused_keeps_the_rest_of_its_fields(): void {
		$payload = Reporter::without_invalid( $this->payload(), [ 'errors.0.location' => [ 'too long' ], 'errors.1.count' => [ 'too big' ] ] );

		$this->assertSame( [ 'kind', 'message', 'count', 'occurred_at' ], array_keys( $payload['errors'][0] ) );
		$this->assertSame( [ 'kind', 'message', 'location', 'occurred_at' ], array_keys( $payload['errors'][1] ) );
	}

	public function test_two_refused_problems_are_both_left_out_whatever_their_places(): void {
		$payload = Reporter::without_invalid( $this->payload(), [ 'errors.0.message' => [ 'x' ], 'errors.1.message' => [ 'y' ] ] );

		$this->assertArrayNotHasKey( 'errors', $payload );
		$this->assertArrayHasKey( 'environment', $payload );
	}

	public function test_nothing_is_left_when_everything_was_refused(): void {
		$this->assertSame( [], Reporter::without_invalid( $this->payload(), [ 'environment' => [ 'x' ], 'errors' => [ 'y' ] ] ) );
	}

	public function test_an_unknown_field_name_changes_nothing(): void {
		$this->assertSame( $this->payload(), Reporter::without_invalid( $this->payload(), [ 'something.else' => [ 'x' ], 'errors.9.message' => [ 'y' ] ] ) );
		$this->assertSame( $this->payload(), Reporter::without_invalid( $this->payload(), 'not a list' ) );
	}

	/**
	 * Searcio groups the same problem across sites by its kind, its words once the
	 * numbers are taken out and its file, so the plugin keeps one line with a count
	 * in the same way.
	 */
	public function test_the_same_problem_is_one_whatever_its_numbers_and_its_line(): void {
		$one = Error_Log::key( Diagnostic_Kind::PhpError, 'Undefined array key 3 in order 1042', 'searcio/includes/A.php:88' );
		$two = Error_Log::key( Diagnostic_Kind::PhpError, 'Undefined array key 7 in order 77', 'searcio/includes/A.php:131' );

		$this->assertSame( $one, $two );
	}

	public function test_another_kind_another_word_or_another_file_is_another_problem(): void {
		$base = Error_Log::key( Diagnostic_Kind::PhpError, 'Undefined array key', 'searcio/includes/A.php:88' );

		$this->assertNotSame( $base, Error_Log::key( Diagnostic_Kind::ApiError, 'Undefined array key', 'searcio/includes/A.php:88' ) );
		$this->assertNotSame( $base, Error_Log::key( Diagnostic_Kind::PhpError, 'Undefined offset', 'searcio/includes/A.php:88' ) );
		$this->assertNotSame( $base, Error_Log::key( Diagnostic_Kind::PhpError, 'Undefined array key', 'searcio/includes/B.php:88' ) );
	}
}
