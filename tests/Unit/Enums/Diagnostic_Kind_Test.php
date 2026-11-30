<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\Enums;

use PHPUnit\Framework\TestCase;
use Webhead\WP\SearchCloud\Enums\Diagnostic_Kind;

final class Diagnostic_Kind_Test extends TestCase {
	public function test_its_values_are_the_kinds_searcio_accepts(): void {
		$this->assertSame( 'php_error', Diagnostic_Kind::PhpError->value );
		$this->assertSame( 'api_error', Diagnostic_Kind::ApiError->value );
		$this->assertSame( 'sync_error', Diagnostic_Kind::SyncError->value );
		$this->assertSame( 'other', Diagnostic_Kind::Other->value );
	}

	public function test_a_kind_that_was_stored_is_read_back(): void {
		$this->assertSame( Diagnostic_Kind::ApiError, Diagnostic_Kind::from_storage( 'api_error' ) );
	}

	/**
	 * A queue written by another release may hold a kind this one does not know;
	 * it is sent as `other` and not dropped.
	 *
	 * @dataProvider kinds_that_are_not_known
	 */
	public function test_a_kind_that_is_not_known_reads_as_other( mixed $value ): void {
		$this->assertSame( Diagnostic_Kind::Other, Diagnostic_Kind::from_storage( $value ) );
	}

	/**
	 * @return array<string,array{0:mixed}>
	 */
	public static function kinds_that_are_not_known(): array {
		return [
			'a kind of another release' => [ 'js_error_later' ],
			'empty'                     => [ '' ],
			'null'                      => [ null ],
			'a number'                  => [ 4 ],
		];
	}
}
