<?php
/**
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Admin;

use Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities;
use Webhead\WP\SearchCloud\Connection\Connection_State;
use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Diagnostics\Error_Log;
use Webhead\WP\SearchCloud\Enums\Feedback_Reason;
use Webhead\WP\SearchCloud\Indexing\Index_Config;
use Webhead\WP\SearchCloud\Routing\Connection_Endpoint;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Help_Tab;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Page;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.0.0
 */
final class Settings_Page extends Page {
	public function __construct(
		private Search_Cloud_Client $client,
		private Connection_State $connection_state,
		private Index_Config $index_config,
		private Error_Log $errors
	) {}
	protected function get_menu_slug(): string {
		return \Webhead\WP\SearchCloud\PLUGIN_SLUG;
	}

	protected function get_menu_parent(): ?string {
		return null;
	}

	protected function get_menu_title(): string {
		return __( 'Searcio', 'searcio' );
	}

	protected function get_page_title(): string {
		return __( 'Searcio', 'searcio' );
	}

	public function get_capability(): string {
		return Plugin_Capabilities::VIEW;
	}

	protected function get_assets_base_path(): string {
		return \Webhead\WP\SearchCloud\PLUGIN_DIR . 'public';
	}

	protected function get_assets_base_url(): string {
		return \Webhead\WP\SearchCloud\PLUGIN_URL . 'public';
	}

	protected function get_root_element_id(): string {
		return 'searcio-root';
	}

	protected function get_asset_key(): ?string {
		return 'bundle.settings';
	}

	protected function get_default_asset_entry(): ?string {
		return 'bundle.default';
	}

	/**
	 * The page's assets, and the Media Library for someone who may upload: the
	 * quiz editor on the Product finder tab picks a question's picture there.
	 */
	public function enqueue_scripts( string $hook ): void {
		parent::enqueue_scripts( $hook );

		if ( $this->should_enqueue_assets( $hook ) && current_user_can( 'upload_files' ) ) {
			wp_enqueue_media();
		}
	}

	/**
	 * The Searcio mark in one colour: its green field with the "s" cut out.
	 * WordPress paints every `fill` of a base64 SVG menu icon in the colour of
	 * the admin scheme (wp-admin/js/svg-painter.js), so the mark's shape has to
	 * come from the cut-out and not from a second colour, which would be painted
	 * over.
	 */
	protected function get_icon(): string {
		return 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSI4OCIgaGVpZ2h0PSI4OCIgdmlld0JveD0iMjYgMzEgODggODgiPjxwYXRoIGZpbGw9IiMwMDAiIGZpbGwtcnVsZT0iZXZlbm9kZCIgZD0iTTQ0IDQyaDUyYTE0IDE0IDAgMCAxIDE0IDE0djM4YTE0IDE0IDAgMCAxLTE0IDE0SDQ0YTE0IDE0IDAgMCAxLTE0LTE0VjU2YTE0IDE0IDAgMCAxIDE0LTE0Wk03MC4zMSA5Ny4wOHEtOC44MyAwLTEzLjg2LTMuNjgtNS4wMi0zLjY3LTUuMzUtMTAuMjloMTAuODNxLjI3IDIuMDIgMi4zNyAzLjU3dDYuMjQgMS41NHEzLjIxIDAgNS4zMS0xLjA4dDIuMS0zLjE1cTAtMS44My0xLjYxLTIuOTUtMS42Mi0xLjEyLTUuNy0xLjUybC0zLjI3LS4zNHEtNy40OS0uNzgtMTEuMjUtNC4xNy0zLjc2LTMuNC0zLjc2LTguNzMgMC00LjQ1IDIuMi03LjQgMi4yLTIuOTQgNi4xLTQuNDUgMy45LTEuNSA4LjkxLTEuNSA4LjA0IDAgMTIuOTggMy41MnQ1LjIgMTAuMkg3Ni45NHEtLjI1LTIuMDItMi4xLTMuNDUtMS44Ni0xLjQyLTUuMzctMS40Mi0yLjgzIDAtNC41IDEuMDYtMS42NiAxLjA2LTEuNjYgMi44NyAwIDEuNzcgMS40NSAyLjY4IDEuNDQuOTEgNC42NyAxLjI5bDMuMjcuMzRxNy42Ny44IDExLjk0IDQuMjR0NC4yNyA5LjE2cTAgNC4yLTIuMjggNy4yNi0yLjI4IDMuMDctNi40NiA0Ljc0LTQuMTcgMS42Ni05Ljg1IDEuNjYiLz48L3N2Zz4=';
	}

	/**
	 * Where the plugin's documentation is, in the language of a person's
	 * WordPress: the pages are written in German and in English, and the
	 * English ones are the others' as well.
	 */
	public static function docs_base( string $locale ): string {
		return str_starts_with( strtolower( $locale ), 'de' )
			? 'https://searcio.com/docs/wordpress/'
			: 'https://searcio.com/en/docs/wordpress/';
	}

