<?php
/**
 * Why somebody deactivates or disconnects the plugin.
 *
 * The answer to the question the plugin asks when it is switched off. The
 * codes are the list Searcio accepts, so an answer can be counted; the labels
 * are the plugin's own and are read in the language of the person asked.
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
enum Feedback_Reason: string {
	case Temporary      = 'temporary';
	case FoundBetter    = 'found_better';
	case TooExpensive   = 'too_expensive';
	case NotWorking     = 'not_working';
	case MissingFeature = 'missing_feature';
	case TooComplex     = 'too_complex';
	case LimitReached   = 'limit_reached';
	case NoLongerNeeded = 'no_longer_needed';
	case Other          = 'other';

	/**
	 * The reason a request names, or null for anything that is not on the list:
	 * nothing but a code of the list is ever sent on.
	 */
	public static function from_input( mixed $value ): ?self {
		return is_string( $value ) ? self::tryFrom( $value ) : null;
	}

	/**
	 * What the person reads. Translated when asked for, never while the plugin
	 * boots.
	 */
	public function label(): string {
		return match ( $this ) {
			self::Temporary      => __( 'Only for now, to test or find a problem', 'searcio' ),
			self::FoundBetter    => __( 'I found something better', 'searcio' ),
			self::TooExpensive   => __( 'It costs too much', 'searcio' ),
			self::NotWorking     => __( 'It does not work for me', 'searcio' ),
			self::MissingFeature => __( 'A feature I need is missing', 'searcio' ),
			self::TooComplex     => __( 'It is too complicated', 'searcio' ),
			self::LimitReached   => __( 'I ran into a limit of my plan', 'searcio' ),
			self::NoLongerNeeded => __( 'I no longer need it', 'searcio' ),
			self::Other          => __( 'Something else', 'searcio' ),
		};
	}

	/**
	 * Whether the person is told where to get help before they leave: somebody
	 * for whom it does not work may only need a hand.
	 */
	public function offers_support(): bool {
		return self::NotWorking === $this;
	}

	/**
	 * Every reason in the order it is asked, for the screens that draw the
	 * list.
	 *
	 * @return array<int,array{value:string,label:string,support:bool}>
	 */
	public static function options(): array {
		return array_map(
			static fn ( self $reason ): array => [
				'value'   => $reason->value,
				'label'   => $reason->label(),
				'support' => $reason->offers_support(),
			],
			self::cases()
		);
	}
}
