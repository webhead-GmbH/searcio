<?php
/**
 * The guided tours of the settings screen: which of them a person has been shown.
 *
 * What a person has seen is kept for them, on the site they saw it on, and
 * nothing but the name of a tour is ever stored.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Admin;

use Webhead\WP\SearchCloud\Admin\Tours;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Tours_Test extends Integration_Test_Case {
	private function tours(): Tours {
		return $this->service( 'tours' );
	}

	public function test_nobody_has_seen_a_tour_at_first(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		$this->assertSame( [], $this->tours()->seen_by( $user ) );
	}

	public function test_a_tour_is_kept_for_the_person_who_was_shown_it_and_only_for_them(): void {
		$one     = self::factory()->user->create( [ 'role' => 'administrator' ] );
		$another = self::factory()->user->create( [ 'role' => 'administrator' ] );

		$this->assertTrue( $this->tours()->see( $one, 'connect' ) );

		$this->assertSame( [ 'connect' ], $this->tours()->seen_by( $one ) );
		$this->assertSame( [], $this->tours()->seen_by( $another ) );
	}

	public function test_a_tour_is_noted_once_however_often_it_is_shown(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		$this->tours()->see( $user, 'connect' );
		$this->tours()->see( $user, 'sync' );
		$this->tours()->see( $user, 'connect' );

		$this->assertSame( [ 'connect', 'sync' ], $this->tours()->seen_by( $user ) );
	}

	public function test_only_the_name_of_a_tour_is_stored(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		foreach ( [ '', 'Connect', '../x', 'a b', '<script>', str_repeat( 'a', 41 ), '-connect' ] as $name ) {
			$this->assertFalse( $this->tours()->see( $user, $name ), "“{$name}” is not the name of a tour." );
		}

		$this->assertFalse( $this->tours()->see( 0, 'connect' ), 'Nobody is signed in.' );
		$this->assertSame( [], $this->tours()->seen_by( $user ) );
	}

	public function test_what_is_read_back_is_cleaned_of_anything_that_is_not_a_name(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		update_user_option( $user, Tours::SEEN, [ 'connect', '<b>', 7, 'sync' ] );

		$this->assertSame( [ 'connect', 'sync' ], $this->tours()->seen_by( $user ) );
	}

	public function test_the_list_does_not_grow_without_end(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		foreach ( range( 1, 60 ) as $number ) {
			$this->tours()->see( $user, 'tour-' . $number );
		}

		$seen = $this->tours()->seen_by( $user );

		$this->assertCount( 50, $seen );
		$this->assertSame( 'tour-60', end( $seen ) );
	}

	public function test_the_screen_is_told_what_the_person_who_has_it_open_has_seen(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );

		$this->tours()->see( $user, 'connect' );
		wp_set_current_user( $user );

		$this->assertSame( [ 'seen' => [ 'connect' ] ], $this->tours()->for_reader() );
	}

	public function test_forgetting_everyone_takes_the_list_of_every_person_away(): void {
		$one     = self::factory()->user->create( [ 'role' => 'administrator' ] );
		$another = self::factory()->user->create( [ 'role' => 'administrator' ] );

		$this->tours()->see( $one, 'connect' );
		$this->tours()->see( $another, 'sync' );

		Tours::forget_everyone();

		$this->assertSame( [], $this->tours()->seen_by( $one ) );
		$this->assertSame( [], $this->tours()->seen_by( $another ) );
	}

	/** A network administrator who has met the plugin on one site meets it again on the next. */
	public function test_each_site_of_a_network_keeps_its_own_list(): void {
		if ( ! is_multisite() ) {
			$this->markTestSkipped( 'Needs a network.' );
		}

		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );
		$blog = self::factory()->blog->create();

		$this->tours()->see( $user, 'connect' );

		switch_to_blog( $blog );

		try {
			$this->assertSame( [], $this->tours()->seen_by( $user ) );
		} finally {
			restore_current_blog();
		}
	}
}