	/**
	 * A page of searcio.com in the language of a person's WordPress: German for
	 * a German WordPress, English for everybody else, as the documentation is.
	 */
	public static function site_page( string $locale, string $german, string $english ): string {
		return str_starts_with( strtolower( $locale ), 'de' ) ? $german : $english;
	}

	/**
	 * The settings screen has a guided tour: the Sync tab of a connected site.
	 * The screen names the steps (`src/admin/settings/tours.js`); the framework
	 * starts it, notes who has seen it and offers it under Help.
	 */
	protected function has_tour(): bool {
		return true;
	}

	protected function get_tour_link_text(): string {
		return __( 'Show me around this tab', 'searcio' );
	}

	/**
	 * The Help panel at the top of the screen: how the plugin is set up, what
	 * to look at when the search finds nothing, and the setup a paid plan
	 * includes.
	 *
	 * @return Help_Tab[]
	 */
	protected function get_help_tabs(): array {
		$locale = get_user_locale();
		$steps  = [
			[ __( 'Connection', 'searcio' ), __( 'Connect this site with your email address. If the address has no Searcio account yet, a free one is created for it. Your content is then sent to Searcio by itself.', 'searcio' ) ],
			[ __( 'Indexing', 'searcio' ), __( 'Choose what is searched: products, posts, pages and the fields of each.', 'searcio' ) ],
			[ __( 'Sync', 'searcio' ), __( 'See how the sending went. Every later change is sent by itself.', 'searcio' ) ],
			[ __( 'Placement', 'searcio' ), __( 'Put the search on your site: with one click on the Sync tab, or here, in place of your theme\'s search, as a floating button, or with the Searcio Search block, the Elementor widget or the [searcio] shortcode.', 'searcio' ) ],
		];
		$list   = '';

		foreach ( $steps as [ $tab, $text ] ) {
			$list .= '<li><strong>' . esc_html( $tab ) . '</strong>: ' . esc_html( $text ) . '</li>';
		}

		$checks = [
			__( 'Open the Sync tab: it says whether the last sync finished, and what went wrong if it did not.', 'searcio' ),
			__( 'New and changed content reaches the search shortly after it is saved. When it does not, the Sync tab says so: WordPress sends it through WP-Cron, which only runs while the site is visited.', 'searcio' ),
			__( 'Content switched off on the Indexing tab is not searched, and neither are private and password-protected items unless "Also index private & password-protected items" is on.', 'searcio' ),
			__( 'On a multilingual site, each page searches in its own language.', 'searcio' ),
		];

		return [
			new Help_Tab(
				'getting-started',
				__( 'Getting started', 'searcio' ),
				'<p>' . esc_html__( 'Searcio is set up in four steps, one tab each:', 'searcio' ) . '</p><ol>' . $list . '</ol>'
			),
			new Help_Tab(
				'nothing-found',
				__( 'The search finds nothing', 'searcio' ),
				'<ul><li>' . implode( '</li><li>', array_map( 'esc_html', $checks ) ) . '</li></ul>',
				20
			),
			new Help_Tab(
				'setup-service',
				__( 'Help with the setup', 'searcio' ),
				'<p>' . esc_html__( 'Would you rather not set up Searcio yourself? On every paid plan, we install and set it up on your site for you, free of charge.', 'searcio' ) . '</p>'
				. '<p>' . self::external_link( self::site_page( $locale, 'https://searcio.com/kontakt', 'https://searcio.com/en/contact' ), __( 'Ask us to set it up', 'searcio' ) )
				. ' &middot; ' . self::external_link( self::site_page( $locale, 'https://searcio.com/preise', 'https://searcio.com/en/plans-pricing' ), __( 'See the plans', 'searcio' ) ) . '</p>',
				30
			),
		];
	}

	/**
	 * Beside the tabs: the documentation, a way to reach Searcio, and the
	 * plans. The framework adds the link that starts the tour after it.
	 */
	protected function get_help_sidebar(): string {
		$locale = get_user_locale();

		return '<p><strong>' . esc_html__( 'For more information:', 'searcio' ) . '</strong></p>'
			. '<p>' . self::external_link( self::docs_base( $locale ) . 'introduction', __( 'Documentation', 'searcio' ) ) . '</p>'
			. '<p>' . self::external_link( self::site_page( $locale, 'https://searcio.com/kontakt', 'https://searcio.com/en/contact' ), __( 'Contact', 'searcio' ) ) . '</p>'
			. '<p>' . self::external_link( self::site_page( $locale, 'https://searcio.com/preise', 'https://searcio.com/en/plans-pricing' ), __( 'Plans and pricing', 'searcio' ) ) . '</p>';
	}

