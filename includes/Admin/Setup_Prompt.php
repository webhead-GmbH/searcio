<?php
/**
 * The way from the Plugins screen to the settings screen: a link in the
 * plugin's row, and a notice there for as long as the site is not connected.
 * A plugin that only says "Plugin activated." leaves the person who installed
 * it to find the menu item, and to guess that there is something left to do.
 *
 * The notice is for the Plugins screen only, where the plugin was just
 * switched on, and nowhere else in wp-admin. Nothing redirects on activation.
 *
 * @author    Mir Mohammad Hosseini <mh@webhead.dev>
 * @copyright 2026 webhead GmbH
 */

declare( strict_types=1 );

namespace Webhead\WP\SearchCloud\Admin;

use Webhead\WP\SearchCloud\Capabilities\Plugin_Capabilities;
use Webhead\WP\SearchCloud\Connection\Search_Cloud_Client;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Admin\Admin_Notice;
use Webhead\WP\SearchCloud\Dependencies\Webhead\WP\Framework\Attributes\Filter;

defined( 'ABSPATH' ) || exit;

/**
 * @since 1.7.0
 */
final class Setup_Prompt {
	public function __construct(
		private Search_Cloud_Client $client
	) {}

	/**
	 * "Set up" while the site is not connected, "Settings" once it is, before
	 * the links WordPress draws in the row.
	 */
	#[Filter( 'plugin_action_links', accepted_args: 2 )]
	public function add_row_link( mixed $links, mixed $plugin_file = '' ): mixed {
		if (
			! is_array( $links )
			|| plugin_basename( \Webhead\WP\SearchCloud\PLUGIN_FILE ) !== $plugin_file
			|| ! current_user_can( Plugin_Capabilities::VIEW )
		) {
			return $links;
		}

		$label = $this->client->is_configured() || ! current_user_can( Plugin_Capabilities::MANAGE_SETTINGS )
			? __( 'Settings', 'searcio' )
			: __( 'Set up', 'searcio' );

		return array_merge(
			[ \Webhead\WP\SearchCloud\PLUGIN_SLUG => '<a href="' . esc_url( self::settings_url() ) . '">' . esc_html( $label ) . '</a>' ],
			$links
		);
	}

	/**
	 * What the Plugins screen says while the site is not connected.
	 */
	public function notice(): ?Admin_Notice {
		// Asked first: the connection is read from the database, which a screen
		// that shows no notice has no reason to do.
		$screen = function_exists( 'get_current_screen' ) ? get_current_screen() : null;

		if ( null === $screen || 'plugins' !== $screen->id || $this->client->is_configured() ) {
			return null;
		}

		$message = sprintf(
			'<p><strong>%1$s</strong> %2$s</p><p><a class="button button-primary" href="%3$s">%4$s</a></p>',
			esc_html__( 'Searcio is almost ready.', 'searcio' ),
			esc_html__( 'Connect this site to switch on the search. It takes about a minute, and the Free plan needs no payment details.', 'searcio' ),
			esc_url( self::settings_url() ),
			esc_html__( 'Set up Searcio', 'searcio' )
		);

		return Admin_Notice::info( $message, true, [ 'plugins' ], Plugin_Capabilities::MANAGE_SETTINGS, 'searcio-setup' );
	}

	/** Where the settings screen is. It opens on the tab the site's state calls for. */
	public static function settings_url(): string {
		return admin_url( 'admin.php?page=' . \Webhead\WP\SearchCloud\PLUGIN_SLUG );
	}
}
