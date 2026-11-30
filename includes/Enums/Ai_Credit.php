<?php
/**
 * How the AI credit of the connected account stands.
 *
 * `/health` reports it in `billing.ai_credit`. An account that does not sell
 * extra AI use, or has not switched it on, is `off`; one whose credit covers
 * what its owner allowed is `ok`; `low` is a credit that will not last the
 * month at the spend allowed, and `empty` one that is used up, so AI stops at
 * the plan's own allowance. Only the last two are worth a word in wp-admin.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Enums;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.0
 */
enum Ai_Credit: string {
	case Off   = 'off';
	case Ok    = 'ok';
	case Low   = 'low';
	case Empty = 'empty';

	/**
	 * The state a `/health` body names in `billing.ai_credit`. A body without
	 * `billing` (an older service), and a state this plugin does not know yet,
	 * read as `off`: nothing is shown for a state that cannot be told.
	 *
	 * @param array<string,mixed> $body
	 */
	public static function from_health( array $body ): self {
		$billing = $body['billing'] ?? null;
		$state   = is_array( $billing ) ? ( $billing['ai_credit'] ?? null ) : null;

		return is_string( $state ) ? ( self::tryFrom( $state ) ?? self::Off ) : self::Off;
	}

	/**
	 * Whether the owner has something to do about it.
	 */
	public function is_short(): bool {
		return self::Low === $this || self::Empty === $this;
	}
}