	/**
	 * A link to a page of searcio.com, opened in a new tab so the settings
	 * screen stays where it was.
	 */
	private static function external_link( string $url, string $text ): string {
		return '<a href="' . esc_url( $url ) . '" target="_blank" rel="noopener noreferrer">' . esc_html( $text ) . '</a>';
	}

	protected function get_position(): ?int {
		return 90;
	}

	protected function get_localize_script_object_name(): ?string {
		return 'searcioData';
	}

	protected function get_localize_script_data(): array {
		$pending = $this->connection_state->pending_claim();

		return [
			'api' => [
				'settingsPath'        => '/searcio/v1/settings',
				'testConnectionPath'  => '/searcio/v1/connection/test',
				'connectPath'         => '/searcio/v1/connection/connect',
				'disconnectPath'      => '/searcio/v1/connection/disconnect',
				'connectionLegalPath' => '/searcio/v1/connection/legal',
				'indexingConfigPath'  => '/searcio/v1/indexing/config',
				'syncBase'            => '/searcio/v1/sync',
				'cacheClearPath'      => '/searcio/v1/cache/clear',
				'searchConfigPath'    => '/searcio/v1/search-config',
				'quizzesPath'         => '/searcio/v1/quizzes',
				'placementPath'       => '/searcio/v1/placement',
				'indexingSummaryPath' => '/searcio/v1/indexing/summary',
				'indexingStarterPath' => '/searcio/v1/indexing/starter',
				'diagnosticsPath'     => '/searcio/v1/diagnostics/consent',
				'nonce'               => wp_create_nonce( 'wp_rest' ),
			],
			'caps' => [
				'view'           => current_user_can( Plugin_Capabilities::VIEW ),
				'runSync'        => current_user_can( Plugin_Capabilities::RUN_SYNC ),
				'manageSettings' => current_user_can( Plugin_Capabilities::MANAGE_SETTINGS ),
			],
			'connectionKeys' => [
				'search_key',
				'write_key',
				'write_secret',
				'connect_pending_claim',
				'connect_pending_email',
			],
			// The documentation, in German for a person who works in German and in English for everybody else.
			'docs' => [
				'base' => self::docs_base( get_user_locale() ),
			],
			// Technical diagnostics, as Searcio confirmed the choice: off until the
			// site turns them on.
			'diagnostics' => [
				'enabled' => $this->errors->is_enabled(),
			],
			// The reasons the question "why are you disconnecting" lists, in the
			// language of the reader.
			'feedback' => [
				'reasons' => Feedback_Reason::options(),
			],
			'popularSearchesKeys' => [ 'popular_searches', 'category_filter', 'category_filter_depth', 'category_filter_order' ],
			'plugin' => [
				'name'        => __( 'Searcio', 'searcio' ),
				'description' => __( 'Fast search for your site and your WooCommerce shop, with suggestions while visitors type.', 'searcio' ),
			],
			// Drives the Connection tab's default-open behavior and its initial
			// state before the settings/health REST calls resolve.
			'connection' => [
				// The tier last seen, so the header can offer "Upgrade plan" at
				// once on a Free plan. The page asks Searcio again as it opens.
				'planTier'      => $this->connection_state->plan_tier()?->value ?? '',
				'isConnected'   => $this->client->is_configured(),
				'pendingClaim'  => $pending,
				// The header offers the statistics at once, at the dashboard, and
				// at the site's own page once the health check has named it.
				'statisticsUrl' => $this->client->is_configured() ? Connection_Endpoint::statistics_url( null ) : '',
				'defaults'      => [
					'email' => (string) get_option( 'admin_email' ),
				],
			],
			'site' => [
				'homeUrl' => home_url( '/' ),
				// A shop with Searcio's search, to try before connecting.
				'demoUrl' => self::site_page( get_user_locale(), 'https://wordpress.demo.searcio.com/', 'https://wordpress.demo.searcio.com/en/' ),
			],
			// Synchronous, no-network fallback shown until the Connection tab's
			// own GET /connection/legal call resolves with Searcio's live
			// links (see Search_Cloud_Client::legal_links()) - kept a plain
			// constant here, like Site Health's reachability test, so opening
			// *any* settings tab never blocks on an outbound HTTP call.
			'legal' => [
				'termsUrl'   => defined( 'Webhead\WP\SearchCloud\LEGAL_TERMS_URL' ) ? \Webhead\WP\SearchCloud\LEGAL_TERMS_URL : '',
				'privacyUrl' => defined( 'Webhead\WP\SearchCloud\LEGAL_PRIVACY_URL' ) ? \Webhead\WP\SearchCloud\LEGAL_PRIVACY_URL : '',
				'dpaUrl'     => defined( 'Webhead\WP\SearchCloud\LEGAL_DPA_URL' ) ? \Webhead\WP\SearchCloud\LEGAL_DPA_URL : '',
			],
		];
	}
}
