<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Unit\DTO;

use PHPUnit\Framework\TestCase;
use Webhead\WP\SearchCloud\DTO\Feedback_Answer;
use Webhead\WP\SearchCloud\Enums\Feedback_Event;
use Webhead\WP\SearchCloud\Enums\Feedback_Reason;

final class Feedback_Answer_Test extends TestCase {
	public function test_an_answer_is_the_event_the_reason_and_the_comment(): void {
		$answer = Feedback_Answer::from_input( Feedback_Event::Deactivated, 'not_working', 'It stops at the first sync.' );

		$this->assertInstanceOf( Feedback_Answer::class, $answer );
		$this->assertSame( Feedback_Event::Deactivated, $answer->event );
		$this->assertSame( Feedback_Reason::NotWorking, $answer->reason );
		$this->assertSame( 'It stops at the first sync.', $answer->comment );
	}

	public function test_a_request_without_a_reason_of_the_list_is_no_answer(): void {
		$this->assertNull( Feedback_Answer::from_input( Feedback_Event::Deactivated, 'because', 'x' ) );
		$this->assertNull( Feedback_Answer::from_input( Feedback_Event::Disconnected, null, 'x' ) );
		$this->assertNull( Feedback_Answer::from_input( Feedback_Event::Disconnected, '', '' ) );
	}

	public function test_a_comment_is_trimmed_and_one_of_spaces_is_none(): void {
		$this->assertSame( 'Too much.', Feedback_Answer::from_input( Feedback_Event::Deactivated, 'too_expensive', "  Too much.\n" )?->comment );
		$this->assertSame( '', Feedback_Answer::from_input( Feedback_Event::Deactivated, 'too_expensive', "   \n  " )?->comment );
		$this->assertSame( '', Feedback_Answer::from_input( Feedback_Event::Deactivated, 'too_expensive', [ 'a' ] )?->comment );
		$this->assertSame( '', Feedback_Answer::from_input( Feedback_Event::Deactivated, 'too_expensive', null )?->comment );
	}

	public function test_a_comment_is_cut_to_the_length_searcio_accepts(): void {
		$answer = Feedback_Answer::from_input( Feedback_Event::Deactivated, 'other', str_repeat( 'ä', 1500 ) );

		$this->assertSame( Feedback_Answer::COMMENT_LIMIT, mb_strlen( (string) $answer?->comment ) );
		$this->assertSame( 1000, Feedback_Answer::COMMENT_LIMIT );
	}

	public function test_the_payload_is_what_post_feedback_takes(): void {
		$payload = Feedback_Answer::from_input( Feedback_Event::Disconnected, 'found_better', 'Easier to set up.' )?->to_payload( '1.5.0' );

		$this->assertSame(
			[
				'event'          => 'disconnected',
				'reason'         => 'found_better',
				'comment'        => 'Easier to set up.',
				'plugin_version' => '1.5.0',
			],
			$payload
		);
	}

	public function test_a_comment_that_is_none_and_a_version_that_is_none_are_left_out(): void {
		$payload = Feedback_Answer::from_input( Feedback_Event::Deactivated, 'temporary', '' )?->to_payload( '' );

		$this->assertSame( [ 'event' => 'deactivated', 'reason' => 'temporary' ], $payload );
	}

	public function test_a_version_is_cut_to_the_length_searcio_accepts(): void {
		$payload = Feedback_Answer::from_input( Feedback_Event::Deactivated, 'other', '' )?->to_payload( str_repeat( '1', 40 ) );

		$this->assertSame( 32, strlen( (string) $payload['plugin_version'] ) );
	}
}
