<?php
/**
 * The answer somebody gave when asked why they switched the plugin off.
 *
 * Immutable value object handed from the endpoints to the sender. It holds what
 * is sent to Searcio and nothing else: the event, the reason from the list and
 * the comment, if there is one. Who gave it is not part of it.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\DTO;

use Webhead\WP\SearchCloud\Enums\Feedback_Event;
use Webhead\WP\SearchCloud\Enums\Feedback_Reason;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
final class Feedback_Answer {
	/** The most a comment may say, which is what Searcio accepts. */
	public const COMMENT_LIMIT = 1000;

	/** The longest version Searcio takes. */
	private const VERSION_LIMIT = 32;

	public function __construct(
		public readonly Feedback_Event $event,
		public readonly Feedback_Reason $reason,
		public readonly string $comment = ''
	) {}

	/**
	 * The answer a request carries, or null when it names no reason of the
	 * list. The comment is cut to its limit after its spaces are trimmed, and a
	 * comment that is only spaces is none.
	 */
	public static function from_input( Feedback_Event $event, mixed $reason, mixed $comment ): ?self {
		$reason = Feedback_Reason::from_input( $reason );

		if ( null === $reason ) {
			return null;
		}

		$comment = is_string( $comment ) ? trim( $comment ) : '';

		return new self( $event, $reason, mb_substr( $comment, 0, self::COMMENT_LIMIT ) );
	}

	/**
	 * The body of `POST /feedback`. The version is the plugin's own; a comment
	 * that is none is left out.
	 *
	 * @return array<string,string>
	 */
	public function to_payload( string $plugin_version ): array {
		$payload = [
			'event'  => $this->event->value,
			'reason' => $this->reason->value,
		];

		if ( '' !== $this->comment ) {
			$payload['comment'] = $this->comment;
		}

		if ( '' !== $plugin_version ) {
			$payload['plugin_version'] = substr( $plugin_version, 0, self::VERSION_LIMIT );
		}

		return $payload;
	}
}
