<?php
/**
 * Sends the answer somebody gave when they switched the plugin off.
 *
 * Only when they chose to: a person who skipped the question reaches no code
 * of this class. What is sent is the event, the reason from the list, the
 * comment if there is one and the plugin's version, with the site's keys that
 * say which site it is from. A failure is the sender's to swallow: nothing a
 * person does with the plugin ever waits for it or is stopped by it.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Feedback;

use Throwable;
use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\DTO\Feedback_Answer;
use Webhead\WP\SearchCloud\Enums\Feedback_Event;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Feedback_Sender {
	public function __construct( private Search_Cloud_Client $client ) {}

	/**
	 * The answer a request carries, with its comment as plain text, or null
	 * when the request names no reason of the list.
	 */
	public function answer( Feedback_Event $event, mixed $reason, mixed $comment ): ?Feedback_Answer {
		return Feedback_Answer::from_input( $event, $reason, is_string( $comment ) ? sanitize_textarea_field( $comment ) : '' );
	}

	/**
	 * Whether Searcio took the answer. False, and no error, for a site that is
	 * not connected, a service that is down and one that refuses.
	 */
	public function send( Feedback_Answer $answer ): bool {
		if ( ! $this->client->is_configured() ) {
			return false;
		}

		try {
			return $this->client->send_feedback( $answer->to_payload( defined( 'Webhead\WP\SearchCloud\VERSION' ) ? (string) \Webhead\WP\SearchCloud\VERSION : '' ) )->ok();
		} catch ( Throwable $error ) {
			return false;
		}
	}
}
