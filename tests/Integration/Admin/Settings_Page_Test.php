<?php
/**
 * The settings page loads the Media Library for the quiz editor.
 *
 * The Product finder tab picks a question's picture in the WordPress Media
 * Library, which a page has only once `wp_enqueue_media()` ran on it. Someone
 * who may not upload gets no library, and the editor asks for an address.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Tests\Integration\Admin;

use Webhead\WP\SearchCloud\Tests\Integration\Integration_Test_Case;

final class Settings_Page_Test extends Integration_Test_Case {
	public function test_the_page_loads_the_media_library_for_someone_who_may_upload(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$this->assertSame( 1, $this->media_loads_on_the_page() );
	}

	public function test_no_media_library_for_someone_who_may_not_upload(): void {
		$user = self::factory()->user->create( [ 'role' => 'administrator' ] );
		get_userdata( $user )->remove_cap( 'upload_files' );
		wp_set_current_user( $user );
		add_filter( 'map_meta_cap', static fn ( array $caps, string $cap ): array => 'upload_files' === $cap ? [ 'do_not_allow' ] : $caps, 10, 2 );

		$this->assertSame( 0, $this->media_loads_on_the_page() );
	}

	public function test_no_media_library_on_another_admin_page(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );
		$page   = $this->registered_page();
		$before = did_action( 'wp_enqueue_media' );

		$page->enqueue_scripts( 'index.php' );

		$this->assertSame( $before, did_action( 'wp_enqueue_media' ) );
	}

	public function test_the_screen_is_told_the_routes_of_the_first_steps(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$data = $this->localized_data();

		$this->assertSame( '/searcio/v1/indexing/summary', $data['api']['indexingSummaryPath'] );
		$this->assertSame( '/searcio/v1/indexing/starter', $data['api']['indexingStarterPath'] );
		// The tours are the framework's: it hands the screen what they need.
		$this->assertArrayNotHasKey( 'tours', $data );
		$this->assertArrayNotHasKey( 'toursPath', $data['api'] );
	}

	/**
	 * The guided tours are the framework's: the page says it has one, and the
	 * root the screen is drawn in carries what the framework's `Tour` reads,
	 * with the route it notes a tour as seen on.
	 */
	public function test_the_screen_carries_the_frameworks_guided_tour(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$page = $this->service( 'page_registry' )->get( 'searcio' );

		$this->assertTrue( $page->offers_tour() );

		ob_start();
		$page->render();
		$html = (string) ob_get_clean();

		$this->assertMatchesRegularExpression( '/id="searcio-root" data-webhead-tour="[^"]+"/', $html );
		$this->assertStringContainsString( 'framework-tours', $html );
	}

	/**
	 * The Help panel at the top of the screen: how the plugin is set up, what to
	 * look at when the search finds nothing, and the setup a paid plan
	 * includes, beside the documentation, a way to reach Searcio and the plans,
	 * and the link that starts the tour of the tab.
	 */
	public function test_the_help_panel_explains_the_setup_and_offers_help_with_it(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator', 'locale' => 'en_US' ] ) );

		$screen = $this->help_screen();
		$tabs   = $screen->get_help_tabs();

		$this->assertSame( [ 'searcio-getting-started', 'searcio-nothing-found', 'searcio-setup-service' ], array_keys( $tabs ) );
		$this->assertStringContainsString( '<ol>', $tabs['searcio-getting-started']['content'] );
		$this->assertSame( 4, substr_count( $tabs['searcio-getting-started']['content'], '<li>' ) );
		$this->assertStringContainsString( 'free of charge', $tabs['searcio-setup-service']['content'] );
		$this->assertStringContainsString( 'href="https://searcio.com/en/contact"', $tabs['searcio-setup-service']['content'] );
		$this->assertStringContainsString( 'href="https://searcio.com/en/plans-pricing"', $tabs['searcio-setup-service']['content'] );

		$sidebar = $screen->get_help_sidebar();

		$this->assertStringContainsString( 'href="https://searcio.com/en/docs/wordpress/introduction"', $sidebar );
		$this->assertStringContainsString( 'href="https://searcio.com/en/contact"', $sidebar );
		$this->assertStringContainsString( 'href="https://searcio.com/en/plans-pricing"', $sidebar );
		$this->assertStringContainsString( 'data-webhead-tour-start', $sidebar );
		$this->assertStringContainsString( 'Show me around this tab', $sidebar );
	}

	/** Someone who works in German reads the German pages of searcio.com. */
	public function test_the_help_panel_links_to_the_german_pages_in_german(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator', 'locale' => 'de_DE' ] ) );

		$screen  = $this->help_screen();
		$sidebar = $screen->get_help_sidebar();

		$this->assertStringContainsString( 'href="https://searcio.com/docs/wordpress/introduction"', $sidebar );
		$this->assertStringContainsString( 'href="https://searcio.com/kontakt"', $sidebar );
		$this->assertStringContainsString( 'href="https://searcio.com/preise"', $sidebar );
		$this->assertStringContainsString( 'href="https://searcio.com/kontakt"', $screen->get_help_tabs()['searcio-setup-service']['content'] );
	}

	/** Another admin screen gets none of it. */
	public function test_another_screen_has_no_searcio_help(): void {
		wp_set_current_user( self::factory()->user->create( [ 'role' => 'administrator' ] ) );

		$screen = \WP_Screen::get( 'dashboard' );
		$this->service( 'page_registry' )->add_help( $screen );

		$this->assertSame( [], array_filter( array_keys( $screen->get_help_tabs() ), static fn ( string $id ): bool => str_starts_with( $id, 'searcio-' ) ) );
	}

	/** The documentation is written in German and in English: the others read the English. */
	public function test_the_documentation_is_in_the_language_the_person_works_in(): void {
		$german = self::factory()->user->create( [ 'role' => 'administrator', 'locale' => 'de_DE_formal' ] );
		$french = self::factory()->user->create( [ 'role' => 'administrator', 'locale' => 'fr_FR' ] );

		wp_set_current_user( $german );
		$this->assertSame( 'https://searcio.com/docs/wordpress/', $this->localized_data()['docs']['base'] );

		wp_set_current_user( $french );
		$this->assertSame( 'https://searcio.com/en/docs/wordpress/', $this->localized_data()['docs']['base'] );
	}

	public function test_the_documentation_base_of_every_german_locale_is_the_german_one(): void {
		$page = \Webhead\WP\SearchCloud\Admin\Settings_Page::class;

		foreach ( [ 'de_DE', 'de_DE_formal', 'de_AT', 'de_CH', 'de_CH_informal' ] as $locale ) {
			$this->assertSame( 'https://searcio.com/docs/wordpress/', $page::docs_base( $locale ), $locale );
		}

		foreach ( [ 'en_US', 'en_GB', 'fr_FR', 'es_ES', 'it_IT', 'pl_PL', '' ] as $locale ) {
			$this->assertSame( 'https://searcio.com/en/docs/wordpress/', $page::docs_base( $locale ), $locale );
		}
	}

	/**
	 * The settings screen as WordPress sets it up, with what the framework
	 * adds on `current_screen`.
	 */
	private function help_screen(): \WP_Screen {
		if ( ! function_exists( 'add_menu_page' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$registry = $this->service( 'page_registry' );
		$registry->add_pages();

		$screen = \WP_Screen::get( (string) $registry->get( 'searcio' )->registered_hook_suffix() );
		$registry->add_help( $screen );

		return $screen;
	}

	/**
	 * @return array<string,mixed> What the page hands its script as `searcioData`.
	 */
	private function localized_data(): array {
		$method = new \ReflectionMethod( $this->service( 'settings_page' ), 'get_localize_script_data' );

		return $method->invoke( $this->service( 'settings_page' ) );
	}

	/**
	 * @return int How many times the page's assets loaded the Media Library.
	 */
	private function media_loads_on_the_page(): int {
		$page   = $this->registered_page();
		$before = did_action( 'wp_enqueue_media' );

		$page->enqueue_scripts( (string) $page->registered_hook_suffix() );

		return did_action( 'wp_enqueue_media' ) - $before;
	}

	private function registered_page(): \Webhead\WP\SearchCloud\Admin\Settings_Page {
		if ( ! function_exists( 'add_menu_page' ) ) {
			require_once ABSPATH . 'wp-admin/includes/plugin.php';
		}

		$page = $this->service( 'settings_page' );
		$page->add_page();

		return $page;
	}
}
