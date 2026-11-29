<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\Enums;

use PHPUnit\Framework\TestCase;
use Webhead\WP\SearchCloud\Enums\Ai_Credit;

final class Ai_Credit_Test extends TestCase {
	public function test_its_values_are_the_states_the_service_answers_with(): void {
		$this->assertSame( 'off', Ai_Credit::Off->value );
		$this->assertSame( 'ok', Ai_Credit::Ok->value );
		$this->assertSame( 'low', Ai_Credit::Low->value );
		$this->assertSame( 'empty', Ai_Credit::Empty->value );
	}

	/**
	 * @dataProvider states
	 */
	public function test_the_state_is_read_from_the_billing_of_a_health_body( string $state, Ai_Credit $expected ): void {
		$this->assertSame( $expected, Ai_Credit::from_health( [ 'billing' => [ 'ai_credit' => $state ] ] ) );
	}

	/**
	 * @return array<string,array{0:string,1:Ai_Credit}>
	 */
	public static function states(): array {
		return [
			'off'   => [ 'off', Ai_Credit::Off ],
			'ok'    => [ 'ok', Ai_Credit::Ok ],
			'low'   => [ 'low', Ai_Credit::Low ],
			'empty' => [ 'empty', Ai_Credit::Empty ],
		];
	}

	/**
	 * An older service sends no `billing`, a later one may send a state this
	 * plugin does not know: both are nothing to show.
	 *
	 * @dataProvider bodies_that_say_nothing
	 *
	 * @param array<string,mixed> $body
	 */
	public function test_a_body_that_says_nothing_reads_as_off( array $body ): void {
		$this->assertSame( Ai_Credit::Off, Ai_Credit::from_health( $body ) );
	}

	/**
	 * @return array<string,array{0:array<string,mixed>}>
	 */
	public static function bodies_that_say_nothing(): array {
		return [
			'no billing'          => [ [ 'plan' => [ 'is_free' => true ] ] ],
			'billing as a string' => [ [ 'billing' => 'ok' ] ],
			'no state'            => [ [ 'billing' => [ 'add_ons_available' => true ] ] ],
			'an unknown state'    => [ [ 'billing' => [ 'ai_credit' => 'critical' ] ] ],
			'a state as a number' => [ [ 'billing' => [ 'ai_credit' => 2 ] ] ],
			'a state in capitals' => [ [ 'billing' => [ 'ai_credit' => 'LOW' ] ] ],
		];
	}

	public function test_only_a_low_or_an_empty_credit_is_short(): void {
		$this->assertFalse( Ai_Credit::Off->is_short() );
		$this->assertFalse( Ai_Credit::Ok->is_short() );
		$this->assertTrue( Ai_Credit::Low->is_short() );
		$this->assertTrue( Ai_Credit::Empty->is_short() );
	}
}
