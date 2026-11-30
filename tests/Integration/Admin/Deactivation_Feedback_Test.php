<?php
/**
 * The question on the Plugins screen is loaded where it is wanted and nowhere
 * else: the Plugins screen of a connected site, for somebody who may deactivate
 * the plugin.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Admin;

use Webhead\WP\SearchCloud\Admin\Deactivation_Feedback;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Assets\Asset_Registry;
use Webhead\WP\SearchCloud\Enums\Feedback_Reason;
use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Deactivation_Feedback_Test extends Integration_Test_Case {
	public function set_up(): void {
		parent::set_up();

		// What an earlier test enqueued is not what this one is asking about.
		$GLOBALS['wp_scripts'] = null;
		$GLOBALS['wp_styles']  = null;
	}

	/**
	 * Somebody who may deactivate plugins: an administrator, and on a network
	 * a super admin, since a site's administrator may not unless the network
	 * has given sites the Plugins menu.
	 */
	private function as_plugin_manager(): int {
		$user = $this->acting_as();

		if ( is_multisite() ) {
			grant_super_admin( $user );
		}

		return $user;
	}

	private function dialog(): Deactivation_Feedback {
		return $this->service( 'deactivation_feedback' );
	}

	private function handle(): string {
		return $this->container()->get( Asset_Registry::class )->handle( Deactivation_Feedback::ENTRY );
	}

	private function is_loaded(): bool {
		return wp_script_is( $this->handle(), 'enqueued' );
	}

	/**
	 * The build is made before the browser suite and may not be there for the
	 * integration one: what is asked of an absent script is that it is absent.
	 */
	private function skip_without_the_build(): void {
		if ( ! $this->container()->get( Asset_Registry::class )->exists( Deactivation_Feedback::ENTRY ) ) {
			$this->markTestSkipped( 'The script of the dialog has not been built.' );
		}
	}

	public function test_it_is_loaded_on_the_plugins_screen_of_a_connected_site(): void {
		$this->skip_without_the_build();
		$this->as_plugin_manager();
		$this->connect_client();

		$this->dialog()->enqueue( 'plugins.php' );

		$this->assertTrue( $this->is_loaded() );
	}

	public function test_it_is_not_loaded_on_any_other_screen(): void {
		$this->acting_as();
		$this->connect_client();

		foreach ( [ 'index.php', 'plugin-install.php', 'toplevel_page_searcio', 'plugins-network', 'options-general.php' ] as $hook ) {
			$this->dialog()->enqueue( $hook );
		}

		$this->assertFalse( $this->is_loaded() );
	}

	/**
	 * The network admin's Plugins screen passes the same name to WordPress's
	 * hook as a site's does, so it is the screen that tells them apart.
	 */
	public function test_it_is_not_loaded_in_the_network_admin(): void {
		$this->acting_as();
		$this->connect_client();
		set_current_screen( 'plugins-network' );

		try {
			$this->assertTrue( is_network_admin() );

			$this->dialog()->enqueue( 'plugins.php' );

			$this->assertFalse( $this->is_loaded() );
		} finally {
			set_current_screen( 'dashboard' );
		}
	}

	/** A site that is not connected has nobody at Searcio to tell. */
	public function test_it_is_not_loaded_on_a_site_that_is_not_connected(): void {
		$this->acting_as();

		$this->dialog()->enqueue( 'plugins.php' );

		$this->assertFalse( $this->is_loaded() );
	}

	public function test_it_is_not_loaded_for_somebody_who_may_not_deactivate_the_plugin(): void {
		$this->acting_as( 'editor' );
		$this->connect_client();

		$this->dialog()->enqueue( 'plugins.php' );

		$this->assertFalse( $this->is_loaded() );
	}

	public function test_the_dialog_is_told_the_row_the_route_and_every_reason(): void {
		$this->acting_as();

		$data = $this->dialog()->to_array();

		$this->assertSame( \Webhead\WP\SearchCloud\PLUGIN_BASE, $data['plugin'] );
		$this->assertSame( '/searcio/v1/feedback', $data['path'] );
		$this->assertSame( array_column( Feedback_Reason::options(), 'value' ), array_column( $data['reasons'], 'value' ) );
		$this->assertSame( 'I found something better', $data['reasons'][1]['label'] );
		$this->assertSame( [ 'not_working' ], array_values( array_column( array_filter( $data['reasons'], static fn ( array $reason ): bool => $reason['support'] ), 'value' ) ) );
	}

	/** The screen never waits for Searcio: without a kept answer, the dashboard's sign-in leads an owner to support. */
	public function test_help_is_the_dashboard_when_no_health_answer_is_kept_and_asks_nobody(): void {
		$this->acting_as();
		$this->connect_client();
		$asked = false;
		$this->fake_http( function () use ( &$asked ): array {
			$asked = true;

			return $this->http_ok( [] );
		} );

		$data = $this->dialog()->to_array();

		$this->assertFalse( $asked );
		$this->assertSame( untrailingslashit( \Webhead\WP\SearchCloud\SERVICE_URL ) . '/login', $data['supportUrl'] );
	}

	public function test_help_is_where_the_kept_health_answer_says(): void {
		$this->acting_as();
		$this->connect_client();
		$this->fake_http( fn (): array => $this->http_ok( [ 'site' => [ 'id' => 1 ], 'account' => [ 'support_url' => 'https://searcio.test/acme/support' ] ] ) );
		$this->service( 'search_cloud_client' )->health();

		$this->assertSame( 'https://searcio.test/acme/support', $this->dialog()->to_array()['supportUrl'] );
	}

	public function test_the_settings_screen_is_told_the_reasons_and_the_state_of_the_diagnostics(): void {
		$this->acting_as();
		$method = new \ReflectionMethod( $this->service( 'settings_page' ), 'get_localize_script_data' );
		$data   = $method->invoke( $this->service( 'settings_page' ) );

		$this->assertSame( '/searcio/v1/diagnostics/consent', $data['api']['diagnosticsPath'] );
		$this->assertFalse( $data['diagnostics']['enabled'] );
		$this->assertSame( Feedback_Reason::options(), $data['feedback']['reasons'] );

		$this->service( 'error_log' )->set_enabled( true );

		$this->assertTrue( $method->invoke( $this->service( 'settings_page' ) )['diagnostics']['enabled'] );
	}
}
