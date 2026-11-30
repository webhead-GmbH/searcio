<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\Enums;

use PHPUnit\Framework\TestCase;
use Webhead\WP\SearchCloud\Enums\Feedback_Event;
use Webhead\WP\SearchCloud\Enums\Feedback_Reason;

final class Feedback_Reason_Test extends TestCase {
	/**
	 * Searcio accepts exactly these codes for a reason and refuses any other,
	 * so the list is held here.
	 */
	public function test_its_values_are_the_codes_searcio_accepts(): void {
		$this->assertSame(
			[ 'temporary', 'found_better', 'too_expensive', 'not_working', 'missing_feature', 'too_complex', 'limit_reached', 'no_longer_needed', 'other' ],
			array_map( static fn ( Feedback_Reason $reason ): string => $reason->value, Feedback_Reason::cases() )
		);
	}

	public function test_a_code_of_the_list_is_the_reason_it_names(): void {
		$this->assertSame( Feedback_Reason::FoundBetter, Feedback_Reason::from_input( 'found_better' ) );
	}

	/**
	 * Nothing but a code of the list is ever sent on.
	 *
	 * @dataProvider things_that_are_not_a_reason
	 */
	public function test_anything_else_is_no_reason( mixed $value ): void {
		$this->assertNull( Feedback_Reason::from_input( $value ) );
	}

	/**
	 * @return array<string,array{0:mixed}>
	 */
	public static function things_that_are_not_a_reason(): array {
		return [
			'an unknown code' => [ 'boring' ],
			'a label'         => [ 'I found something better' ],
			'in capitals'     => [ 'OTHER' ],
			'empty'           => [ '' ],
			'null'            => [ null ],
			'a number'        => [ 3 ],
			'a list'          => [ [ 'other' ] ],
		];
	}

	public function test_only_a_plugin_that_does_not_work_is_offered_support(): void {
		foreach ( Feedback_Reason::cases() as $reason ) {
			$this->assertSame( Feedback_Reason::NotWorking === $reason, $reason->offers_support(), $reason->value );
		}
	}

	public function test_the_events_are_the_two_ways_of_switching_it_off(): void {
		$this->assertSame( 'deactivated', Feedback_Event::Deactivated->value );
		$this->assertSame( 'disconnected', Feedback_Event::Disconnected->value );
	}
}
