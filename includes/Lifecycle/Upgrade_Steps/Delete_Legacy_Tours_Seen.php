<?php
/**
 * Delete the record of the tours a person had been shown, as the plugin kept
 * it before the framework's guided tours.
 *
 * Up to 1.5.2 the settings screen drew a tour of its own and kept the tours a
 * person had seen in a user option, `searcio_tours_seen`, which WordPress
 * stores per site under the site's table prefix (`wp_searcio_tours_seen`,
 * `wp_2_searcio_tours_seen`). The framework's tours keep their own record, so
 * nothing reads that key any more.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps;

use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Contracts\Lifecycle\Upgrade_Step;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Database_Manager;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.5.2
 */
final class Delete_Legacy_Tours_Seen implements Upgrade_Step {
	/** The user option the plugin's own tours were noted in. */
	public const OPTION = 'searcio_tours_seen';

	public function __construct( private Database_Manager $database ) {}

	/**
	 * Kept at the current plugin version: the framework upgrade runner skips
	 * steps declaring a version above the version being upgraded to, so a step
	 * introduced ahead of the plugin header would never run.
	 */
	public function version(): string {
		return '1.5.2';
	}

	public function run(): void {
		self::delete( $this->database );
	}

	/**
	 * The user meta key of the option on the current site.
	 */
	public static function meta_key(): string {
		return $GLOBALS['wpdb']->get_blog_prefix() . self::OPTION;
	}

	/**
	 * Deletes the key of the current site only: the upgrade runner runs inside
	 * each site of a network, and another site's key is that site's to delete.
	 * Replay-safe: a key nobody has is deleted from nobody.
	 */
	public static function delete( Database_Manager $database ): void {
		$database->delete_user_meta_keys( [ self::meta_key() ] );
	}
}
