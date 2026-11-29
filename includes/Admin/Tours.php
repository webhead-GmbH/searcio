<?php
/**
 * The guided tours of the settings screen: which of them a person has seen.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Admin;

defined( 'ABSPATH' ) || exit;

/**
 * A tour is a few notes, each beside the part of a tab it is about. It is shown
 * by itself once to each person who needs it (a site that is not connected yet,
 * a site that has just been connected) and whenever it is asked for. What a
 * person has been shown is kept for them, on the site they were shown it on: an
 * administrator of a network who has met the plugin on one site meets it again on
 * the next.
 *
 * @since 1.5.0
 */
final class Tours {
	/** The user option the tours a person has seen are kept in. */
	public const SEEN = 'searcio_tours_seen';

	private const NAME = '/^[a-z0-9][a-z0-9._-]{0,39}$/';

	/** More than the plugin will ever have; a list that long is somebody's script. */
	private const MOST = 50;

	/**
	 * @return array<int, string>
	 */
	public function seen_by( int $user_id ): array {
		$seen = $user_id > 0 ? get_user_option( self::SEEN, $user_id ) : false;

		return is_array( $seen ) ? array_values( array_filter( $seen, [ self::class, 'is_name' ] ) ) : [];
	}

	/**
	 * Note that a person has been shown a tour. False for what is not the name
	 * of one, so nothing but a name is ever stored.
	 */
	public function see( int $user_id, string $tour ): bool {
		if ( $user_id <= 0 || ! self::is_name( $tour ) ) {
			return false;
		}

		$seen = $this->seen_by( $user_id );

		if ( ! in_array( $tour, $seen, true ) ) {
			$seen[] = $tour;

			update_user_option( $user_id, self::SEEN, array_slice( $seen, -self::MOST ) );
		}

		return true;
	}

	/**
	 * What the settings screen needs to decide whether to start a tour by
	 * itself for the person who has it open.
	 *
	 * @return array{seen: array<int, string>}
	 */
	public function for_reader(): array {
		return [ 'seen' => $this->seen_by( get_current_user_id() ) ];
	}

	/**
	 * Forget what everybody has been shown, on the site being cleaned: the
	 * uninstall that asked for the data to go.
	 */
	public static function forget_everyone(): void {
		global $wpdb;

		delete_metadata( 'user', 0, $wpdb->get_blog_prefix() . self::SEEN, '', true );
	}

	public static function is_name( mixed $tour ): bool {
		return is_string( $tour ) && 1 === preg_match( self::NAME, $tour );
	}
}
