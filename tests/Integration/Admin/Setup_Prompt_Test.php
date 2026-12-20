<?php
/**
 * The way from the Plugins screen to the settings screen: the link in the
 * plugin's row, and the notice there while the site is not connected.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Admin;

use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Admin_Notice_Manager;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Setup_Prompt_Test extends Integration_Test_Case {
	private const SETTINGS_URL = 'admin.php?page=searcio';

	public function test_the_row_offers_to_set_up_a_site_that_is_not_connected(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$links = $this->row_links();

		$this->assertSame( [ 'searcio', 'deactivate' ], array_keys( $links ) );
		$this->assertStringContainsString( self::SETTINGS_URL, $links['searcio'] );
		$this->assertStringContainsString( '>Set up</a>', $links['searcio'] );
	}

	public function test_the_row_links_to_the_settings_of_a_connected_site(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
		$this->connect_client();

		$this->assertStringContainsString( '>Settings</a>', $this->row_links()['searcio'] );
	}

	public function test_another_plugins_row_is_left_as_it_is(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$links = apply_filters( 'plugin_action_links', [ 'deactivate' => 'x' ], 'akismet/akismet.php', [], 'all' );

		$this->assertSame( [ 'deactivate' => 'x' ], $links );
	}

	public function test_someone_who_may_not_see_the_settings_gets_no_link(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'subscriber' ] ) );

		$this->assertSame( [ 'deactivate' ], array_keys( $this->row_links() ) );
	}

	public function test_the_plugins_screen_says_what_is_left_to_do_until_the_site_is_connected(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$html = $this->notices_on( 'plugins' );

		$this->assertStringContainsString( 'data-webhead-notice="searcio-setup"', $html );
		$this->assertStringContainsString( self::SETTINGS_URL, $html );
		$this->assertStringContainsString( 'Set up Searcio', $html );
		$this->assertStringContainsString( 'no payment details', $html );
	}

	public function test_a_connected_site_is_not_told_to_connect(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
		$this->connect_client();

		$this->assertStringNotContainsString( 'searcio-setup', $this->notices_on( 'plugins' ) );
	}

	public function test_no_other_screen_carries_the_notice(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$this->assertStringNotContainsString( 'searcio-setup', $this->notices_on( 'dashboard' ) );
		$this->assertStringNotContainsString( 'searcio-setup', $this->notices_on( 'edit-post' ) );
	}

	public function test_someone_who_may_not_change_settings_is_not_asked_to_connect(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'editor' ] ) );

		$this->assertStringNotContainsString( 'searcio-setup', $this->notices_on( 'plugins' ) );
	}

	/** @return array<string,string> */
	private function row_links(): array {
		return apply_filters(
			'plugin_action_links',
			[ 'deactivate' => '<a href="#">Deactivate</a>' ],
			plugin_basename( \Webhead\WP\SearchCloud\PLUGIN_FILE ),
			[],
			'all'
		);
	}

	private function notices_on( string $screen ): string {
		set_current_screen( $screen );

		try {
			return $this->service( Admin_Notice_Manager::class )->render_notices_for_context( false );
		} finally {
			set_current_screen( 'front' );
		}
	}
}
