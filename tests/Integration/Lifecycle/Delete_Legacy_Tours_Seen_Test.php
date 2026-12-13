<?php
/**
 * The record of the plugin's own tours, removed once the framework's tours
 * keep their own.
 *
 * Up to 1.5.2 the tours a person had seen were kept in a user option, stored
 * per site under the site's table prefix. The framework keeps its record in
 * user meta of its own, which the step must leave alone.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Lifecycle;

use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Database\Database_Manager;
use Webhead\WP\SearchCloud\Lifecycle\Upgrade_Steps\Delete_Legacy_Tours_Seen;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Delete_Legacy_Tours_Seen_Test extends Integration_Test_Case {

	public function test_it_removes_the_old_record_of_every_person_and_keeps_the_frameworks(): void {
		$first  = self::factory()->user->create();
		$second = self::factory()->user->create();

		update_user_option( $first, 'searcio_tours_seen', [ 'connect' ] );
		update_user_option( $second, 'searcio_tours_seen', [ 'connect', 'sync' ] );
		update_user_meta( $first, $this->framework_meta_key(), [ 'settings.connection' ] );

		$this->step()->run();

		$this->assertSame( '', get_user_meta( $first, Delete_Legacy_Tours_Seen::meta_key(), true ) );
		$this->assertSame( '', get_user_meta( $second, Delete_Legacy_Tours_Seen::meta_key(), true ) );
		$this->assertSame( [ 'settings.connection' ], get_user_meta( $first, $this->framework_meta_key(), true ) );
	}

	/**
	 * The option is stored under the table prefix of the site it was written
	 * on. Read as meta, not with get_user_option(), which falls back to the
	 * user meta of the bare name, and the bare name is the framework's key.
	 */
	public function test_it_names_the_key_of_the_current_site(): void {
		$this->assertSame( $GLOBALS['wpdb']->get_blog_prefix() . 'searcio_tours_seen', Delete_Legacy_Tours_Seen::meta_key() );
	}

	/**
	 * On a network each site runs the step for itself, and another site's
	 * record is that site's to remove.
	 */
	public function test_it_leaves_the_record_of_another_site(): void {
		if ( ! is_multisite() ) {
			$this->markTestSkipped( 'Only a network has another site.' );
		}

		$user = self::factory()->user->create();
		$site = self::factory()->blog->create();

		switch_to_blog( $site );
		update_user_option( $user, 'searcio_tours_seen', [ 'connect' ] );
		restore_current_blog();

		update_user_option( $user, 'searcio_tours_seen', [ 'sync' ] );

		$this->step()->run();

		$this->assertSame( '', get_user_meta( $user, Delete_Legacy_Tours_Seen::meta_key(), true ) );

		switch_to_blog( $site );
		$this->assertSame( [ 'connect' ], get_user_meta( $user, Delete_Legacy_Tours_Seen::meta_key(), true ) );
		restore_current_blog();
	}

	/** Upgrade steps may be replayed, so a record nobody has must not be an error. */
	public function test_it_is_safe_to_run_when_nobody_has_the_old_record(): void {
		$user = self::factory()->user->create();

		$this->step()->run();
		$this->step()->run();

		$this->assertSame( '', get_user_meta( $user, Delete_Legacy_Tours_Seen::meta_key(), true ) );
	}

	/**
	 * Kept at the version the plugin had when the step came: the runner skips a
	 * step above the version it upgrades to, and runs one at or below it once.
	 */
	public function test_it_is_pinned_to_the_release_that_introduces_it(): void {
		$this->assertSame( '1.5.2', $this->step()->version() );
	}

	private function step(): Delete_Legacy_Tours_Seen {
		return new Delete_Legacy_Tours_Seen( $this->service( Database_Manager::class ) );
	}

	private function framework_meta_key(): string {
		return $this->service( 'guided_tours' )->meta_key();
	}
}
